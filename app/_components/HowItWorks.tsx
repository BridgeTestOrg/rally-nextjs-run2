import { content } from "@/lib/content";
import { SectionHeading } from "./SectionHeading";

export function HowItWorks() {
  const { how } = content;
  return (
    <section id="how" className="section band-ground" aria-labelledby="how-heading">
      <div className="container">
        <div className="how-heading">
          <SectionHeading eyebrow={how.eyebrow} heading={how.heading} id="how-heading" />
        </div>
        <ol className="how-steps">
          {how.steps.map((step, index) => (
            <li key={step.title} className="how-step">
              <span className="how-number" aria-hidden="true">
                {index + 1}
              </span>
              <h3 className="how-title">{step.title}</h3>
              <p className="how-body">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
