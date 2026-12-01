import { connection } from "next/server";
import { now } from "@/lib/clock";
import { getConditions, type ConditionsEntry } from "@/lib/conditions";
import { LiveCard } from "./LiveCard";
import { Notice } from "./Notice";
import styles from "./live.module.css";
import { stampText } from "./stamp";

/**
 * The request-time body of the Live section, rendered inside its Suspense
 * boundary. It reads the clock once, after `connection()`, and loads the
 * conditions once; caching successes is `lib/weather.ts`'s job, so nothing is
 * cached here.
 */
export async function LiveCards() {
  await connection();
  const instant = now();

  let entries: ConditionsEntry[];
  try {
    entries = await getConditions(instant);
  } catch (error) {
    // Per-city failures never reject; anything that does is unexpected. Log
    // it once on the server and show the all-unavailable state, so it never
    // escapes the Suspense boundary or reaches the browser.
    console.error("[live] conditions failed; showing the all-unavailable notice", error);
    entries = [];
  }

  const anyAvailable = entries.some((entry) => entry.available);
  const stamp = stampText(entries, instant);

  return (
    <div aria-busy="false" data-live-resolved="">
      {anyAvailable ? (
        <div className={styles.grid}>
          {entries.map((entry) => (
            <LiveCard key={`${entry.state}-${entry.available}`} entry={entry} instant={instant} />
          ))}
        </div>
      ) : (
        <Notice />
      )}
      <p className={styles.status}>
        {anyAvailable ? <span className={styles.dot} aria-hidden="true" /> : null}
        <span>{stamp}</span>
      </p>
    </div>
  );
}
