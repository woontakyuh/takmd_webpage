import { useTexture } from '@react-three/drei';
import { Canvas, events } from '@react-three/fiber';
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BasicShadowMap, MathUtils, PCFShadowMap, type WebGLRenderer } from 'three';
import { shadeTransmission } from './scene/verticalLayout';
import { OfficeRenderer } from './scene/OfficeRenderer';
import { SceneFrameLoop } from './scene/SceneFrameLoop';
import { useSceneInspection } from './scene/SceneInspection';
import { GuidedViewProvider } from './scene/GuidedView';
import { RoomReadyProvider } from './scene/DeferredAssets';
import { DeviceProvider, RenderTierContext } from './scene/Device';
import { detectTier } from './scene/renderTier';
import type { RenderTier } from './scene/renderTier';
import { servePhoneImages } from './scene/phoneImages';
import type { StudioSceneProps } from './types';
import { CameraRig } from './scene/CameraRig';
import { TOUR } from './scene/config';
import { ACADEMIC_OFFICE, RIVER_SHELL } from './scene/roomEdition';
import { RiverView } from './scene/RiverView';
import { preloadRoomAssets } from './scene/preloadRoomAssets';
import { OfficeDetails } from './scene/OfficeDetails';

// OrbitControls and tap cancellation observe native pointer events. Avoid
// picking the whole room just to reject a hover while a button is held.
// Meshes with an explicit Fiber capture still own their drag.
const officeEvents: typeof events = store => {
  const manager = events(store);
  const handlers = manager.handlers;
  if (handlers) {
    const move = handlers.onPointerMove;
    handlers.onPointerMove = event => {
      if (event instanceof PointerEvent && event.buttons && !store.getState().internal.capturedMap.has(event.pointerId)) return;
      move(event);
    };
  }
  return manager;
};

// Model modules must not start downloads until device-specific URLs and Draco are configured.
export function prepareOffice(mobile: boolean, night: boolean) {
  if (ACADEMIC_OFFICE || mobile) servePhoneImages(mobile);
  preloadRoomAssets(mobile, night);
}

function limitTextures(gl: WebGLRenderer, software: boolean, mobile: boolean) {
  if (software) gl.capabilities.getMaxAnisotropy = () => 1;
  gl.capabilities.maxTextureSize = Math.min(gl.capabilities.maxTextureSize, mobile ? 1024 : 2048);
}

export function StudioScene(props: StudioSceneProps & {
  readonly generation: number;
  readonly contextLost: boolean;
  readonly onContextLost: (event: Event) => void;
  readonly onContextRestored: () => void;
}) {
  const [hardware] = useState(detectTier);
  const { inspection } = useSceneInspection();
  const windowView = inspection?.id === 'window';
  const shades = windowView ? 'stacked' : props.shades;
  const ambient = RIVER_SHELL && props.roomReady && props.entry === 'complete' && !props.reducedMotion
    && !props.paused && !props.selected && !props.focused && !props.readingObject && (!inspection || windowView || !!inspection.seat);
  const [tier, setTier] = useState<RenderTier>(hardware.tier);
  useEffect(() => {
    document.documentElement.dataset.tier = tier;
    console.info('[office] render tier', tier, hardware.forced ? 'forced' : 'automatic');
    return () => { delete document.documentElement.dataset.tier; };
  }, [hardware, tier]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<WebGLRenderer | null>(null);
  const [visible, setVisible] = useState(true);
  const [coarsePointer, setCoarsePointer] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const update = () => setCoarsePointer(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const mobile = props.compact || coarsePointer;
  // Three replaces its capabilities object on context restoration.
  useLayoutEffect(() => {
    if (renderer.current) limitTextures(renderer.current, hardware.software, mobile);
  }, [props.generation, hardware.software, mobile]);
  useEffect(() => {
    let inViewport = true;
    const update = () => setVisible(inViewport && !document.hidden);
    const observer = new IntersectionObserver(entries => {
      inViewport = entries.some(entry => entry.isIntersecting);
      update();
    });
    if (canvas.current) observer.observe(canvas.current);
    document.addEventListener('visibilitychange', update);
    update();
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); };
  }, []);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    element.addEventListener('webglcontextlost', props.onContextLost);
    element.addEventListener('webglcontextrestored', props.onContextRestored);
    return () => {
      element.removeEventListener('webglcontextlost', props.onContextLost);
      element.removeEventListener('webglcontextrestored', props.onContextRestored);
    };
  }, [props.onContextLost, props.onContextRestored]);
  const { sun } = props.lighting;
  const skyFill = MathUtils.smoothstep(sun.altitude, -6, 32);
  const windowOpen = shadeTransmission[shades];
  return (
    <Canvas ref={canvas} events={officeEvents} frameloop="never" camera={{ position: [...TOUR[props.viewCommand.view].position], fov: 42, near: 0.015, far: 60 }}
      dpr={props.entry === 'capture' ? 2 : [1, 2]}
      shadows={{ type: hardware.software ? BasicShadowMap : PCFShadowMap }}
      gl={{ alpha: true, stencil: hardware.software, antialias: hardware.tier !== 'low', powerPreference: 'high-performance' }}
      // A phone's web process is killed near 1.5 GB and the room held 858 MB of textures alone, fifteen of them 2048².
      // Three resizes any image above this limit on a canvas before upload, so capping it here caps every loader at once.
      onCreated={({ gl }) => {
        renderer.current = gl;
        gl.toneMappingExposure = .82;
        gl.domElement.style.imageRendering = 'auto';
        limitTextures(gl, hardware.software, mobile);
        if (ACADEMIC_OFFICE || mobile) servePhoneImages(mobile);
        useTexture.preload(props.familyPhotoSrc);
      }}
      // Offscreen keyboard triggers must not scroll the WebGL canvas out of its viewport.
      style={{ overflow: 'clip', touchAction: props.selected === 'ai' ? 'pan-y pinch-zoom' : 'none' }}>
      <DeviceProvider key={props.generation} phone={mobile}>
      <RenderTierContext.Provider value={tier}>
      <RoomReadyProvider ready={props.roomReady}>
      <GuidedViewProvider section={props.guidedSection ?? null}>
      <SceneFrameLoop active={!props.contextLost && visible && (!props.paused || !props.roomReady)} settled={props.roomReady && (props.entry === 'complete' || props.entry === 'reading')}
        riverVisible={ambient && shades !== 'closed'}
        minimumTier={hardware.minimum} software={hardware.software} onTierChange={hardware.forced || hardware.software ? undefined : setTier} />
      <Suspense fallback={null}>
        {RIVER_SHELL && <RiverView night={props.night ? 1 : .65 * (1 - MathUtils.smoothstep(sun.altitude, -4, 6))} sky={sun.windowSky} glassOpen={shades !== 'closed'} ambient={ambient && shades !== 'closed'} />}
        <OfficeDetails {...props} shades={shades} phone={mobile} daylight={skyFill} />
        <CameraRig {...props} reading={props.selected !== null} selected={props.focused ?? props.selected} />
        <OfficeRenderer software={hardware.software} lighting={props.lighting} environmentIntensity={0.12 + skyFill * (0.2 + windowOpen * 0.38)} />
      </Suspense>
      </GuidedViewProvider>
      </RoomReadyProvider>
      </RenderTierContext.Provider>
      </DeviceProvider>
    </Canvas>
  );
}
