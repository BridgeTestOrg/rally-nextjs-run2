/** Playability verdict for one forecast hour. Pure and client-safe. */
export type Verdict = "playable" | "breezy" | "not_today";

export type Conditions = { tempF: number; windMph: number; rainPct: number };

/**
 * - `not_today` when wind ≥ 18 mph, rain ≥ 60% or temperature < 40°F;
 * - otherwise `playable` when wind < 12 mph and rain < 30%;
 * - otherwise `breezy`.
 */
export function verdict({ tempF, windMph, rainPct }: Conditions): Verdict {
  if (windMph >= 18 || rainPct >= 60 || tempF < 40) return "not_today";
  if (windMph < 12 && rainPct < 30) return "playable";
  return "breezy";
}
