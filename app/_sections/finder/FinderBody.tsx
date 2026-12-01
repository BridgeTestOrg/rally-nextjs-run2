import { connection } from "next/server";
import { now } from "@/lib/clock";
import { queryCourts } from "@/lib/courts";
import { parseFilters } from "@/lib/filters";
import { FilterForm } from "./FilterForm";
import { FINDER_GRID } from "./FinderSkeleton";
import { Results } from "./Results";

type FinderBodyProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Request-time finder body. Reads the URL, then the clock (after
 * `connection()`), and evaluates availability once for this request. Only the
 * normalized filters reach the query; invalid values fall back to defaults.
 */
export async function FinderBody({ searchParams }: FinderBodyProps) {
  const params = await searchParams;
  await connection();
  const filters = parseFilters(params);
  const { rows, count } = queryCourts(filters, now());
  return (
    <div className={FINDER_GRID} data-finder-body="">
      <FilterForm filters={filters} />
      <Results rows={rows} count={count} filters={filters} />
    </div>
  );
}
