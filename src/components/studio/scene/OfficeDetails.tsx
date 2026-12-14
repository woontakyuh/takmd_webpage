import { Movable } from './Movable';
import { Environment, Lightformer } from '@react-three/drei';
import { StaticMerge } from './StaticMerge';
import { PhoneMerge } from './PhoneMerge';
import { DeskFurniture } from './DeskFurniture';
import { Folio } from './Folio';
import { Displays } from './Displays';
import { useLayoutEffect } from 'react';
import { PALETTE, ROOM } from './config';
import type { StudioSceneProps } from '../types';
import { RoomContents } from './RoomContents';
import { invalidateOffice } from './FirstRoom';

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
  const { phone: mobile, daylight: skyFill, lighting: { sun, position } } = props;
  useLayoutEffect(invalidateOffice, []);
  return <>
    <StaticMerge />
    {mobile && <PhoneMerge />}
    {ROOM_ENVIRONMENT}
    <ambientLight intensity={0.06 + skyFill * 0.16} color={PALETTE.paperLight} />
    <hemisphereLight args={[sun.skyColor, PALETTE.walnut, 0.10 + skyFill * 0.48]} />
    <directionalLight position={[...position]} intensity={sun.sunIntensity}
      color={sun.sunColor} castShadow shadow-mapSize={[mobile ? 1024 : 2048, mobile ? 1024 : 2048]}
      shadow-camera-left={-5} shadow-camera-right={5} shadow-camera-top={6} shadow-camera-bottom={-5}
      shadow-normalBias={0.018} shadow-bias={-0.0001} shadow-radius={3} />
    <directionalLight position={[4, 4, -3]} intensity={0.04 + skyFill * 0.18} color={PALETTE.paperLight} />
    <spotLight name="Room ceiling fill" position={[0, ROOM.architecture.height - 0.13, 0]} intensity={sun.lamp * 0.85} distance={7} decay={2}
      angle={1.3} penumbra={1} color={props.roomPalette.color} />
    <DeskFurniture {...props} />
    <Movable id="desk" handle={false}><Folio {...props} /></Movable>
    <Displays {...props} display="monitor" />
    <RoomContents {...props} />
  </>;
}
