import { Suspense } from "react";
import { SectionHeading } from "@/app/_components/SectionHeading";
import { content } from "@/lib/content";
import { LiveCards } from "./LiveCards";
import { LiveSkeleton } from "./LiveSkeleton";
import styles from "./live.module.css";

/**
 * Live conditions (`#live`). Synchronous: the eyebrow and heading are part of
 * the prerendered shell, and nothing here reads the clock or the weather.
 * The cards stream in behind one Suspense boundary inside a persistent polite
 * live region; the same-size skeleton holds their place meanwhile.
 */
export function LiveSection() {
  const { live } = content;
  return (
    <section id="live" className="section band-ground" aria-labelledby="live-heading">
      <div className="container">
        <SectionHeading eyebrow={live.eyebrow} heading={live.heading} id="live-heading" />
        <div className={styles.body} aria-live="polite">
          <Suspense
            fallback={
              <>
                <LiveSkeleton />
                <p className={styles.status}>
                  <span>{live.stampLoading}</span>
                </p>
              </>
            }
          >
            <LiveCards />
          </Suspense>
        </div>
      </div>
    </section>
  );
}
