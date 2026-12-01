import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";

/** Waitlist shell (R-2) on the court-green band. The Waitlist ticket replaces this folder. */
export function WaitlistSection() {
  const { waitlist } = content;
  return (
    <section
      id="waitlist"
      className="section band-court on-court"
      aria-labelledby="waitlist-heading"
    >
      <div className="container">
        <SectionHeading
          eyebrow={waitlist.eyebrow}
          heading={waitlist.heading}
          id="waitlist-heading"
          tone="dark"
        />
      </div>
    </section>
  );
}
