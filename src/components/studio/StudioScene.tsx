import { useTexture } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import { MathUtils, PCFShadowMap } from 'three';
import { OfficeRenderer } from './scene/OfficeRenderer';
import { SceneFrameLoop } from './scene/SceneFrameLoop';
import { GuidedViewProvider } from './scene/GuidedView';
import { RoomReadyProvider } from './scene/DeferredAssets';
import { DeviceProvider } from './scene/Device';
import { servePhoneImages } from './scene/phoneImages';
import type { StudioSceneProps } from './types';
import { CameraRig } from './scene/CameraRig';
import { TOUR } from './scene/config';
import { ACADEMIC_OFFICE, RIVER_SHELL } from './scene/roomEdition';
import { RiverView } from './scene/RiverView';
import { preloadTvProgram } from './scene/TvPresentationTexture';
import { preloadRoomAssets } from './scene/preloadRoomAssets';
import { OfficeDetails } from './scene/OfficeDetails';

// Model modules must not start downloads until device-specific URLs and Draco are configured.
export function prepareOffice(mobile: boolean, night: boolean) {
  if (ACADEMIC_OFFICE || mobile) servePhoneImages(mobile);
  preloadRoomAssets(mobile, night);
}

export function StudioScene(props: StudioSceneProps & { readonly onContextLost: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
  useEffect(() => {
    const element = canvas.current;
    element?.addEventListener('webglcontextlost', props.onContextLost);
    return () => element?.removeEventListener('webglcontextlost', props.onContextLost);
  }, [props.onContextLost]);
  const { sun } = props.lighting;
  const skyFill = MathUtils.smoothstep(sun.altitude, -6, 32);
  const windowOpen = (props.blindLift[0] + props.blindLift[1]) / 2;
  return (
    <Canvas ref={canvas} frameloop="never" camera={{ position: [...TOUR[props.viewCommand.view].position], fov: 42, near: 0.015, far: 60 }}
      dpr={props.entry === 'capture' ? 2 : [1, mobile ? 1 : props.selected === 'books' ? 2 : 1.25]} shadows={{ type: PCFShadowMap }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      // A phone's web process is killed near 1.5 GB and the room held 858 MB of textures alone, fifteen of them 2048².
      // Three resizes any image above this limit on a canvas before upload, so capping it here caps every loader at once.
      onCreated={({ gl }) => {
        gl.capabilities.maxTextureSize = Math.min(gl.capabilities.maxTextureSize, mobile ? 1024 : 2048);
        if (ACADEMIC_OFFICE || mobile) servePhoneImages(mobile);
        useTexture.preload(props.familyPhotoSrc);
        preloadTvProgram(props);
      }}
      style={{ touchAction: props.selected === 'ai' ? 'pan-y pinch-zoom' : 'none' }}>
      <DeviceProvider phone={mobile}>
      <RoomReadyProvider ready={props.roomReady}>
      <GuidedViewProvider section={props.guidedSection ?? null}>
      <SceneFrameLoop active={visible && (!props.paused || !props.roomReady)} settled={props.roomReady && (props.entry === 'complete' || props.entry === 'reading')} />
      <Suspense fallback={null}>
        {RIVER_SHELL && <RiverView night={props.night} sky={sun.windowSky} overview={props.viewCommand.view === 0 && !props.selected} reducedMotion={props.reducedMotion} />}
        <OfficeDetails {...props} phone={mobile} daylight={skyFill} />
        <CameraRig {...props} reading={props.selected !== null} selected={props.focused ?? props.selected} />
        <OfficeRenderer lighting={props.lighting} environmentIntensity={0.12 + skyFill * (0.2 + windowOpen * 0.38)} />
      </Suspense>
      </GuidedViewProvider>
      </RoomReadyProvider>
      </DeviceProvider>
    </Canvas>
  );
}
