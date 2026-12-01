// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { Worker } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import rally from "@/content/rally.json";
import { openDb } from "@/lib/db";
import { date } from "@/lib/format";
import {
  CITY_TIME_ZONE,
  INSERT_SQL,
  join,
  resultState,
  validate,
} from "@/lib/waitlist";

const errors = rally.waitlist.errors;
const INSTANT = new Date("2026-11-17T17:40:00-07:00");

let dir: string;
let dbPath: string;
let db: DatabaseSync;

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "rally-waitlist-"));
  dbPath = path.join(dir, "rally.db");
  db = openDb(dbPath);
});

afterEach(() => {
  try {
    db.close();
  } catch {
    // already closed
  }
  rmSync(dir, { recursive: true, force: true });
});

describe("migration", () => {
  it("creates the table once and is idempotent", () => {
    db.close();
    db = openDb(dbPath);
    db.close();
    db = openDb(dbPath);
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 1 });
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name='waitlist'").get(),
    ).toEqual({ n: 1 });
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='index' AND name='waitlist_city'").get(),
    ).toEqual({ n: 1 });
  });

  it("enforces the city and level allow-lists and unique email", () => {
    const insert = db.prepare(
      "INSERT INTO waitlist (email, city, level, created_at) VALUES (?,?,?,?)",
    );
    expect(() => insert.run("a@b.co", "denver", "new", "x")).toThrow();
    expect(() => insert.run("a@b.co", "hoboken", "expert", "x")).toThrow();
    insert.run("a@b.co", "hoboken", "new", "x");
    expect(() => insert.run("a@b.co", "hoboken", "new", "x")).toThrow();
  });
});

describe("join", () => {
  it("returns each city's place, counting the new sign-up", () => {
    const hr = { city: "highlands-ranch", level: "new" } as const;
    expect(join({ ...hr, email: "a@example.com" }, INSTANT, db)).toEqual({
      kind: "joined",
      city: "highlands-ranch",
      place: 1,
    });
    expect(join({ ...hr, email: "b@example.com" }, INSTANT, db)).toEqual({
      kind: "joined",
      city: "highlands-ranch",
      place: 2,
    });
    expect(
      join({ email: "c@example.com", city: "santa-monica", level: "pro" }, INSTANT, db),
    ).toEqual({ kind: "joined", city: "santa-monica", place: 1 });
  });

  it("detects a duplicate in another case or with spaces and keeps the original row", () => {
    join({ email: "Sam@Example.com", city: "highlands-ranch", level: "mid" }, INSTANT, db);
    const before = db.prepare("SELECT * FROM waitlist").all();

    const later = new Date("2026-11-20T12:00:00Z");
    expect(
      join({ email: "  SAM@example.COM ", city: "hoboken", level: "pro" }, later, db),
    ).toEqual({
      kind: "duplicate",
      city: "highlands-ranch",
      createdAt: "2026-11-18T00:40:00.000Z",
    });
    expect(db.prepare("SELECT * FROM waitlist").all()).toEqual(before);
    expect(before).toHaveLength(1);
    expect(before[0]).toMatchObject({
      email: "sam@example.com",
      city: "highlands-ranch",
      level: "mid",
      created_at: "2026-11-18T00:40:00.000Z",
    });
    expect(db.isTransaction).toBe(false);
  });

  it("stores one row when 20 workers insert the same email at once", async () => {
    const WORKERS = 20;
    const barrier = new Int32Array(new SharedArrayBuffer(4));
    const code = `
      const { workerData, parentPort } = require('node:worker_threads');
      const { DatabaseSync } = require('node:sqlite');
      const { file, sql, barrier, total } = workerData;
      const db = new DatabaseSync(file);
      db.exec('PRAGMA busy_timeout = 5000');
      const stmt = db.prepare(sql);
      Atomics.add(barrier, 0, 1);
      Atomics.notify(barrier, 0);
      while (Atomics.load(barrier, 0) < total) Atomics.wait(barrier, 0, Atomics.load(barrier, 0), 50);
      db.exec('BEGIN IMMEDIATE');
      const row = stmt.get('race@example.com', 'hoboken', 'new', '2026-11-18T00:40:00.000Z');
      db.exec('COMMIT');
      db.close();
      parentPort.postMessage(row ? 1 : 0);
    `;
    const results = await Promise.all(
      Array.from(
        { length: WORKERS },
        () =>
          new Promise<number>((resolve, reject) => {
            const worker = new Worker(code, {
              eval: true,
              workerData: { file: dbPath, sql: INSERT_SQL, barrier, total: WORKERS },
            });
            worker.once("message", resolve);
            worker.once("error", reject);
          }),
      ),
    );

    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(db.prepare("SELECT COUNT(*) AS n FROM waitlist").get()).toEqual({ n: 1 });
  });
});

describe("validate", () => {
  const good = { email: " sam@example.com ", city: "hoboken", level: "pro" };

  it("accepts a valid submission and trims the email", () => {
    expect(validate(good)).toEqual({
      ok: true,
      value: { email: "sam@example.com", city: "hoboken", level: "pro" },
    });
  });

  it("accepts FormData", () => {
    const form = new FormData();
    for (const [k, v] of Object.entries(good)) form.set(k, v);
    expect(validate(form).ok).toBe(true);
  });

  it.each(["sam@", "sam@example", "", "a b@example.com", `${"a".repeat(250)}@b.co`])(
    "rejects the email %j and keeps the raw values",
    (email) => {
      const input = { ...good, email };
      expect(validate(input)).toEqual({
        ok: false,
        fieldErrors: { email: errors.email },
        values: input,
      });
    },
  );

  it("rejects an unknown or missing city and level", () => {
    expect(validate({ email: "sam@example.com", city: "denver", level: "expert" })).toEqual({
      ok: false,
      fieldErrors: { city: errors.city, level: errors.level },
      values: { email: "sam@example.com", city: "denver", level: "expert" },
    });
    expect(validate({ email: "sam@example.com" })).toEqual({
      ok: false,
      fieldErrors: { city: errors.city, level: errors.level },
      values: { email: "sam@example.com", city: "", level: "" },
    });
  });

  it("treats non-string entries as missing", () => {
    const form = new FormData();
    form.set("email", new Blob(["x"]), "email.txt");
    form.set("city", "hoboken");
    form.set("level", "new");
    expect(validate(form)).toMatchObject({ ok: false, fieldErrors: { email: errors.email } });
  });
});

describe("result state", () => {
  it("formats the duplicate date in the stored city's time zone", () => {
    const createdAt = new Date("2026-11-17T17:40:00-07:00").toISOString();
    expect(date(new Date(createdAt), CITY_TIME_ZONE["highlands-ranch"])).toBe("17 Nov");
    expect(
      resultState({ kind: "duplicate", city: "highlands-ranch", createdAt }, "Sam@example.com"),
    ).toEqual({
      status: "duplicate",
      email: "Sam@example.com",
      cityLabel: "Highlands Ranch, CO",
      date: "17 Nov",
    });
  });

  it("maps a new sign-up to its place and city label", () => {
    expect(resultState({ kind: "joined", city: "hoboken", place: 3 }, "a@b.co")).toEqual({
      status: "joined",
      email: "a@b.co",
      cityLabel: "Hoboken, NJ",
      place: 3,
    });
  });
});
