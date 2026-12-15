/**
 * MapView: the touch hex map. Terrain is baked once per layer into an image,
 * the dynamic overlay is one SkPicture rebuilt on world changes; pan / pinch
 * only change a Reanimated transform on the UI thread (smooth on phones).
 * Gestures: one-finger drag pans, pinch zooms around the fingers, tap selects a hex / moves a group.
 */
import { Canvas, ColorMatrix, Fill, Group, Image, Paint, Picture, SkImage, Skia } from '@shopify/react-native-skia';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, StyleSheet, View } from 'react-native';
import {
  GestureDetector, useCompetingGestures, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture,
} from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Hex, HexLayout, HexOnLayer, Layer, World } from '../sim';
import { MAX_ZOOM, MIN_ZOOM, prefersReducedMotion, shakeOffsets, zoomAtPoint } from './camera';
import { MAP_GRADE } from './grade';
import { Highlight, buildOverlay } from './overlay';
import { BakedLayer, HEX_SIZE, Rect, bakeRegion, bakeScale, bakeTerrain, mapBounds, tileRects } from './terrain';

interface LayerBake {
  rev: number;
  preview: BakedLayer | null;
  tiles: Map<string, { image: SkImage; rect: Rect }>;
  queue: Rect[];
  /** tiles baked for the current rev */
  fresh: Set<string>;
}
const tileKey = (r: Rect) => `${Math.round(r.x)},${Math.round(r.y)}`;
import type { Art } from './useArt';

export { MIN_ZOOM, MAX_ZOOM } from './camera';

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
  /** Bump to recenter on `focus` without waiting for a new match. */
  focusNonce?: number;
  /** Bump after a resolved player attack to shake the map only. */
  shakeNonce?: number;
  onSelect: (h: Hex | null) => void;
}

const PERF = typeof window !== 'undefined' && !!(window as unknown as { __debugTaps?: boolean }).__debugTaps;

