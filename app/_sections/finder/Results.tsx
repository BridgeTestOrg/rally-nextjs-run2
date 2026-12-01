import Link from "next/link";
import { Button } from "@/app/_components/Button";
import type { CourtRow as CourtRowData } from "@/lib/courts";
import { content, fill } from "@/lib/content";
import type { Filters } from "@/lib/filters";
import { CourtRow } from "./CourtRow";

type ResultsProps = {
  rows: CourtRowData[];
  /** Open (not closed) rows, as returned by `queryCourts`. */
  count: number;
  /** The normalized selection the rows were queried with. */
  filters: Filters;
};

/** "4 courts open today" / "1 court open tomorrow" / "No courts open on Saturday". */
export function countLine(count: number, day: Filters["day"]): string {
  const { finder } = content;
  const template =
    count === 0 ? finder.countNone : count === 1 ? finder.countOne : finder.countMany;
  return fill(template, { count, day: finder.dayPhrases[day] });
}

/**
 * Screen-reader line for the live region: the count line plus the selected
 * state, day, time and checked must-haves, all from `content.finder`, so a
 * committed change is announced even when the count text is unchanged.
 */
export function selectionAnnouncement(count: number, filters: Filters): string {
  const { finder } = content;
  const parts = [
    `${finder.groups.state}: ${finder.states[filters.state]}`,
    `${finder.groups.day}: ${finder.days[filters.day]}`,
    `${finder.groups.time}: ${finder.times[filters.time]}`,
  ];
  const musts = [
    filters.lights ? finder.lights : null,
    filters.parking ? finder.parking : null,
  ].filter((label): label is string => label !== null);
  if (musts.length > 0) parts.push(`${finder.groups.mustHave}: ${musts.join(", ")}`);
  return `${countLine(count, filters.day)}. ${parts.join(". ")}.`;
}

/**
 * Count line, local-time note and result list. The polite live region is a
 * single persistent element whose text updates in place; the "Clear filters"
 * text link sits beside it, outside the region.
 */
export function Results({ rows, count, filters }: ResultsProps) {
  const { finder } = content;
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div aria-live="polite" className="min-w-0" data-finder-live="">
          <p className="m-0 font-display text-xl leading-snug font-bold text-ink">
            {countLine(count, filters.day)}
          </p>
          <p className="m-0 text-sm text-muted">{finder.localNote}</p>
          <p className="sr-only">{selectionAnnouncement(count, filters)}</p>
        </div>
        <Link
          href="/#courts"
          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-court underline underline-offset-2 hover:text-court-2"
        >
          {finder.clear}
        </Link>
      </div>
      {rows.length > 0 ? (
        <ul className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
          {rows.map((row) => (
            <CourtRow key={row.id} row={row} />
          ))}
        </ul>
      ) : (
        <div className="mt-4 flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line px-6 py-10 text-center">
          <p className="m-0 font-display text-lg font-bold text-ink">{finder.emptyTitle}</p>
          <p className="m-0 max-w-[28em] text-muted">{finder.emptyBody}</p>
          <Button href="/#courts" variant="court" className="mt-3">
            {finder.clear}
          </Button>
        </div>
      )}
    </div>
  );
}
