import { shadersPending } from './compileShaders';
import { changingRecords } from './recordCue';
import { deskLift } from './motionDeskLayout';
import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { riverCadence, riverVisibility } from './riverCadence';
import { usePhone, useRenderTier } from './Device';
import { sceneDetailsHeld, setCameraMotion } from './motionIdle';
import { bufferDensity, tierDensity, trackTier } from './renderTier';
import type { RenderTier } from './renderTier';
import { motionSurface } from './motionSurface';
import { demandFrames, gestureWindow, motionBudget } from './frameCadence';

export function SceneFrameLoop({ active, settled, riverVisible, minimumTier, software, onTierChange }: {
  readonly active: boolean;
  readonly settled: boolean;
  readonly riverVisible: boolean;
  readonly software: boolean;
  readonly minimumTier: 'low' | 'mid';
  readonly onTierChange?: (tier: RenderTier) => void;
}) {
  const tier = useRenderTier();
  const previousLow = useRef(tier === 'low');
  const get = useThree(state => state.get);
  const phone = usePhone();
  const sample = useMemo(() => trackTier(tier, minimumTier), [tier, minimumTier]);
  const warmed = useRef<typeof sample | null>(null);
  const motion = useRef<ReturnType<typeof motionSurface> | undefined>(undefined);
  useLayoutEffect(() => () => {
    motion.current?.dispose();
    motion.current = undefined;
  }, [get]);
  // A settled/inspection change restarts the demand loop, not the GPU.
  // Keep the last submission fenced across that handoff.
  const pending = useRef<WebGLSync[]>([]);
  useLayoutEffect(() => {
    const context = get().gl.getContext();
    return () => {
      if ('deleteSync' in context) for (const fence of pending.current) context.deleteSync(fence);
      pending.current.length = 0;
    };
  }, [get, tier, active]);
  const wasActive = useRef(active);
  const throughWindow = useRef(riverVisible);
  useLayoutEffect(() => { throughWindow.current = riverVisible; }, [riverVisible]);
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
    const desk = deskLift(scene);
    const studio = gl.domElement.closest('.studio');
    const pose = camera.matrixWorld.clone();
    const projection = camera.projectionMatrix.clone();
    const budget = motionBudget(phone);
    const gesture = gestureWindow();
    const visible = riverVisibility(scene);
    const river = settled;
    const canAnimate = () => river && throughWindow.current && !document.hidden && !gesture.busy && visible(camera);
    let ambientPending = false, skipNarrow = false;
    const ambient = riverCadence(tier, phone, () => {
      if (!canAnimate()) return ambient.stop();
      if (software && scene.getObjectByName('Banpo diorama')?.userData.narrowGlazing) {
        skipNarrow = !skipNarrow;
        if (skipNarrow) return ambient.schedule(true);
      } else skipNarrow = false;
      ambientPending = true;
      loop.wake();
    }, window);
    const menus = '[role="menu"]:not([hidden]), [aria-expanded="true"]' +
      (CSS.supports('selector(:popover-open)') ? ', :popover-open' : '');
    const webgl = gl.getContext();
    const context = tier === 'low' && 'fenceSync' in webgl ? webgl : null;
    let surface = motion.current;
    let skippedMs = 0;
    let lastInput = performance.now();
    let renderedInMotion = false;
    const loop = demandFrames((delta, intervalMs) => {
      if (shadersPending(scene)) return;
      // setPixelRatio clears the drawing buffer. Submit the new tier's
      // programs with the old buffer intact, then resize on the first draw.
      if (previousLow.current !== (tier === 'low')) {
        previousLow.current = tier === 'low';
        const state = get();
        state.advance(state.clock.elapsedTime + delta);
        loop.wake();
        return;
      }
      const idleFrame = ambientPending && intervalMs === 0;
      ambientPending = false;
      const barMoving = software && scene.userData.barMoving === true;
      const mechanical = desk.moving || barMoving || (software && changingRecords.has(scene));
      // A captured dial can submit the next pose while the compositor
      // rasterizes its tooltip. Keep the stationary camera's full resolution.
      const inFlight = mechanical || (software && sceneDetailsHeld()) ? 2 : 1;
      while (context && pending.current.length >= inFlight) {
        const fence = pending.current[0];
        if (context.clientWaitSync(fence, 0, 0) === context.TIMEOUT_EXPIRED) {
          // A slow software GPU can skip a river update instead of polling at display rate.
          if (idleFrame && canAnimate()) return ambient.schedule(true);
          skippedMs += intervalMs;
          loop.wake();
          return;
        }
        context.deleteSync(fence);
        pending.current.shift();
      }
      const elapsed = intervalMs + skippedMs;
      const step = Math.min(.05, delta + skippedMs / 1000);
      skippedMs = 0;
      const state = get();
      const { width, height } = state.size;
      const dpr = state.viewport.dpr;
      const dragging = gesture.moving || (software && gesture.movedWhileHeld);
      const moving = (settled || barMoving) && (dragging || mechanical) && studio?.getAttribute('data-entry') !== 'capture';
      const cap = tierDensity(tier, width * height, dpr, moving);
      const density = moving ? budget(renderedInMotion ? elapsed / 1000 : 0, width * height, cap) : cap;
      setCameraMotion(moving);
      renderedInMotion = moving;
      const ratio = bufferDensity(width, height, tierDensity(tier, width * height, dpr, false));
      if (ratio !== gl.getPixelRatio()) gl.setPixelRatio(ratio);
      // Bound the fragment workload while moving on a software rasterizer.
      // At rest, the canvas still uses the full profile density.
      const pixels = width * height;
      const limit = software && ratio === 1
        ? Math.max(.375, Math.min(.65, Math.sqrt(96_000 / pixels)))
        : tierDensity(tier, pixels, dpr, true);
      if (!surface || surface.width !== width || surface.height !== height || surface.cap !== limit) {
        // A density change only resizes the copy texture. Let the replacement
        // acquire the shared program before releasing its last reference.
        const previous = surface;
        motion.current = surface = ratio > Math.min(limit, 1.25) && width && height
          ? motionSurface(gl, width, height, limit, software && !settled)
          : undefined;
        previous?.dispose();
      }
      // The CPU rasterizer also needs a bounded fragment workload during desk
      // travel and while successive map layers are being composited.
      const landscape = software ? scene.getObjectByName('Banpo diorama') : undefined;
      const detail = landscape?.userData.detail;
      const composing = detail && detail.uploaded < detail.expected;
      if (software) {
        // Do not reuse a background during a fade, an inspection, a shade
        // movement or while either map stream is replacing its geometry.
        scene.userData.roomSettled = settled && !composing && !moving && !gesture.busy
          && throughWindow.current && !landscape?.userData.closeDetail?.active
          && performance.now() - lastInput > 800;
      }
      const reduced = (moving || composing) && Math.min(density, limit) < ratio ? surface : undefined;
      reduced?.begin(software && mechanical ? Math.min(.4, density) : density);
      // OrbitControls applies damping per update. After release, account for
      // skipped software frames so residual motion decays at the 60 Hz rate.
      const controls = state.controls;
      if (software && moving && !gesture.held && controls && 'dampingFactor' in controls
        && typeof controls.dampingFactor === 'number') {
        const base = controls.dampingFactor;
        // Physics is capped at 50 ms. Orbit damping instead needs the
        // actual elapsed time, including every skipped 60 Hz slot.
        controls.dampingFactor = 1 - (1 - base) ** (Math.max(step, elapsed / 1000) * 60);
        try { state.advance(state.clock.elapsedTime + step); }
        finally { controls.dampingFactor = base; }
      } else state.advance(state.clock.elapsedTime + step);
      // Submit the scene before the framebuffer copy can block the compositor.
      if (software && moving && reduced) context?.flush();
      reduced?.present();
      if (composing && detail.uploaded === detail.expected) loop.wake();
      if (context) {
        const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (fence) pending.current.push(fence);
        // The completion marker follows the framebuffer copy.
        if (software && gesture.held && reduced) context.flush();
      }
      const changed = pose.elements.some((value, i) => Math.abs(value - camera.matrixWorld.elements[i]) > .00001)
        || !projection.equals(camera.projectionMatrix);
      pose.copy(camera.matrixWorld);
      projection.copy(camera.projectionMatrix);
      gesture.advance(changed && settled);
      ambient.schedule(!moving && canAnimate());
      if (moving || gesture.busy || desk.moving) loop.wake();
      if (onTierChange && settled && !idleFrame) {
        const next = sample(elapsed, changed, gesture.busy || moving || !!studio?.querySelector(menus));
        if (next !== tier) onTierChange(next);
      }
    }, window);

    const refresh = (event: Event) => {
      // Loading or seeking audio changes only the live stereo.
      if (!(event.target instanceof HTMLAudioElement)) lastInput = performance.now();
      loop.wake(settled ? .8 : .1);
    };
    wake.current = seconds => {
      if (seconds === undefined && !desk.moving && !changingRecords.has(scene) && ambient.scheduled && canAnimate()) return;
      loop.wake(seconds);
    };
    if (settled && onTierChange && warmed.current !== sample) {
      warmed.current = sample;
      loop.wake(2.6);
    }
    const input = (event: Event) => {
      if (event.type === 'blur' && event.target !== window) return;
      // Crossing empty space need not evict a settled room. A real hover
      // already bypasses the cache in OfficeRenderer.
      if (event.type !== 'pointermove' || gesture.held) lastInput = performance.now();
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
      for (const event of events) window.removeEventListener(event, input, true);
      for (const event of updates) window.removeEventListener(event, refresh, true);
    };
  }, [active, get, phone, settled, tier, sample, software, onTierChange]);
  // Imperative prop effects (lighting, camera commands, reader state) may
  // change no JSX attributes, so wake on their parent commit as well.
  useLayoutEffect(() => {
    wake.current?.(wasActive.current ? (settled ? .8 : .1) : 0);
    wasActive.current = active;
  });
  return null;
}
