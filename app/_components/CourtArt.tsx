import type { ReactNode } from "react";

type CourtArtProps = {
  /** Accessible name for the drawing, from `content.hero.courtArtLabel`. */
  label: string;
  /** Content inset on the court (the hero card); stays in the accessibility tree. */
  children?: ReactNode;
};

/** A pickleball court from above, drawn in CSS (styles.md "Court drawing"). */
export function CourtArt({ label, children }: CourtArtProps) {
  return (
    <div className="court">
      <div className="court-drawing" role="img" aria-label={label}>
        <span className="court-centre court-centre-top" />
        <span className="court-kitchen court-kitchen-top" />
        <span className="court-net" />
        <span className="court-kitchen court-kitchen-bottom" />
        <span className="court-centre court-centre-bottom" />
        <span className="court-ball" />
      </div>
      <div className="court-inset">{children}</div>
    </div>
  );
}
