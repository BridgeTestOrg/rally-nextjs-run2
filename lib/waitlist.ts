import type { DatabaseSync } from "node:sqlite";
import { content } from "@/lib/content";
import { getDb } from "@/lib/db";
import { date } from "@/lib/format";

/**
 * The waitlist domain (RNL-6): allow-lists, validation, the action state the
 * form renders, and the idempotent `join()`.
 *
 * Type-only imports of this module are safe from client components; only the
 * server action and tests call `join()` (and so open SQLite).
 */

export const CITIES = ["highlands-ranch", "santa-monica", "hoboken"] as const;
export const LEVELS = ["new", "mid", "pro"] as const;

export type City = (typeof CITIES)[number];
export type Level = (typeof LEVELS)[number];

/** Each launch city's IANA time zone (matches data/courts.json). */
export const CITY_TIME_ZONE: Record<City, string> = {
  "highlands-ranch": "America/Denver",
  "santa-monica": "America/Los_Angeles",
  hoboken: "America/New_York",
};

export type WaitlistField = "email" | "city" | "level";
export type WaitlistFieldErrors = Partial<Record<WaitlistField, string>>;
/** The visitor's submitted strings, kept so the form can show them again. */
export type WaitlistValues = Record<WaitlistField, string>;

export type WaitlistState =
  | { status: "idle" }
  | {
      status: "error";
      fieldErrors: WaitlistFieldErrors;
      values: WaitlistValues;
      serverError?: string;
    }
  | { status: "joined"; email: string; cityLabel: string; place: number }
  | { status: "duplicate"; email: string; cityLabel: string; date: string };

export type Signup = { email: string; city: City; level: Level };

export type ValidationResult =
  | { ok: true; value: Signup }
  | { ok: false; fieldErrors: WaitlistFieldErrors; values: WaitlistValues };

type Untrusted = FormData | Record<string, unknown>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

function read(input: Untrusted, name: WaitlistField): string | undefined {
  const value = input instanceof FormData ? input.get(name) : input[name];
  // Missing values and non-strings (including uploaded files) are invalid.
  return typeof value === "string" ? value : undefined;
}

/** The raw submitted strings (missing or non-string entries become ""). */
export function submittedValues(input: Untrusted): WaitlistValues {
  return {
    email: read(input, "email") ?? "",
    city: read(input, "city") ?? "",
    level: read(input, "level") ?? "",
  };
}

function isCity(value: string | undefined): value is City {
  return (CITIES as readonly string[]).includes(value ?? "");
}

function isLevel(value: string | undefined): value is Level {
  return (LEVELS as readonly string[]).includes(value ?? "");
}

/** Validate untrusted form input against the waitlist contract. */
export function validate(input: Untrusted): ValidationResult {
  const errors = content.waitlist.errors;
  const rawEmail = read(input, "email");
  const city = read(input, "city");
  const level = read(input, "level");

  const fieldErrors: WaitlistFieldErrors = {};
  const email = rawEmail?.trim() ?? "";
  if (email.length === 0 || email.length > MAX_EMAIL_LENGTH || !EMAIL.test(email)) {
    fieldErrors.email = errors.email;
  }
  if (!isCity(city)) fieldErrors.city = errors.city;
  if (!isLevel(level)) fieldErrors.level = errors.level;

  if (fieldErrors.email || !isCity(city) || !isLevel(level)) {
    return { ok: false, fieldErrors, values: submittedValues(input) };
  }
  return { ok: true, value: { email, city, level } };
}

/** Insert once per email; returns `created_at` only when this call inserted. */
export const INSERT_SQL =
  "INSERT INTO waitlist (email, city, level, created_at) VALUES (?,?,?,?) " +
  "ON CONFLICT(email) DO NOTHING RETURNING created_at";
/** The city's sign-up count, including the row just inserted. */
export const PLACE_SQL = "SELECT COUNT(*) AS place FROM waitlist WHERE city = ?";
/** The original row for an email already on the list. */
export const EXISTING_SQL = "SELECT city, created_at FROM waitlist WHERE email = ?";

export type JoinResult =
  | { kind: "joined"; city: City; place: number }
  | { kind: "duplicate"; city: City; createdAt: string };

/**
 * Store a sign-up once per email, under concurrency.
 *
 * Normalizes the email (trimmed, lower-cased) and takes `created_at` from the
 * caller's `instant` (the app clock). In one `BEGIN IMMEDIATE` transaction it
 * inserts first (no read-before-write); if the insert returned a row it counts
 * the city's rows, otherwise it reads the original row, which is never
 * changed. Rolls back only a transaction it started that is still active, and
 * rethrows the original error. The busy timeout is the only wait; no retries.
 */
export function join(
  { email, city, level }: Signup,
  instant: Date,
  db: DatabaseSync = getDb(),
): JoinResult {
  const normalized = email.trim().toLowerCase();
  const createdAt = instant.toISOString();

  let began = false;
  try {
    db.exec("BEGIN IMMEDIATE");
    began = true;

    const inserted = db
      .prepare(INSERT_SQL)
      .get(normalized, city, level, createdAt) as { created_at: string } | undefined;

    let result: JoinResult;
    if (inserted) {
      const row = db.prepare(PLACE_SQL).get(city) as { place: number | bigint };
      result = { kind: "joined", city, place: Number(row.place) };
    } else {
      const existing = db.prepare(EXISTING_SQL).get(normalized) as
        | { city: string; created_at: string }
        | undefined;
      if (!existing || !isCity(existing.city)) {
        throw new Error("waitlist: conflicting row not found");
      }
      result = { kind: "duplicate", city: existing.city, createdAt: existing.created_at };
    }

    db.exec("COMMIT");
    return result;
  } catch (error) {
    if (began && db.isTransaction) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Keep the original error.
      }
    }
    throw error;
  }
}

/**
 * The state the submitter sees for a `join()` result. `email` is the address
 * they typed (validated, not lower-cased). A duplicate shows the *stored*
 * city and its join date in that city's time zone, never the resubmitted city.
 */
export function resultState(result: JoinResult, email: string): WaitlistState {
  const cityLabel = content.waitlist.cities[result.city];
  if (result.kind === "joined") {
    return { status: "joined", email, cityLabel, place: result.place };
  }
  return {
    status: "duplicate",
    email,
    cityLabel,
    date: date(new Date(result.createdAt), CITY_TIME_ZONE[result.city]),
  };
}
