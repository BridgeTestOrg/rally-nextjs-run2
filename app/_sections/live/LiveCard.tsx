import { Badge } from "@/app/_components/Badge";
import type { ConditionsEntry, Verdict } from "@/lib/conditions";
import { content, fill } from "@/lib/content";
import { time } from "@/lib/format";
import styles from "./live.module.css";
import { nextOpenText } from "./stamp";

type LiveCardProps = {
  entry: ConditionsEntry;
  /** The request instant `LiveCards` read once; drives the local time. */
  instant: Date;
};

/** `not_today` is `notToday` in content/rally.json. */
const verdictKey = {
  playable: "playable",
  breezy: "breezy",
  not_today: "notToday",
} as const satisfies Record<Verdict, keyof typeof content.live.verdicts>;

/**
 * One city's card: its local time and, by state, the forecast (badge, stats,
 * next open), the weather-unavailable message, or the no-slot wording.
 */
export function LiveCard({ entry, instant }: LiveCardProps) {
  const { live } = content;
  const city = `${entry.city}, ${entry.state}`;

  let body;
  if (entry.nextOpen === null) {
    // No open slot in the next week: only the no-slot wording.
    body = (
      <p className={styles.nextOpen}>
        {nextOpenText(entry.nextOpen, entry.timeZone, instant)}
      </p>
    );
  } else if (!entry.available || entry.verdict === null) {
    body = (
      <>
        <hr className={styles.divider} />
        <p className={styles.unavailable}>{fill(live.cityUnavailable, { city: entry.city })}</p>
        <p className={styles.unavailableNote}>{live.cityUnavailableNote}</p>
      </>
    );
  } else {
    // The service fills every forecast field on an available entry.
    const stats = [
      { key: "temp", value: fill(live.units.temp, { value: entry.tempF as number }) },
      { key: "wind", value: fill(live.units.wind, { value: entry.windMph as number }) },
      { key: "rain", value: fill(live.units.rain, { value: entry.rainPct as number }) },
    ] as const;
    body = (
      <>
        <div className={styles.badgeRow}>
          <Badge variant={entry.verdict}>{live.verdicts[verdictKey[entry.verdict]]}</Badge>
        </div>
        <hr className={styles.divider} />
        <dl className={styles.stats}>
          {stats.map(({ key, value }) => (
            <div key={key} className={styles.stat}>
              <dt className={styles.statLabel}>{live.labels[key]}</dt>
              <dd className={styles.statValue}>{value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.nextOpen}>
          {nextOpenText(entry.nextOpen, entry.timeZone, instant)}
        </p>
      </>
    );
  }

  return (
    <article className={styles.card} data-city={entry.state} data-available={entry.available}>
      <h3 className={styles.city}>{city}</h3>
      <p className={styles.localTime}>
        {fill(live.localTime, { time: time(instant, entry.timeZone) })}
      </p>
      {body}
    </article>
  );
}
