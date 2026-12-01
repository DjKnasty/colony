/**
 * MapView: the touch hex map. Terrain is baked once per layer into an image,
 * the dynamic overlay is one SkPicture rebuilt on world changes; pan / pinch
 * only change a Reanimated transform on the UI thread (smooth on phones).
 * Gestures: one-finger drag pans, pinch zooms around the fingers, tap selects a hex.
 */
import { Canvas, Fill, Group, Image, Picture } from '@shopify/react-native-skia';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import {
  GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture,
} from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { Hex, HexLayout, Layer, World } from '../sim';
import { buildOverlay } from './overlay';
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
  /** hex the camera starts on (e.g. the local nest) */
  focus: Hex;
  onSelect: (h: Hex | null) => void;
}

export function MapView({ world, version, layer, art, selected, focus, onSelect }: Props) {
  const layout = useMemo(() => new HexLayout(HEX_SIZE), []);
  const [size, setSize] = useState({ w: 0, h: 0 });

  // Terrain: baked once per (world, layer); cached so the layer toggle is instant.
  const cache = useRef<{ world: World | null; layers: (BakedLayer | null)[] }>({ world: null, layers: [] });
  const terrain = useMemo(() => {
    if (cache.current.world !== world) cache.current = { world, layers: [] };
    if (cache.current.layers[layer] === undefined) cache.current.layers[layer] = bakeTerrain(world, layer, art, layout);
    return cache.current.layers[layer];
  }, [world, layer, art, layout]);

  const overlay = useMemo(
    () => buildOverlay(world, layer, art, layout, selected),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [world, version, layer, art, layout, selected?.q, selected?.r],
  );

  // Camera: screen = world * zoom + (tx, ty)
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const zoom = useSharedValue(1);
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

  const pan = usePanGesture({
    minDistance: 6,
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

  const selectAt = (x: number, y: number, tX: number, tY: number, z: number) => {
    const h = layout.fromPixel((x - tX) / z, (y - tY) / z);
    onSelect(world.map.has(h, layer) ? h : null);
  };

  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      selectAt(e.x, e.y, tx.value, ty.value, zoom.value);
    },
  });

  const doubleTapZoom = useTapGesture({
    numberOfTaps: 2,
    onActivate: (e) => {
      'worklet';
      const nz = zoom.value < 1.2 ? Math.min(MAX_ZOOM, zoom.value * 1.8) : Math.max(MIN_ZOOM, zoom.value / 1.8);
      const k = nz / zoom.value;
      tx.value = withTiming(e.x - (e.x - tx.value) * k, { duration: 220 });
      ty.value = withTiming(e.y - (e.y - ty.value) * k, { duration: 220 });
      zoom.value = withTiming(nz, { duration: 220 });
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, tap, doubleTapZoom);

  const transform = useDerivedValue(() => [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }]);

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.fill} onLayout={onLayout} collapsable={false}>
        <Canvas style={styles.fill}>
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
