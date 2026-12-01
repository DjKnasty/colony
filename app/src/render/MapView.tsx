/**
 * MapView: the touch hex map. Terrain is baked once per layer into an image,
 * the dynamic overlay is one SkPicture rebuilt on world changes; pan / pinch
 * only change a Reanimated transform on the UI thread (smooth on phones).
 * Gestures: one-finger drag pans, pinch zooms around the fingers, tap selects a hex / moves a group.
 */
import { Canvas, Fill, Group, Image, Picture } from '@shopify/react-native-skia';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import {
  GestureDetector, useCompetingGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture,
} from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Hex, HexLayout, HexOnLayer, Layer, World } from '../sim';
import { Highlight, buildOverlay } from './overlay';
import { BakedLayer, HEX_SIZE, bakeTerrain, mapBounds } from './terrain';
import type { Art } from './useArt';

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.6;

interface Props {
  world: World;
  version: number;
  layer: Layer;
  art: Art;
  selected: Hex | null;
  /** lit hexes (move / attack / build / dig targets); only the shown layer is drawn */
  highlights: Highlight[];
  /** hex the camera starts on (e.g. the local nest) */
  focus: Hex;
  onSelect: (h: Hex | null) => void;
}

const PERF = typeof window !== 'undefined' && !!(window as unknown as { __debugTaps?: boolean }).__debugTaps;

export function MapView({ world, version, layer, art, selected, highlights = [], focus, onSelect }: Props) {
  const layout = useMemo(() => new HexLayout(HEX_SIZE), []);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Terrain: baked once per (world, layer); cached so the layer toggle is instant.
  // Re-baked when tiles are dug/built (map.rev) so new tunnels and chambers show up.
  const cache = useRef<{ world: World | null; layers: (BakedLayer | null)[]; revs: number[] }>({ world: null, layers: [], revs: [] });
  const rev = world.map.rev;
  const terrain = useMemo(() => {
    if (cache.current.world !== world) cache.current = { world, layers: [], revs: [] };
    const stale = layer === Layer.UNDERGROUND && cache.current.revs[layer] !== rev;
    if (cache.current.layers[layer] === undefined || stale) {
      const t0 = Date.now();
      cache.current.layers[layer] = bakeTerrain(world, layer, art, layout);
      if (PERF) console.log('perf bake', layer, Date.now() - t0);
      cache.current.revs[layer] = rev;
    }
    return cache.current.layers[layer];
  }, [world, layer, art, layout, rev]);

  const overlay = useMemo(
    () => {
      const t0 = Date.now();
      const p = buildOverlay(world, layer, art, layout, selected, highlights.filter((h) => h.at.layer === layer));
      if (PERF) console.log('perf overlay', Date.now() - t0);
      return p;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [world, version, layer, art, layout, selected?.q, selected?.r, highlights],
  );

  // Camera: screen = world * zoom + (tx, ty)
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const zoom = useSharedValue(1);
  // Web automation hook (screenshot scripts): hex -> screen point.
  if (PERF) {
    (window as unknown as { __hexToScreen?: unknown }).__hexToScreen = (q: number, r: number) => {
      const p = layout.toPixel({ q, r });
      return { x: p.x * zoom.value + tx.value, y: p.y * zoom.value + ty.value };
    };
  }
  const bounds = useMemo(() => mapBounds(world, layout, 0.5), [world, layout]);
  const vw = useSharedValue(0);
  const vh = useSharedValue(0);

  const centered = useRef<World | null>(null);
  useEffect(() => {
    if (!size.w || centered.current === world) return;
    centered.current = world;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, size.w / (layout.size * 1.732 * 4.6)));
    const p = layout.toPixel(focus);
    zoom.value = z;
    tx.value = size.w / 2 - p.x * z;
    ty.value = size.h * 0.45 - p.y * z;
  }, [size, world, focus, layout, tx, ty, zoom]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    vw.value = width;
    vh.value = height;
    setSize({ w: width, h: height });
  };

  const bx = bounds.x, by = bounds.y, bw = bounds.w, bh = bounds.h;
  const clamp = () => {
    'worklet';
    const z = zoom.value;
    // keep at least ~40% of the viewport over the map
    const minX = vw.value * 0.6 - (bx + bw) * z;
    const maxX = vw.value * 0.4 - bx * z;
    const minY = vh.value * 0.6 - (by + bh) * z;
    const maxY = vh.value * 0.4 - by * z;
    tx.value = Math.min(maxX, Math.max(minX, tx.value));
    ty.value = Math.min(maxY, Math.max(minY, ty.value));
  };

  // All gesture callbacks are UI-thread worklets (one Reanimated detector for the
  // whole composition); taps hop to JS with scheduleOnRN. Mixing a runOnJS tap into
  // the same composition is what we avoid here, since it behaved differently on native.
  const pan = usePanGesture({
    minDistance: 8,
    maxPointers: 2,
    onUpdate: (e) => {
      'worklet';
      tx.value += e.changeX;
      ty.value += e.changeY;
      clamp();
    },
  });

  const pinch = usePinchGesture({
    onUpdate: (e) => {
      'worklet';
      const nz = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom.value * e.scaleChange));
      const k = nz / zoom.value;
      tx.value = e.focalX - (e.focalX - tx.value) * k;
      ty.value = e.focalY - (e.focalY - ty.value) * k;
      zoom.value = nz;
      clamp();
    },
  });

  // Stable JS-side tap handler reading the latest props through a ref, so the
  // UI-thread tap worklet never calls a stale closure on device.
  const latest = useRef({ onSelect, world, layer });
  latest.current = { onSelect, world, layer };
  const selectAt = useMemo(
    () => (wx: number, wy: number) => {
      const { onSelect: cb, world: w, layer: l } = latest.current;
      const h = layout.fromPixel(wx, wy);
      try {
        cb(w.map.has(h, l) ? h : null);
      } catch (e) {
        console.error('tap handler failed', e);
      }
    },
    [layout],
  );

  const tap = useTapGesture({
    maxDistance: 10,
    onActivate: (e) => {
      'worklet';
      scheduleOnRN(selectAt, (e.x - tx.value) / zoom.value, (e.y - ty.value) / zoom.value);
    },
  });

  // Race: a quick touch is a tap (select / move); any drag or pinch wins instead.
  const panZoom = useSimultaneousGestures(pan, pinch);
  const gesture = useCompetingGestures(panZoom, tap);

  const transform = useDerivedValue(() => [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.fill} onLayout={onLayout} collapsable={false}>
        <Canvas style={styles.fill} pointerEvents="none">
          <Fill color={layer === Layer.SURFACE ? '#14100b' : '#0b0806'} />
          <Group transform={transform}>
            {terrain && (
              <Image image={terrain.image} x={terrain.rect.x} y={terrain.rect.y} width={terrain.rect.w} height={terrain.rect.h} fit="fill" />
            )}
            <Picture picture={overlay} />
          </Group>
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
