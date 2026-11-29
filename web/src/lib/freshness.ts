import { lastConfirmed, yearsSince } from "@openmrs-atlas/shared/filters";
import type { PublicMarker } from "./types.ts";

export { lastConfirmed, yearsSince };

export const FADE_START_YEARS = 2;
export const FADE_END_YEARS = 5;
export const MIN_OPACITY = 0.6;

/**
 * Full opacity until 2 years after confirmation, then linear down to 60% at 5 years,
 * never lower. See specs/map-view, "Gradual fading by freshness".
 */
export function opacityFor(marker: PublicMarker, now: Date): number {
  const years = yearsSince(lastConfirmed(marker), now);
  if (years <= FADE_START_YEARS) return 1;
  if (years >= FADE_END_YEARS) return MIN_OPACITY;
  const t = (years - FADE_START_YEARS) / (FADE_END_YEARS - FADE_START_YEARS);
  return 1 - t * (1 - MIN_OPACITY);
}
