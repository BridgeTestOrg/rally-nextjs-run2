import type { JSX } from "react";
import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";

type FinderSectionProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Court finder shell (R-2). The Finder ticket replaces this folder and reads
 * `searchParams`; the shell neither awaits nor reads it.
 */
export const FinderSection: (props: FinderSectionProps) => JSX.Element =
  function FinderSection() {
    const { finder } = content;
    return (
      <section id="courts" className="section band-paper" aria-labelledby="finder-heading">
        <div className="container">
          <SectionHeading
            eyebrow={finder.eyebrow}
            heading={finder.heading}
            id="finder-heading"
          />
        </div>
      </section>
    );
  };
