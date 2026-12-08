// Shared, non-destructive vertical departure for blocks and creatures.
export const LIFT_DURATION = .78;
export const LIFT_DISTANCE = 42;
export const APPROACH_DISTANCE = 4.5;
export const PATH_HALF_WIDTH = 1;
export const ICE_LOOKAHEAD = 3;
export const ICE_TRIGGER_LEAD = 1.25;
// The lift trigger and ice frontier use the same threshold, on the same rendered frame.
export function iceStepAt(position:number) { return Math.floor(position + ICE_TRIGGER_LEAD); }
export const ICE_TRAIL = 48;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function liftAt(age: number) {
  const p = clamp(age / LIFT_DURATION);
  // Launch straight up at full size; remove only after leaving the viewport.
  const rise = LIFT_DISTANCE * (.38 * p + .62 * p * p);
  return { rise, scale: 1, visible: age < LIFT_DURATION };
}
