import { Layer, makeSeats, newMatch } from '../src/sim';
import { MAP_GRADE } from '../src/render/grade';
import { MAX_ZOOM, MIN_ZOOM, lightHexes, shakeOffsets, zoomAtPoint } from '../src/render/camera';

function focal(s: { tx: number; ty: number; zoom: number; cursorX: number; cursorY: number }) {
  return { x: (s.cursorX - s.tx) / s.zoom, y: (s.cursorY - s.ty) / s.zoom };
}

describe('[camera]', () => {
  const base = { tx: 10, ty: 20, zoom: 1, cursorX: 100, cursorY: 80, min: MIN_ZOOM, max: MAX_ZOOM };

  test('zoom in keeps the world point under the cursor', () => {
    const before = focal(base);
    const next = zoomAtPoint({ ...base, factor: 1.5 });
    expect(next.zoom).toBeCloseTo(1.5, 5);
    expect(focal({ ...next, cursorX: base.cursorX, cursorY: base.cursorY }).x).toBeCloseTo(before.x, 5);
    expect(focal({ ...next, cursorX: base.cursorX, cursorY: base.cursorY }).y).toBeCloseTo(before.y, 5);
  });

  test('zoom out keeps the world point under the cursor', () => {
    const before = focal(base);
    const next = zoomAtPoint({ ...base, factor: 0.5 });
    expect(next.zoom).toBeCloseTo(0.5, 5);
    expect(focal({ ...next, cursorX: base.cursorX, cursorY: base.cursorY }).x).toBeCloseTo(before.x, 5);
    expect(focal({ ...next, cursorX: base.cursorX, cursorY: base.cursorY }).y).toBeCloseTo(before.y, 5);
  });

  test('a factor past the max stays at max and the focal point stays put', () => {
    const atMax = { ...base, zoom: MAX_ZOOM };
    const before = focal(atMax);
    const next = zoomAtPoint({ ...atMax, factor: 4 });
    expect(next.zoom).toBe(MAX_ZOOM);
    expect(next.tx).toBeCloseTo(atMax.tx, 5);
    expect(next.ty).toBeCloseTo(atMax.ty, 5);
    expect(focal({ ...next, cursorX: atMax.cursorX, cursorY: atMax.cursorY }).x).toBeCloseTo(before.x, 5);
  });

  test('shakeOffsets(6) stays within 6px and ends at rest', () => {
    const offsets = shakeOffsets(6);
    expect(offsets).toHaveLength(6);
    for (const o of offsets) {
      expect(Math.abs(o.x)).toBeLessThanOrEqual(6);
      expect(Math.abs(o.y)).toBeLessThanOrEqual(6);
    }
    expect(offsets[offsets.length - 1]).toEqual({ x: 0, y: 0 });
    expect(shakeOffsets(6)).toEqual(offsets);
  });

  test('underground lights include the royal hex and the surface list is empty', () => {
    const world = newMatch(1, undefined, makeSeats('red_ants', 2));
    const me = world.colonies.col1;
    const under = lightHexes(world, Layer.UNDERGROUND, me.id);
    expect(under.some((h) => h.q === me.royal.q && h.r === me.royal.r)).toBe(true);
    expect(lightHexes(world, Layer.SURFACE, me.id)).toEqual([]);
  });

  test('MAP_GRADE is 20 floats and leaves alpha unchanged', () => {
    expect(MAP_GRADE).toHaveLength(20);
    expect(MAP_GRADE.slice(15)).toEqual([0, 0, 0, 1, 0]);
  });
});
