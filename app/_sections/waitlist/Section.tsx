import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";
import { WaitlistForm } from "./WaitlistForm";

function Check() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 22 22"
      width="22"
      height="22"
      className="mt-px flex-none"
    >
      <circle cx="11" cy="11" r="11" fill="var(--color-ball)" />
      <path
        d="M6.5 11.5l3 3 6-6.5"
        fill="none"
        stroke="var(--color-ball-ink)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * The waitlist on the court-green band (comps 01, 13–17). A Server Component
 * that reads only static content: no clock, database or request value, so it
 * prerenders. The form and its server action do the request-time work.
 */
export function WaitlistSection() {
  const { waitlist } = content;
  return (
    <section
      id="waitlist"
      className="section band-court on-court"
      aria-labelledby="waitlist-heading"
    >
      <div className="container grid grid-cols-[minmax(0,1fr)_minmax(0,585px)] items-start gap-16 [@media(max-width:1024px)]:gap-10 [@media(max-width:768px)]:grid-cols-1 [@media(max-width:768px)]:gap-8">
        <div className="min-w-0 pt-2.5 [@media(max-width:768px)]:pt-0">
          <SectionHeading
            eyebrow={waitlist.eyebrow}
            heading={waitlist.heading}
            id="waitlist-heading"
            tone="dark"
          />
          <p className="mt-3 mb-0 max-w-[30em] text-lg leading-[1.55] text-on-court">
            {waitlist.lead}
          </p>
          <ul className="mt-7 mb-0 flex list-none flex-col gap-3 p-0">
            {waitlist.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-3 text-base font-semibold leading-snug text-paper">
                <Check />
                <span className="min-w-0">{perk}</span>
              </li>
            ))}
          </ul>
        </div>
        <WaitlistForm />
      </div>
    </section>
  );
}
