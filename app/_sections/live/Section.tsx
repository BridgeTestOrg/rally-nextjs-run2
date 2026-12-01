import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";

/** Live conditions shell (R-2). The Live ticket replaces this folder. */
export function LiveSection() {
  const { live } = content;
  return (
    <section id="live" className="section band-ground" aria-labelledby="live-heading">
      <div className="container">
        <SectionHeading eyebrow={live.eyebrow} heading={live.heading} id="live-heading" />
      </div>
    </section>
  );
}
