import { Badge } from "@/app/_components/Badge";
import type { CourtRow as CourtRowData } from "@/lib/courts";
import { content, fill } from "@/lib/content";
import { time } from "@/lib/format";

/** "Highlands Ranch, CO · 4 courts · lights · free parking". */
export function courtMeta(row: CourtRowData): string {
  const { finder } = content;
  let meta = fill(finder.meta, { city: row.city, state: row.state, courts: row.courts });
  if (row.lights) meta += finder.metaLights;
  if (row.parking) meta += finder.metaParking;
  return meta;
}

/**
 * One finder result (styles.md "Court row"): name, meta, the query's status
 * line, a badge at the upper right and the slot chips in the court's own
 * time zone. Closed rows are grey with the Closed badge and no chips.
 */
export function CourtRow({ row }: { row: CourtRowData }) {
  const { finder } = content;
  return (
    <li
      data-court-id={row.id}
      data-closed={row.closed ? "true" : "false"}
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 rounded-card border p-4 ${
        row.closed ? "border-line bg-badge-grey/50" : "border-line bg-paper"
      }`}
    >
      <h3 className="m-0 min-w-0 font-display text-lg leading-snug font-bold break-words text-ink">
        {row.name}
      </h3>
      <span className="row-span-2 justify-self-end">
        {row.closed ? (
          <Badge variant="closed">{finder.closedBadge}</Badge>
        ) : (
          <Badge variant="open">{fill(finder.openCount, { count: row.slots.length })}</Badge>
        )}
      </span>
      <p className="m-0 min-w-0 text-sm break-words text-muted">{courtMeta(row)}</p>
      <p
        className={`col-span-2 m-0 min-w-0 text-sm font-semibold break-words ${
          row.closed ? "text-badge-grey-ink" : "text-court"
        }`}
      >
        {row.statusText}
      </p>
      {!row.closed && row.slots.length > 0 ? (
        <ul className="col-span-2 m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
          {row.slots.map((slot) => (
            <li
              key={slot.at}
              className="inline-flex min-h-8 items-center rounded-[10px] border border-line bg-ground px-3 text-sm font-semibold whitespace-nowrap text-ink"
            >
              {time(new Date(slot.at), row.timeZone)}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
