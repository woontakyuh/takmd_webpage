import { ScreenSpill, spillStrength } from './ScreenGlow';
import { shadeTransmission } from './verticalLayout';
import { Movable } from './Movable';
import { useLayoutEffect, useRef } from 'react';
import type { DirectionalLight } from 'three';
import { fitRoomShadow, SHADOW_SIZE } from './roomShadows';
import { Environment, Lightformer } from '@react-three/drei';
import { StaticMerge } from './StaticMerge';
import { PhoneMerge } from './PhoneMerge';
import { DeskFurniture } from './DeskFurniture';
import { Folio } from './Folio';
import { Displays } from './Displays';
import { PALETTE, ROOM } from './config';
import type { StudioSceneProps } from '../types';
import { RoomContents } from './RoomContents';
import { useRenderTier } from './Device';

const ROOM_ENVIRONMENT = (
  <Environment resolution={128} frames={1} environmentIntensity={0.12}>
    <color attach="background" args={[PALETTE.plaster]} />
    <Lightformer form="rect" color="#fff8ed" intensity={2} scale={[6, 3, 1]}
      position={[-4, 2.5, 0]} rotation={[0, Math.PI / 2, 0]} />
    <Lightformer form="rect" color="#ffffff" intensity={1.5} scale={[4, 4, 1]}
      position={[0, 5, 0]} rotation={[Math.PI / 2, 0, 0]} />
    <Lightformer form="rect" color="#ffffff" intensity={1} scale={[3, 3, 1]}
      position={[3, 2, -4]} rotation={[0, -Math.PI / 4, 0]} />
  </Environment>
);

export function OfficeDetails(props: StudioSceneProps & { readonly phone: boolean; readonly daylight: number }) {
  const { phone: mobile, daylight: skyFill, lighting: { sun, position, roomZones: { downlights } } } = props;
  const tier = useRenderTier();
  const low = tier === 'low';
  const sunlight = useRef<DirectionalLight>(null);
  useLayoutEffect(() => {
    if (sunlight.current) fitRoomShadow(sunlight.current);
  }, [position]);
  const daylight = skyFill * (.4 + .6 * shadeTransmission[props.shades]);
  const spill = spillStrength(daylight, props.lighting.roomZones);
  return <ScreenSpill.Provider value={spill}>
    <StaticMerge />
    {(mobile || low) && <PhoneMerge />}
    {!low && ROOM_ENVIRONMENT}
    <ambientLight intensity={low ? .48 + skyFill * .86 + downlights * .84 : 0.07 + skyFill * 0.22 + downlights * .29}
      color={low && downlights > .1 ? props.roomPalette.color : PALETTE.paperLight} />
    <hemisphereLight color={low ? PALETTE.paperLight : sun.skyColor} groundColor={PALETTE.walnut}
      intensity={low ? .4 + skyFill * .79 + downlights * .76 : 0.16 + skyFill * 0.55 + downlights * .32} />
    <directionalLight ref={sunlight} name="Window sunlight" position={[...position]} intensity={sun.sunIntensity}
      color={sun.sunColor} castShadow shadow-mapSize={[SHADOW_SIZE, SHADOW_SIZE]} />
    <directionalLight position={[4, 4, -3]} intensity={low ? .44 + downlights * .92 : 0.04 + skyFill * 0.18} color={low ? props.roomPalette.color : PALETTE.paperLight} />
    <spotLight visible={!low} name="Room ceiling fill" position={[0, ROOM.architecture.height - 0.13, 0]} intensity={downlights * 5.8} distance={7} decay={2}
      angle={1.3} penumbra={1} color={props.roomPalette.color} />
    <DeskFurniture {...props} />
    <Movable id="desk" handle={false}><Folio {...props} /></Movable>
    <Displays {...props} />
    <RoomContents {...props} />
  </ScreenSpill.Provider>;
}
