"use client";

import { useSyncExternalStore } from "react";
import { Badge } from "./Badge";

type CardLine = { name: string; line: string };

export type HeroCardContent = {
  default: CardLine & { badge: string };
  nearYouBadge: string;
  byTimeZone: Record<string, CardLine>;
};

// The time zone does not change during a visit, so there is nothing to subscribe to.
const subscribe = () => () => {};
const getSnapshot = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
// The server render and hydration always use the default card.
const getServerSnapshot = (): string | null => null;

export function HeroCard({ card }: { card: HeroCardContent }) {
  const timeZone = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const nearYou =
    timeZone !== null &&
    Object.prototype.hasOwnProperty.call(card.byTimeZone, timeZone)
      ? card.byTimeZone[timeZone]
      : null;

  const badge = nearYou ? card.nearYouBadge : card.default.badge;
  const { name, line } = nearYou ?? card.default;

  return (
    <div className="hero-card">
      <Badge variant="success">{badge}</Badge>
      <div className="hero-card-text">
        <p className="hero-card-name">{name}</p>
        <p className="hero-card-line">{line}</p>
      </div>
    </div>
  );
}
