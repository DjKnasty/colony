/** Tiny color helpers for faction colors (hex strings from factions.json). */
export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const darken = ([r, g, b]: RGB, k: number): RGB => [r * (1 - k), g * (1 - k), b * (1 - k)];
export const lighten = ([r, g, b]: RGB, k: number): RGB => [r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k];
export const rgba = ([r, g, b]: RGB, a = 1): string => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
