import { shakeOffsets } from '../src/render/camera';

describe('[camera]', () => {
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
});
