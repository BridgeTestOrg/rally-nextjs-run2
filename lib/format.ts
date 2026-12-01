/**
 * Time and date formatting that follows `content.formats`.
 *
 * Every function takes an explicit IANA time zone and never reads the process
 * or browser zone. Output is composed from `formatToParts()` and joined with a
 * plain ASCII space, because some ICU builds put U+202F before AM/PM.
 */

type Parts = Partial<Record<Intl.DateTimeFormatPartTypes, string>>;

function parts(
  instant: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): Parts {
  const out: Parts = {};
  for (const part of new Intl.DateTimeFormat("en-US", {
    timeZone,
    ...options,
  }).formatToParts(instant)) {
    out[part.type] = part.value;
  }
  return out;
}

/** "6:00 pm": 12-hour, no leading zero, two-digit minutes, lowercase period. */
export function time(instant: Date, timeZone: string): string {
  const p = parts(instant, timeZone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  return `${p.hour}:${p.minute} ${(p.dayPeriod ?? "").toLowerCase()}`;
}

/** "10 pm": 12-hour, hour only, lowercase period. */
export function hour(instant: Date, timeZone: string): string {
  const p = parts(instant, timeZone, { hour: "numeric", hour12: true });
  return `${p.hour} ${(p.dayPeriod ?? "").toLowerCase()}`;
}

/** "2 Nov": day without a leading zero, then the three-letter month. */
export function date(instant: Date, timeZone: string): string {
  const p = parts(instant, timeZone, { day: "numeric", month: "short" });
  return `${p.day} ${p.month}`;
}

/** "Saturday": the full weekday name. */
export function weekday(instant: Date, timeZone: string): string {
  return parts(instant, timeZone, { weekday: "long" }).weekday ?? "";
}
