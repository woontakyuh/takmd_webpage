import { Canvas } from '@react-three/fiber';
import { lazy, useEffect, useRef, useState } from 'react';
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
import { FirstRoom, RoomStage } from './scene/FirstRoom';

const OfficeDetails = lazy(async () => {
  // Several models preload when the detail module is evaluated.
  const { useGLTF } = await import('@react-three/drei/core/Gltf.js');
  useGLTF.setDecoderPath('/vendor/draco/');
  const module = await import('./scene/OfficeDetails');
  return { default: module.OfficeDetails };
});

export function StudioScene(props: StudioSceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(true);
  const [coarsePointer, setCoarsePointer] = useState(false);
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
  const { sun } = props.lighting;
  const skyFill = MathUtils.smoothstep(sun.altitude, -6, 32);
  const windowOpen = (props.blindLift[0] + props.blindLift[1]) / 2;
  return (
    <Canvas ref={canvas} frameloop="never" camera={{ position: [...TOUR[props.viewCommand.view].position], fov: 42, near: 0.015, far: 60 }}
      dpr={props.entry === 'capture' ? 2 : [1, mobile ? 1 : props.selected === 'books' ? 2 : 1.25]} shadows={{ type: PCFShadowMap }}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      // A phone's web process is killed near 1.5 GB and the room held 858 MB of textures alone, fifteen of them 2048².
      // Three resizes any image above this limit on a canvas before upload, so capping it here caps every loader at once.
      onCreated={({ gl }) => { gl.capabilities.maxTextureSize = Math.min(gl.capabilities.maxTextureSize, mobile ? 1024 : 2048); if (ACADEMIC_OFFICE || mobile) servePhoneImages(mobile); }}
      style={{ touchAction: props.selected === 'ai' ? 'pan-y pinch-zoom' : 'none' }}>
      <DeviceProvider phone={mobile}>
      <RoomReadyProvider ready={props.roomReady}>
      <GuidedViewProvider section={props.guidedSection ?? null}>
      <SceneFrameLoop active={visible && (!props.paused || !props.roomReady)} settled={props.roomReady && (props.entry === 'complete' || props.entry === 'reading')} />
      {RIVER_SHELL && <RiverView night={props.night} sky={sun.windowSky} overview={props.viewCommand.view === 0 && !props.selected} reducedMotion={props.reducedMotion} />}
      <RoomStage active={props.ready} fallback={<FirstRoom {...props} />}>
        <OfficeDetails {...props} phone={mobile} daylight={skyFill} />
      </RoomStage>
      <CameraRig {...props} reading={props.selected !== null} selected={props.focused ?? props.selected} />
      <OfficeRenderer lighting={props.lighting} environmentIntensity={0.12 + skyFill * (0.2 + windowOpen * 0.38)} />
      </GuidedViewProvider>
      </RoomReadyProvider>
      </DeviceProvider>
    </Canvas>
  );
}
