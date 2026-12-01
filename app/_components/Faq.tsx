import { content } from "@/lib/content";
import { SectionHeading } from "./SectionHeading";

export function Faq() {
  const { faq } = content;
  return (
    <section id="faq" className="section band-paper" aria-labelledby="faq-heading">
      <div className="container">
        <div className="faq-heading">
          <SectionHeading eyebrow={faq.eyebrow} heading={faq.heading} id="faq-heading" />
        </div>
        <div className="faq-list">
          {faq.items.map((item) => (
            <details key={item.q} className="faq-item">
              <summary className="faq-question">
                <span>{item.q}</span>
                <span className="faq-icon" aria-hidden="true" />
              </summary>
              <p className="faq-answer">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
