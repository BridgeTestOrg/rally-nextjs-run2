import { Suspense, type JSX } from "react";
import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";
import { FinderBody } from "./FinderBody";
import { FinderSkeleton } from "./FinderSkeleton";

/**
 * JavaScript-off only. Under Cache Components the page shell is prerendered,
 * so the request-time finder body always streams out of order: React sends it
 * in a hidden `<div hidden id="S:…">` at the end of `<body>` and a script
 * swaps it in for the fallback. Without scripts that swap never happens, so
 * this style (inside `<noscript>`, ignored when scripts run) hides the
 * skeleton, reveals the finder's streamed segment and orders it straight
 * after the finder heading, before How it works. It matches the segment by
 * the `data-finder-body` hook, never by React's generated id.
 *
 * Tailwind's preflight hides `[hidden]` with `!important` inside
 * `@layer base`. Layered important declarations beat unlayered ones, and an
 * earlier layer's beat a later one's, so the reveal sits in Tailwind's
 * `theme` layer, which is declared before `base`.
 */
const NO_SCRIPT_CSS = `
@layer theme {
  body > div[hidden]:has(> [data-finder-body]) { display: block !important; }
}
#courts { padding-bottom: 0; }
#courts [aria-busy="true"] { display: none; }
body:has(> div[hidden] > [data-finder-body]) { display: flex; flex-direction: column; }
body:has(> div[hidden] > [data-finder-body]) > main { display: contents; }
body > div[hidden]:has(> [data-finder-body]) {
  order: 1; background: var(--color-paper); padding-bottom: 72px;
}
#courts ~ *, body > footer { order: 2; }
[data-finder-body] {
  box-sizing: border-box; width: 100%; max-width: 1160px;
  margin-inline: auto; padding-inline: 24px;
}
@media (max-width: 768px) {
  body > div[hidden]:has(> [data-finder-body]) { padding-bottom: 56px; }
}
@media (max-width: 520px) {
  [data-finder-body] { padding-inline: 16px; }
}
`;

type FinderSectionProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Court finder (comps 08–11). The anchor and heading are static; the body
 * reads the request (search params and the clock) inside Suspense, so the
 * page shell still prerenders under Cache Components.
 *
 * The Suspense boundary is unkeyed and the page segment keeps its React
 * identity across query-only navigations, so the mounted form and the
 * results live region update in place.
 */
export const FinderSection: (props: FinderSectionProps) => JSX.Element =
  function FinderSection({ searchParams }) {
    const { finder } = content;
    return (
      <section id="courts" className="section band-paper" aria-labelledby="finder-heading">
        <div className="container">
          <SectionHeading
            eyebrow={finder.eyebrow}
            heading={finder.heading}
            id="finder-heading"
          />
          <Suspense fallback={<FinderSkeleton />}>
            <FinderBody searchParams={searchParams} />
          </Suspense>
          <noscript>
            <style>{NO_SCRIPT_CSS}</style>
          </noscript>
        </div>
      </section>
    );
  };
