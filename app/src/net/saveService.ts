/**
 * Saves: local first (AsyncStorage, works offline on the phone), then Supabase
 * save_snapshots in the background when configured + signed in.
 * TODO: cloud/local conflict resolution by state_version, slot list UI.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { World, worldFromJSONString, worldToJSONString } from '../sim';
import { loadGameRemote, saveGameRemote } from './supabase';

const PREFIX = 'colony:save:';

export async function saveLocal(world: World, slot = 'autosave'): Promise<boolean> {
  try {
    await AsyncStorage.setItem(PREFIX + slot, worldToJSONString(world));
    return true;
  } catch {
    return false;
  }
}

export async function loadLocal(slot = 'autosave'): Promise<World | null> {
  try {
    const text = await AsyncStorage.getItem(PREFIX + slot);
    return text ? worldFromJSONString(text) : null;
  } catch {
    return null;
  }
}

export async function hasLocalSave(slot = 'autosave'): Promise<boolean> {
  return (await AsyncStorage.getItem(PREFIX + slot)) !== null;
}

export async function deleteLocal(slot = 'autosave'): Promise<void> {
  await AsyncStorage.removeItem(PREFIX + slot);
}

export async function saveRemote(world: World, slot = 'autosave'): Promise<boolean> {
  const res = await saveGameRemote(slot, world.toJSON(), world.gameId);
  return res.ok;
}

export async function loadRemote(slot = 'autosave'): Promise<World | null> {
  const res = await loadGameRemote(slot);
  return res.ok && res.data ? World.fromJSON(res.data as never) : null;
}

/** Local first, then cloud fire-and-forget. */
export async function saveAll(world: World, slot = 'autosave'): Promise<void> {
  await saveLocal(world, slot);
  saveRemote(world, slot).catch(() => {});
}