export function MapView({ world, version, layer, art, selected, highlights = [], focus, focusNonce = 0, shakeNonce = 0, onSelect }: Props) {
  const layout = useMemo(() => new HexLayout(HEX_SIZE), []);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Terrain (perf): a fast low-res preview of the whole layer appears at once,
  // then full-res tiles are baked one per frame, nearest to the camera first,
  // so the UI never freezes on a long bake. Underground re-bakes when tunnels
  // are dug (map.rev); the old tiles stay up until their replacements land.
  const cache = useRef<{ world: World | null; layers: (LayerBake | undefined)[] }>({ world: null, layers: [] });
  const [, setTilesTick] = useState(0);
  const rev = world.map.rev;
  if (cache.current.world !== world) cache.current = { world, layers: [] };
  const want = layer === Layer.UNDERGROUND ? rev : 0;
  let lb = cache.current.layers[layer];
  if (!lb || lb.rev !== want) {
    const t0 = Date.now();
    const preview = bakeTerrain(world, layer, art, layout);
    if (PERF) console.log('perf preview', layer, Date.now() - t0);
    lb = { rev: want, preview, tiles: lb?.tiles ?? new Map(), queue: [], fresh: new Set() };
    cache.current.layers[layer] = lb;
  }
  const terrain = lb.preview;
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
  useEffect(() => {
    const entry = cache.current.layers[layer];
    if (!entry || size.w === 0) return;
    const scale = bakeScale(world, layout);
    // world point at the screen centre, so visible tiles bake first
    const z = zoom.value || 1;
    const center = { x: (size.w / 2 - tx.value) / z, y: (size.h / 2 - ty.value) / z };
    entry.queue = tileRects(world, layout, center).filter((r) => !entry.fresh.has(tileKey(r)));
    let cancelled = false;
    let handle: ReturnType<typeof setTimeout> | null = null;
    const t0 = Date.now();
    const step = () => {
      if (cancelled) return;
      const r = entry.queue.shift();
      if (!r) {
        if (PERF) {
          console.log('perf tiles done', layer, Date.now() - t0);
          (window as unknown as Record<string, boolean>)[`__tilesDone${layer}`] = true;
        }
        return;
      }
      const img = bakeRegion(world, layer, art, layout, r, scale);
      if (img) {
        entry.tiles.set(tileKey(r), { image: img, rect: r });
        entry.fresh.add(tileKey(r));
        setTilesTick((n) => n + 1);
      }
      handle = setTimeout(step, 16);
    };
    handle = setTimeout(step, 50);
    return () => {
      cancelled = true;
      if (handle) clearTimeout(handle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, layer, want, art, layout, size.w, size.h]);
  const tiles = [...lb.tiles.values()];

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

  const framed = useRef<string | null>(null);
  const worldGen = useRef(0);
  const seenWorld = useRef<World | null>(null);
  if (seenWorld.current !== world) {
    seenWorld.current = world;
    worldGen.current += 1;
  }
  useEffect(() => {
    if (!size.w) return;
    const key = `${worldGen.current}:${focusNonce}:${focus.q},${focus.r}`;
    if (framed.current === key) return;
    framed.current = key;
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, size.w / (layout.size * 1.732 * 4.6)));
    const p = layout.toPixel(focus);
    const txN = size.w / 2 - p.x * z;
    const tyN = size.h * 0.45 - p.y * z;
    if (prefersReducedMotion()) {
      zoom.value = z;
      tx.value = txN;
      ty.value = tyN;
    } else {
      const ease = { duration: 280, easing: Easing.out(Easing.cubic) };
      zoom.value = withTiming(z, ease);
      tx.value = withTiming(txN, ease);
      ty.value = withTiming(tyN, ease);
    }
  }, [size, world, focusNonce, focus.q, focus.r, layout, tx, ty, zoom]);

  const shaken = useRef(0);
  useEffect(() => {
    if (!shakeNonce || shaken.current === shakeNonce || prefersReducedMotion()) {
      shaken.current = shakeNonce;
      return;
    }
    shaken.current = shakeNonce;
    const baseX = tx.value;
    const baseY = ty.value;
    const timers = shakeOffsets(6).map((o, i) => setTimeout(() => {
      tx.value = baseX + o.x;
      ty.value = baseY + o.y;
    }, i * 40));
    return () => { for (const t of timers) clearTimeout(t); };
  }, [shakeNonce, tx, ty]);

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
  const grade = useMemo(() => {
    try {
      if (!Skia.ColorFilter?.MakeMatrix(MAP_GRADE)) return undefined;
      return <Paint><ColorMatrix matrix={MAP_GRADE} /></Paint>;
    } catch {
      return undefined;
    }
  }, []);

  const onWheel = (e: { preventDefault?: () => void; nativeEvent: { deltaY: number; offsetX?: number; offsetY?: number; locationX?: number; locationY?: number } }) => {
    e.preventDefault?.();
    const ne = e.nativeEvent;
    const cursorX = ne.offsetX ?? ne.locationX ?? 0;
    const cursorY = ne.offsetY ?? ne.locationY ?? 0;
    const frame = zoomAtPoint({
      tx: tx.value, ty: ty.value, zoom: zoom.value || 1, cursorX, cursorY,
      factor: Math.exp(-ne.deltaY * 0.001), min: MIN_ZOOM, max: MAX_ZOOM,
    });
    zoom.value = frame.zoom;
    tx.value = frame.tx;
    ty.value = frame.ty;
    clamp();
  };

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.fill} onLayout={onLayout} collapsable={false} {...(Platform.OS === 'web' ? { onWheel } : {})}>
        <Canvas style={styles.fill} pointerEvents="none">
          <Fill color={layer === Layer.SURFACE ? '#14100b' : '#0b0806'} />
          <Group transform={transform} layer={grade}>
            {terrain && (
              <Image image={terrain.image} x={terrain.rect.x} y={terrain.rect.y} width={terrain.rect.w} height={terrain.rect.h} fit="fill" />
            )}
            {tiles.map((t) => (
              <Image key={tileKey(t.rect)} image={t.image} x={t.rect.x} y={t.rect.y} width={t.rect.w} height={t.rect.h} fit="fill" />
            ))}
            <Picture picture={overlay} />
          </Group>
        </Canvas>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
