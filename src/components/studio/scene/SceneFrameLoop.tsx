import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { usePhone, useRenderTier } from './Device';
import { tierDensity, trackTier } from './renderTier';
import type { RenderTier } from './renderTier';
import { demandFrames, gestureWindow, motionBudget } from './frameCadence';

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
    const gesture = gestureWindow();
    const menus = '[role="menu"]:not([hidden]), [aria-expanded="true"]' +
      (CSS.supports('selector(:popover-open)') ? ', :popover-open' : '');
    const sample = trackTier(tier);
    const loop = demandFrames((delta, intervalMs) => {
      const state = get();
      const { width, height } = state.size;
      const dpr = state.viewport.dpr;
      const preserve = dpr > 1.25 || studio?.hasAttribute('data-reading') || studio?.getAttribute('data-entry') === 'capture';
      const moving = settled && gesture.moving && !preserve;
      const resting = tierDensity(tier, width * height, dpr, false);
      const density = moving ? gesture.lock(Math.min(budget(delta, width * height, dpr), tierDensity(tier, width * height, dpr, true))) : resting;
      if (density !== gl.getPixelRatio()) gl.setPixelRatio(density);
      state.advance(state.clock.elapsedTime + delta);
      const changed = pose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001)
        || !projection.equals(camera.projectionMatrix);
      pose.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      gesture.advance(delta, changed && settled);
      if (gesture.settling || (!gesture.busy && density !== resting)) loop.wake();
      if (onTierChange && settled) {
        const next = sample(intervalMs, changed, gesture.busy || !!studio?.querySelector(menus));
        if (next !== tier) onTierChange(next);
      }
    }, window);

    const refresh = () => loop.wake(settled ? .8 : .1);
    wake.current = loop.wake;
    if (settled && onTierChange) loop.wake(2.6);
    const input = (event: Event) => {
      if (event.type === 'blur' && event.target !== window) return;
      const scene = event.target === gl.domElement || (event.target instanceof Element && !!event.target.closest('.studio-scene') && !event.target.closest('button, [role="dialog"]'));
      gesture.input(event.type, event instanceof PointerEvent ? event.pointerId : -1, scene);
      loop.wake(event.type === 'pointermove' ? .15 : .8);
    };
    const events = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'keydown', 'wheel', 'toggle', 'blur'] as const;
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
