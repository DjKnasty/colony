/**
 * Loads every texture/sprite/font once as Skia objects. Hooks are called in a
 * fixed order (constant key lists), so this is safe under the rules of hooks.
 */
import { SkFont, SkImage, useFont, useImage } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { FONT_SOURCE, PROP_SOURCES, TERRAIN_SOURCES, UNIT_SOURCES } from './art';

export interface Art {
  terrain: Record<string, SkImage>;
  units: Record<string, SkImage>;
  props: Record<string, SkImage>;
  fontSmall: SkFont;
  fontBanner: SkFont;
}

const TERRAIN_KEYS = Object.keys(TERRAIN_SOURCES) as (keyof typeof TERRAIN_SOURCES)[];
const UNIT_KEYS = Object.keys(UNIT_SOURCES) as (keyof typeof UNIT_SOURCES)[];
const PROP_KEYS = Object.keys(PROP_SOURCES) as (keyof typeof PROP_SOURCES)[];

/** Returns null until everything has loaded. */
export function useArt(): Art | null {
  const terrain = TERRAIN_KEYS.map((k) => useImage(TERRAIN_SOURCES[k]));
  const units = UNIT_KEYS.map((k) => useImage(UNIT_SOURCES[k]));
  const props = PROP_KEYS.map((k) => useImage(PROP_SOURCES[k]));
  const fontSmall = useFont(FONT_SOURCE, 11.5);
  const fontBanner = useFont(FONT_SOURCE, 13);
  const all = [...terrain, ...units, ...props];
  const ready = all.every(Boolean) && !!fontSmall && !!fontBanner;
  return useMemo(() => {
    if (!ready) return null;
    const pick = (keys: string[], imgs: (SkImage | null)[]) =>
      Object.fromEntries(keys.map((k, i) => [k, imgs[i] as SkImage]));
    return {
      terrain: pick(TERRAIN_KEYS, terrain),
      units: pick(UNIT_KEYS, units),
      props: pick(PROP_KEYS, props),
      fontSmall: fontSmall as SkFont,
      fontBanner: fontBanner as SkFont,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, ...all, fontSmall, fontBanner]);
}
