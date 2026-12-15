/**
 * Pure camera motion helpers. No React. Not a simulation input.
 */

/** Deterministic shake that settles at the origin. Each axis stays within ±6px. */
export function shakeOffsets(steps: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < steps; i++) {
    if (i === steps - 1) {
      out.push({ x: 0, y: 0 });
      continue;
    }
    const amp = 6 * (1 - i / Math.max(1, steps - 1));
    const sign = i % 2 === 0 ? 1 : -1;
    out.push({
      x: Math.round(sign * amp * 10) / 10,
      y: Math.round(sign * -amp * 0.5 * 10) / 10,
    });
  }
  return out;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
