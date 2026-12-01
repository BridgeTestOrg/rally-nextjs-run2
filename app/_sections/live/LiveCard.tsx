import { Badge } from "@/app/_components/Badge";
import type { ConditionsEntry, Verdict } from "@/lib/conditions";
import { content, fill } from "@/lib/content";
import { time } from "@/lib/format";
import "./live.module.css";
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
      <p className="live-next-open">
        {nextOpenText(entry.nextOpen, entry.timeZone, instant)}
      </p>
    );
  } else if (!entry.available || entry.verdict === null) {
    body = (
      <>
        <hr className="live-divider" />
        <p className="live-unavailable">{fill(live.cityUnavailable, { city: entry.city })}</p>
        <p className="live-unavailable-note">{live.cityUnavailableNote}</p>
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
        <div className="live-badge-row">
          <Badge variant={entry.verdict}>{live.verdicts[verdictKey[entry.verdict]]}</Badge>
        </div>
        <hr className="live-divider" />
        <dl className="live-stats">
          {stats.map(({ key, value }) => (
            <div key={key} className="live-stat">
              <dt className="live-stat-label">{live.labels[key]}</dt>
              <dd className="live-stat-value">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="live-next-open">
          {nextOpenText(entry.nextOpen, entry.timeZone, instant)}
        </p>
      </>
    );
  }

  return (
    <article className="live-card" data-city={entry.state} data-available={entry.available}>
      <h3 className="live-city">{city}</h3>
      <p className="live-local-time">
        {fill(live.localTime, { time: time(instant, entry.timeZone) })}
      </p>
      {body}
    </article>
  );
}
