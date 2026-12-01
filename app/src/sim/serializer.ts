/** JSON <-> World helpers shared by saves, cloud sync and tests. */
import { World, WorldJSON } from './world';

export function worldToJSONString(world: World, pretty = false): string {
  return JSON.stringify(world.toJSON(), null, pretty ? 1 : undefined);
}

export function worldFromJSONString(text: string): World | null {
  try {
    const d = JSON.parse(text) as WorldJSON;
    if (!d || typeof d !== 'object' || !d.map) return null;
    return World.fromJSON(d);
  } catch {
    return null;
  }
}
