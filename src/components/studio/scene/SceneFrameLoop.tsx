import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { BlindLift } from '../types';
import { riverCadence, riverVisibility } from './riverCadence';
import { usePhone, useRenderTier } from './Device';
import { setCameraMotion } from './motionIdle';
import { bufferDensity, tierDensity, trackTier } from './renderTier';
import type { RenderTier } from './renderTier';
import { motionSurface } from './motionSurface';
import { demandFrames, gestureWindow, motionBudget } from './frameCadence';

export function SceneFrameLoop({ active, settled, riverLift, windowView, minimumTier, software, onTierChange }: {
  readonly active: boolean;
  readonly settled: boolean;
  readonly windowView: boolean;
  readonly riverLift: BlindLift | null;
  readonly software: boolean;
  readonly minimumTier: 'low' | 'mid';
  readonly onTierChange?: (tier: RenderTier) => void;
}) {
  const tier = useRenderTier();
  const get = useThree(state => state.get);
  const phone = usePhone();
  const sample = useMemo(() => trackTier(tier, minimumTier), [tier, minimumTier]);
  const warmed = useRef<typeof sample | null>(null);
  const motion = useRef<ReturnType<typeof motionSurface> | undefined>(undefined);
  useLayoutEffect(() => () => {
    motion.current?.dispose();
    motion.current = undefined;
  }, [get]);
  const wasActive = useRef(active);
  const lift = useRef(riverLift);
  useLayoutEffect(() => { lift.current = riverLift; }, [riverLift]);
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
    const { camera, gl, scene } = get();
    const studio = gl.domElement.closest('.studio');
    const pose = camera.matrixWorld.clone();
    const projection = camera.projectionMatrix.clone();
    const budget = motionBudget(phone);
    const gesture = gestureWindow();
    const visible = riverVisibility(scene);
    const river = settled;
    const canAnimate = () => river && !!lift.current && !document.hidden && !gesture.busy && visible(camera, lift.current);
    let ambientPending = false;
    const ambient = riverCadence(windowView ? 'high' : tier, !windowView && phone, () => {
      if (!canAnimate()) return ambient.stop();
      ambientPending = true;
      loop.wake();
    }, window);
    const menus = '[role="menu"]:not([hidden]), [aria-expanded="true"]' +
      (CSS.supports('selector(:popover-open)') ? ', :popover-open' : '');
    const webgl = gl.getContext();
    const context = tier === 'low' && 'fenceSync' in webgl ? webgl : null;
    const pending: WebGLSync[] = [];
    let surface = motion.current;
    let skippedMs = 0;
    let renderedInMotion = false;
    const loop = demandFrames((delta, intervalMs) => {
      const idleFrame = ambientPending && intervalMs === 0;
      ambientPending = false;
      while (context && pending.length) {
        const fence = pending[0];
        if (context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED) {
          // A slow software GPU can skip a river update instead of polling at display rate.
          if (idleFrame && canAnimate()) return ambient.schedule(true);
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
      const cap = tierDensity(tier, width * height, dpr, moving);
      const density = moving ? budget(renderedInMotion ? elapsed / 1000 : 0, width * height, cap) : cap;
      setCameraMotion(moving);
      renderedInMotion = moving;
      const ratio = bufferDensity(width, height, tierDensity(tier, width * height, dpr, false));
      if (ratio !== gl.getPixelRatio()) gl.setPixelRatio(ratio);
      const limit = software && ratio === 1
        ? Math.min(1, Math.max(.5, Math.sqrt(176_000 / (width * height))))
        : tierDensity(tier, width * height, dpr, true);
      if (surface && (surface.width !== width || surface.height !== height || surface.cap !== limit)) {
        surface.dispose();
        motion.current = surface = undefined;
      }
      if (!surface && ratio > Math.min(limit, 1.25) && width && height) {
        motion.current = surface = motionSurface(gl, width, height, limit);
      }
      // Avoid the extra copy for small 1x reading views. On larger software
      // canvases the cost of full-resolution shading slows the camera itself.
      const direct = software && ratio === 1 && width * height <= 400_000 && studio?.hasAttribute('data-selected');
      const reduced = moving && !direct && Math.min(density, limit) < ratio ? surface : undefined;
      reduced?.begin(density);
      state.advance(state.clock.elapsedTime + step);
      reduced?.present();
      if (context) {
        const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (fence) pending.push(fence);
      }
      const changed = pose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001)
        || !projection.equals(camera.projectionMatrix);
      pose.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      gesture.advance(changed && settled);
      ambient.schedule(!moving && canAnimate());
      if (moving || gesture.busy) loop.wake();
      if (onTierChange && settled && !idleFrame) {
        const next = sample(elapsed, changed, gesture.busy || moving || !!studio?.querySelector(menus));
        if (next !== tier) onTierChange(next);
      }
    }, window);

    const refresh = () => loop.wake(settled ? .8 : .1);
    wake.current = seconds => {
      if (seconds === undefined && ambient.scheduled && canAnimate()) return;
      loop.wake(seconds);
    };
    if (settled && onTierChange && warmed.current !== sample) {
      warmed.current = sample;
      loop.wake(2.6);
    }
    const input = (event: Event) => {
      if (event.type === 'blur' && event.target !== window) return;
      if (event.target instanceof Element && event.target.closest('[data-dial]')) return;
      if (event.type === 'wheel' && event.target instanceof Element &&
          event.target.closest('.monitor-screen-reader, .tv-screen-reader, [role="dialog"]')) return;
      const scene = event.target === gl.domElement || (event.target instanceof Element && !!event.target.closest('.studio-scene') && !event.target.closest('button, [role="dialog"]'));
      gesture.input(event.type, event instanceof PointerEvent ? event.pointerId : -1, scene);
      if (gesture.busy) ambient.stop();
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
      ambient.stop();
      loop.stop();
      for (const fence of pending) context?.deleteSync(fence);
      for (const event of events) window.removeEventListener(event, input, true);
      for (const event of updates) window.removeEventListener(event, refresh, true);
    };
  }, [active, get, phone, settled, tier, sample, software, windowView, onTierChange]);
  // Imperative prop effects (lighting, camera commands, reader state) may
  // change no JSX attributes, so wake on their parent commit as well.
  useLayoutEffect(() => {
    wake.current?.(wasActive.current ? (settled ? .8 : .1) : 0);
    wasActive.current = active;
  });
  return null;
}
