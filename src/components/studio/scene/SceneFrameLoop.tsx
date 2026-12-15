import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { usePhone, useRenderTier } from './Device';
import { tierDensity, trackTier } from './renderTier';
import type { RenderTier } from './renderTier';
import { demandFrames, motionBudget } from './frameCadence';

export function SceneFrameLoop({ active, settled, onTierChange }: {
  readonly active: boolean;
  readonly settled: boolean;
  readonly onTierChange?: (tier: RenderTier) => void;
}) {
  const tier = useRenderTier();
  const get = useThree(state => state.get);
  const phone = usePhone();
  const wake = useRef<((seconds?: number) => void) | null>(null);
  // Fiber's default invalidate ignores frameloop="never". Give controls,
  // texture loaders and host commits one stable callback across visibility changes.
  useLayoutEffect(() => {
    const { set, invalidate } = get();
    set({ invalidate: () => wake.current?.() });
    return () => set({ invalidate });
  }, [get]);
  useLayoutEffect(() => {
    if (!active) return;
    const { camera, gl } = get();
    const studio = gl.domElement.closest('.studio');
    const pose = camera.matrixWorld.clone();
    const projection = camera.projectionMatrix.clone();
    const budget = motionBudget(phone);
    let motionTail = 0;
    const sample = trackTier(tier);
    const loop = demandFrames((delta, intervalMs) => {
      const state = get();
      const { width, height } = state.size;
      const dpr = state.viewport.dpr;
      const preserve = dpr > 1.25 || studio?.hasAttribute('data-reading') || studio?.getAttribute('data-entry') === 'capture';
      const moving = settled && motionTail > 0 && !preserve;
      const resting = tierDensity(tier, width * height, dpr, false);
      const density = moving ? Math.min(budget(delta, width * height, dpr), tierDensity(tier, width * height, dpr, true)) : resting;
      if (density !== gl.getPixelRatio()) gl.setPixelRatio(density);
      state.advance(state.clock.elapsedTime + delta);
      const changed = pose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001)
        || !projection.equals(camera.projectionMatrix);
      pose.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      // Avoid reallocating the drawing buffer on a single quiet frame mid-drag.
      motionTail = changed && settled ? .1 : Math.max(0, motionTail - delta);
      if (motionTail > 0 || density !== resting) loop.wake();
      if (onTierChange && settled) {
        const next = sample(intervalMs, changed);
        if (next !== tier) onTierChange(next);
      }
    }, window);

    const refresh = () => loop.wake(settled ? .8 : .1);
    wake.current = loop.wake;
    if (settled && onTierChange) loop.wake(2.6);
    const input = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.studio-dialog')) return;
      if (tier !== 'high' && (event.type === 'wheel' || (event instanceof PointerEvent && event.buttons))) motionTail = .14;
      loop.wake(event.type === 'pointermove' ? .15 : .8);
    };
    const events = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'keydown', 'wheel'] as const;
    const updates = ['office:invalidate', 'resize', 'hashchange', 'popstate', 'pageshow', 'loadeddata', 'seeked'] as const;
    for (const event of events) window.addEventListener(event, input, { passive: true, capture: true });
    for (const event of updates) window.addEventListener(event, refresh, true);
    return () => {
      wake.current = null;
      loop.stop();
      for (const event of events) window.removeEventListener(event, input, true);
      for (const event of updates) window.removeEventListener(event, refresh, true);
    };
  }, [active, get, phone, settled, tier, onTierChange]);
  // Imperative prop effects (lighting, camera commands, reader state) may
  // change no JSX attributes, so wake on their parent commit as well.
  useLayoutEffect(() => { wake.current?.(settled ? .8 : .1); });
  return null;
}
