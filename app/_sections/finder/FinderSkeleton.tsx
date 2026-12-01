/**
 * Grid shared by the loaded finder body and its loading placeholder, so both
 * have the same geometry: a ~360px filter column beside a flexible results
 * column, stacked at 1024px and below (the boundary width included).
 */
export const FINDER_GRID =
  "mt-8 grid grid-cols-[minmax(0,360px)_minmax(0,1fr)] items-start gap-8 [@media(max-width:1024px)]:grid-cols-1 [@media(max-width:1024px)]:gap-6";

function Bar({ className }: { className: string }) {
  return <span className={`block rounded-input bg-line ${className}`} />;
}

function CardShape() {
  return (
    <span className="flex flex-col gap-2 rounded-card border border-line bg-paper p-4">
      <Bar className="h-5 w-2/5" />
      <Bar className="h-4 w-3/5" />
      <Bar className="h-4 w-1/3" />
      <span className="mt-2 flex gap-2">
        <Bar className="h-8 w-20" />
        <Bar className="h-8 w-20" />
      </span>
    </span>
  );
}

/**
 * Static loading placeholder for the finder body (comp 08 proportions). No
 * copy, no animation and nothing focusable; it is marked busy and its
 * decorative shapes are hidden from assistive technology. Settled content
 * sizes naturally rather than matching this height.
 */
export function FinderSkeleton() {
  return (
    <div className={FINDER_GRID} aria-busy="true">
      <span
        aria-hidden="true"
        className="flex flex-col gap-6 rounded-card border border-line bg-ground p-5"
      >
        {[0, 1, 2].map((group) => (
          <span key={group} className="flex flex-col gap-2">
            <Bar className="h-4 w-16" />
            <Bar className="h-12 w-full" />
          </span>
        ))}
        <span className="flex flex-col gap-2">
          <Bar className="h-4 w-20" />
          <Bar className="h-11 w-full" />
          <Bar className="h-11 w-full" />
        </span>
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-col gap-3">
        <span className="flex items-center justify-between gap-4">
          <span className="flex flex-col gap-2">
            <Bar className="h-6 w-48" />
            <Bar className="h-4 w-40" />
          </span>
          <Bar className="h-4 w-20" />
        </span>
        <CardShape />
        <CardShape />
        <CardShape />
        <CardShape />
      </span>
    </div>
  );
}
