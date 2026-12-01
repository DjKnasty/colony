/** Web: load the CanvasKit wasm (public/canvaskit.wasm) before any Skia code runs. */
import { WithSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import React from 'react';

export default function Root() {
  return <WithSkiaWeb opts={{ locateFile: () => '/canvaskit.wasm' }} getComponent={() => import('./GameScreen')} fallback={null} />;
}
