// Shared, non-destructive vertical departure for blocks and creatures.
export const LIFT_DURATION = .72;
export const LIFT_DISTANCE = 3.5;
export const APPROACH_DISTANCE = 2.2;
export const PATH_HALF_WIDTH = 1;
export const ICE_LOOKAHEAD = 2;
export const ICE_TRAIL = 48;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function liftAt(age: number) {
  const p = clamp(age / LIFT_DURATION);
  // Accelerate upwards, then shrink in place near the top.
  const rise = LIFT_DISTANCE * p * p;
  const q = clamp((p - .72) / .28);
  return { rise, scale: 1 - q * q * (3 - 2 * q), visible: age < LIFT_DURATION };
}
