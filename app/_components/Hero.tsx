import { content } from "@/lib/content";
import { Button } from "./Button";
import { CourtArt } from "./CourtArt";
import { HeroCard } from "./HeroCard";

export function Hero() {
  const { hero } = content;
  return (
    <section className="hero on-court" aria-labelledby="hero-title">
      <div className="container hero-grid">
        <div>
          <p className="hero-eyebrow">{hero.eyebrow}</p>
          <h1 id="hero-title" className="hero-title">
            {hero.headline}{" "}
            <span className="hero-accent">{hero.headlineAccent}</span>
          </h1>
          <p className="hero-lead">{hero.lead}</p>
          <div className="hero-ctas">
            <Button variant="ball" href="#waitlist">
              {hero.primaryCta}
            </Button>
            <Button variant="ghost" href="#live">
              {hero.secondaryCta}
            </Button>
          </div>
        </div>
        <CourtArt label={hero.courtArtLabel}>
          <HeroCard card={hero.card} />
        </CourtArt>
      </div>
    </section>
  );
}
