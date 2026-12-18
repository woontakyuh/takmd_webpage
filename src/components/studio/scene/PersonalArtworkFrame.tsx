import { modularLibrary } from './officeFinishes';
import { printDepth } from './printDepth';
import { useOfficeTextures } from './officeTextures';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { SRGBColorSpace } from 'three';
import type { Group } from 'three';
import { useArrangement } from '../arrangement';
import { Block } from './Primitives';
import { useCabinetAction } from './WhiskyCabinetDoor';
import { useSceneInspection } from './SceneInspection';
import { archivePose } from './roomArchiveLayout';
import { RoomArchiveCaption } from './RoomArchiveCaption';
import { artworkMount, paintingX } from './shelfLayout';
import { INTERIOR } from './config';

const WIDTH = .42;
const PRINT = .345;
const RIM = .018;
const mount = artworkMount(paintingX, WIDTH, .022);

export function PersonalArtworkFrame() {
  const group = useRef<Group>(null);
  const viewportWidth = useThree(state => state.size.width);
  const viewportHeight = useThree(state => state.size.height);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const active = inspection?.id === 'personal-artwork';
  const art = useOfficeTextures(['/models/personal-art/painting-2018.webp'], active)[0];
  art.colorSpace = SRGBColorSpace;
  const approach = useCallback(() => {
    if (!group.current) return;
    const pose = archivePose(group.current, { width: viewportWidth, height: viewportHeight }, WIDTH, WIDTH, true);
    setInspection({ id: 'personal-artwork', position: pose.position, target: pose.target });
  }, [viewportWidth, viewportHeight, setInspection]);
  const close = useCallback(() => setInspection(null), [setInspection]);
  const { handlers } = useCabinetAction({ disabled: editing || active, onActivate: approach });
  useEffect(() => { if (active) approach(); }, [active, approach]);
  return <group ref={group} name="Personal painting on library shelf"
    position={mount.position} scale={modularLibrary ? .53 : 1} rotation={[mount.tilt, Math.PI, 0, 'YXZ']} {...handlers}>
    <Block size={[WIDTH, WIDTH, .022]} color={INTERIOR.oak} radius={.002} roughness={.8} />
    <mesh position={[0, 0, .012]}>
      <planeGeometry args={[WIDTH - RIM * 2, WIDTH - RIM * 2]} />
      <meshStandardMaterial color="#F8F6F0" roughness={.96} />
    </mesh>
    <mesh name="Original painting, uncropped" position={[0, 0, .013]} rotation={[0, 0, -Math.PI / 2]}>
      <planeGeometry args={[PRINT, PRINT]} />
      <meshStandardMaterial {...printDepth} map={art} roughness={.96} />
    </mesh>
    {!active && !editing && <Html center position={[0, 0, .018]} style={{ pointerEvents: 'none' }}>
      <button type="button" className="whisky-lecture-trigger" aria-label="View original painting"
        onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
    </Html>}
    {active && <RoomArchiveCaption object={group} width={WIDTH} height={WIDTH} side
      label="27 January 2018" title="On paper." description="Artwork by Woon Tak Yuh · SZQ Gallery, Seoul." onClose={close} />}
  </group>;
}
