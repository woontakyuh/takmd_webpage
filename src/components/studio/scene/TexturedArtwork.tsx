import { bookBar } from './officeFinishes';
import { useOfficeTextures } from './officeTextures';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef } from 'react';
import { SRGBColorSpace } from 'three';
import type { Group } from 'three';
import { useArrangement } from '../arrangement';
import { RoomPhotoGallery } from '../RoomPhotoGallery';
import { Block } from './Primitives';
import { useCabinetAction } from './WhiskyCabinetDoor';
import { useSceneInspection } from './SceneInspection';
import { archivePose } from './roomArchiveLayout';
import { RoomArchiveCaption } from './RoomArchiveCaption';
import { artDisplay } from './officeFinishes';
import { artworkMount, canvasX } from './shelfLayout';
import { PALETTE } from './config';

const WIDTH = .42;
const HEIGHT = .56;
const DEPTH = .04;
const mount = artworkMount(canvasX, HEIGHT, DEPTH);
const PHOTOS = [{ src: '/models/personal-art/szq-gallery-couple-2020.webp', caption: 'With my wife and our paintings at SZQ Gallery, 10 December 2020.' }];

export const TEXTURED_ARTWORK_TEXTURES = [
  '/models/personal-art/szq-canvas-2020.webp',
  '/models/personal-art/szq-canvas-2020-relief.webp',
];

export function TexturedArtwork() {
  const group = useRef<Group>(null);
  const viewportWidth = useThree(state => state.size.width);
  const viewportHeight = useThree(state => state.size.height);
  const { editing } = useArrangement();
  const { inspection, setInspection } = useSceneInspection();
  const active = inspection?.id === 'szq-textured-artwork';
  const [art, relief] = useOfficeTextures(TEXTURED_ARTWORK_TEXTURES, active);
  art.colorSpace = SRGBColorSpace;
  const approach = useCallback(() => {
    if (!group.current) return;
    const pose = archivePose(group.current, { width: viewportWidth, height: viewportHeight }, WIDTH, HEIGHT, true);
    setInspection({ id: 'szq-textured-artwork', position: pose.position, target: pose.target });
  }, [viewportWidth, viewportHeight, setInspection]);
  const close = useCallback(() => setInspection(null), [setInspection]);
  const { handlers } = useCabinetAction({ disabled: editing || active, onActivate: approach });
  useEffect(() => { if (active) approach(); }, [active, approach]);
  return <group ref={group} name="SZQ Gallery textured canvas, 2020"
    position={mount.position} scale={bookBar ? .48 : artDisplay === 'shelf' ? .75 : 1} rotation={[mount.tilt, Math.PI, 0, 'YXZ']} {...handlers}>
    <Block size={[WIDTH, HEIGHT, DEPTH]} color={PALETTE.paperLight} radius={.001} roughness={.96} />
    <mesh name="Original SZQ canvas paint and signature" position={[0, 0, DEPTH / 2 + .0008]} castShadow receiveShadow>
      <planeGeometry args={[WIDTH, HEIGHT, 48, 64]} />
      <meshStandardMaterial map={art} bumpMap={relief} bumpScale={.00065}
        displacementMap={relief} displacementScale={.001} displacementBias={-.0005} roughness={.96} />
    </mesh>
    {!active && !editing && <Html center position={[0, 0, DEPTH / 2 + .004]} style={{ pointerEvents: 'none' }}>
      <button type="button" className="whisky-lecture-trigger" aria-label="View textured painting from SZQ Gallery"
        onClick={event => { event.stopPropagation(); if (event.detail === 0) approach(); }} />
    </Html>}
    {active && <RoomArchiveCaption object={group} width={WIDTH} height={HEIGHT} side
      label="10 December 2020" title="On canvas."
      description="Made alongside my wife at SZQ Gallery, Seoul. A heart traced in layers of textured paint."
      onClose={close}>
      <div className="szq-memory"><RoomPhotoGallery photos={PHOTOS} label="SZQ Gallery photograph" /></div>
    </RoomArchiveCaption>}
  </group>;
}
