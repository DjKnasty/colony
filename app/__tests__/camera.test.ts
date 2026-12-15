import { Layer, makeSeats, newMatch } from '../src/sim';
import { lightHexes } from '../src/render/camera';

describe('[camera]', () => {
  test('underground lights include the royal hex and the surface list is empty', () => {
    const world = newMatch(1, undefined, makeSeats('red_ants', 2));
    const me = world.colonies.col1;
    const under = lightHexes(world, Layer.UNDERGROUND, me.id);
    expect(under.some((h) => h.q === me.royal.q && h.r === me.royal.r)).toBe(true);
    expect(lightHexes(world, Layer.SURFACE, me.id)).toEqual([]);
  });
});
