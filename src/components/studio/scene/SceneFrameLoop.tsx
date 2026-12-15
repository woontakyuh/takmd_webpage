import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { usePhone, useRenderTier } from './Device';
import { setCameraMotion } from './motionIdle';
import { tierDensity, trackTier } from './renderTier';
import type { RenderTier } from './renderTier';
import { demandFrames, gestureWindow, motionBudget, refineDensity } from './frameCadence';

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
    const webgl = gl.getContext();
    const context = tier === 'low' && 'fenceSync' in webgl ? webgl : null;
    const pending: WebGLSync[] = [];
    let advancing = false;
    let skippedMs = 0;
    const crop = tier === 'low' && CSS.supports('object-view-box', 'inset(50% 50% 0 0)');
    let previousDensity = gl.getPixelRatio();
    let refining = false;
    const loop = demandFrames((delta, intervalMs) => {
      while (context && pending.length) {
        const fence = pending[0];
        if (context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED) {
          if (pending.length === 1 && advancing && gesture.moving && refining) break;
          skippedMs += intervalMs;
          loop.wake();
          return;
        }
        context.deleteSync(fence);
        pending.shift();
      }
      const elapsed = intervalMs + skippedMs;
      const step = Math.min(.05, delta + skippedMs / 1000);
      skippedMs = 0;
      const state = get();
      const { width, height } = state.size;
      const dpr = state.viewport.dpr;
      const moving = settled && gesture.moving && studio?.getAttribute('data-entry') !== 'capture';
      const resting = tierDensity(tier, width * height, dpr, false);
      const density = moving
        ? budget(refining ? elapsed / 1000 : 0, width * height, tierDensity(tier, width * height, dpr, true))
        : refining ? refineDensity(previousDensity, resting) : resting;
      refining = density < resting;
      setCameraMotion(moving || refining);
      previousDensity = density;
      const ratio = crop ? resting : density;
      if (ratio !== gl.getPixelRatio()) gl.setPixelRatio(ratio);
      if (crop) {
        const canvas = gl.domElement;
        const w = Math.floor(width * density), h = Math.floor(height * density);
        gl.setViewport(0, 0, w / ratio, h / ratio);
        const inset = refining ? `inset(${100 * (1 - h / canvas.height)}% ${100 * (1 - w / canvas.width)}% 0 0)` : '';
        canvas.style.setProperty('object-view-box', inset);
      }
      state.advance(state.clock.elapsedTime + step);
      if (context && settled) {
        const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (fence) pending.push(fence);
      }
      const changed = pose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001)
        || !projection.equals(camera.projectionMatrix);
      pose.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      advancing = changed;
      gesture.advance(step, changed && settled);
      if (gesture.settling || (refining && !gesture.moving)) loop.wake();
      if (onTierChange && settled) {
        const next = sample(elapsed, changed, gesture.busy || refining || !!studio?.querySelector(menus));
        if (next !== tier) onTierChange(next);
      }
    }, window);

    const refresh = () => loop.wake(settled ? .8 : .1);
    wake.current = loop.wake;
    if (settled && onTierChange) loop.wake(2.6);
    const input = (event: Event) => {
      if (event.type === 'blur' && event.target !== window) return;
      if (event.type === 'wheel' && event.target instanceof Element &&
          event.target.closest('.monitor-screen-reader, .tv-screen-reader, [role="dialog"]')) return;
      const scene = event.target === gl.domElement || (event.target instanceof Element && !!event.target.closest('.studio-scene') && !event.target.closest('button, [role="dialog"]'));
      gesture.input(event.type, event instanceof PointerEvent ? event.pointerId : -1, scene);
      if (settled && gesture.moving) setCameraMotion(true);
      loop.wake(gesture.moving || event.type === 'pointermove' ? .15 : .8);
    };
    const events = ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'keydown', 'wheel', 'toggle', 'blur', 'office:motion'] as const;
    const updates = ['office:invalidate', 'resize', 'hashchange', 'popstate', 'pageshow', 'loadeddata', 'seeked'] as const;
    for (const event of events) window.addEventListener(event, input, { passive: true, capture: true });
    for (const event of updates) window.addEventListener(event, refresh, true);
    return () => {
      wake.current = null;
      setCameraMotion(false);
      loop.stop();
      if (crop) {
        gl.domElement.style.removeProperty('object-view-box');
        gl.setViewport(0, 0, get().size.width, get().size.height);
      }
      for (const fence of pending) context?.deleteSync(fence);
      for (const event of events) window.removeEventListener(event, input, true);
      for (const event of updates) window.removeEventListener(event, refresh, true);
    };
  }, [active, get, phone, settled, tier, onTierChange]);
  // Imperative prop effects (lighting, camera commands, reader state) may
  // change no JSX attributes, so wake on their parent commit as well.
  useLayoutEffect(() => { wake.current?.(settled ? .8 : .1); });
  return null;
}
