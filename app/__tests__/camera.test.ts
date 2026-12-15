import { HexLayout } from '../src/sim/hex';
import { MAX_ZOOM, MIN_ZOOM, frameCamera } from '../src/render/camera';

describe('[camera]', () => {
  test('frameCamera puts the focus hex near the upper middle and clamps zoom', () => {
    const viewport = { w: 390, h: 844 };
    const layoutSize = 48;
    const focus = { q: 3, r: -2 };
    const frame = frameCamera(viewport, layoutSize, focus);
    expect(Number.isFinite(frame.zoom)).toBe(true);
    expect(Number.isFinite(frame.tx)).toBe(true);
    expect(Number.isFinite(frame.ty)).toBe(true);
    expect(frame.zoom).toBeGreaterThanOrEqual(MIN_ZOOM);
    expect(frame.zoom).toBeLessThanOrEqual(MAX_ZOOM);
    const p = new HexLayout(layoutSize).toPixel(focus);
    expect(p.x * frame.zoom + frame.tx).toBeCloseTo(viewport.w / 2, 5);
    expect(p.y * frame.zoom + frame.ty).toBeCloseTo(viewport.h * 0.45, 5);
  });

  test('a very wide viewport stays at max zoom and a narrow one at min', () => {
    const wide = frameCamera({ w: 4000, h: 800 }, 48, { q: 0, r: 0 });
    const narrow = frameCamera({ w: 40, h: 800 }, 48, { q: 0, r: 0 });
    expect(wide.zoom).toBe(MAX_ZOOM);
    expect(narrow.zoom).toBe(MIN_ZOOM);
    expect(wide.tx).toBeCloseTo(4000 / 2, 5);
    expect(narrow.ty).toBeCloseTo(800 * 0.45, 5);
  });
});
