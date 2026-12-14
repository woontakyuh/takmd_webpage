import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner, FENDER_MUSIC_CORNER_BOUNDS } from './FenderMusicCorner';
import { Movable } from './Movable';
import { LoungeSofa } from './LoungeSofa';
import { EamesLounge } from './EamesLounge';
import { NoguchiTable } from './NoguchiTable';
import { Beosound9000 } from './Beosound9000';
import { Beolab8000Pair } from './Beolab8000';
import { UsmLowboard } from './UsmLowboard';
import { ACADEMIC_OFFICE, RIVER_SHELL } from './roomEdition';
import { ROOM } from './config';
import { BEOSOUND_ALBUMS } from './BeosoundAlbums';
import { EAMES_MODELS, GUITAR_MODEL, SOFA_MODEL, TABLE_MODEL, sleeveTexture } from './loungeAssets';

const TABLE_POSITION = [0.78, 0.0185, 1.08] as const;
const { position: [x, y, z], height } = ROOM.credenza;

// This chunk is imported only after the indoor scene's first complete draw.
useGLTF.preload(SOFA_MODEL);
useGLTF.preload(TABLE_MODEL);
useGLTF.preload(EAMES_MODELS);
if (ACADEMIC_OFFICE) useGLTF.preload(GUITAR_MODEL);
useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
for (const album of Object.values(BEOSOUND_ALBUMS)) useTexture.preload(sleeveTexture(album.cover));

export function OfficeLounge({ reducedMotion }: { readonly reducedMotion: boolean }) {
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => { invalidate(); }, [invalidate]);
  const reported = useRef(false);
  // OfficeRenderer draws at priority 1. This hook is mounted only with the complete lounge.
  useFrame(({ scene, gl }) => {
    if (reported.current || gl.getContext().isContextLost()) return;
    if (RIVER_SHELL && !scene.getObjectByName('Banpo diorama') && !scene.getObjectByName('Banpo Han River outlook')) return;
    reported.current = true;
    window.dispatchEvent(new Event('office:surroundings'));
  }, 2);
  return <group name="Office lounge">
    <Movable id="sofa"><LoungeSofa /></Movable>
    <Movable id="table"><NoguchiTable position={[...TABLE_POSITION]} rotation={[0, Math.PI / 2, 0]} /></Movable>
    <Movable id="lounge"><EamesLounge /></Movable>
    <Movable id="music"><group position={[...ROOM.music.position]} rotation={[0, ROOM.music.rotation, 0]}>
      <group position={[-(FENDER_MUSIC_CORNER_BOUNDS.min[0] + FENDER_MUSIC_CORNER_BOUNDS.max[0]) / 2, 0, 0]}>
        <FenderMusicCorner reducedMotion={reducedMotion} />
      </group>
    </group></Movable>
    <UsmLowboard />
    {/* The teaching models occupy the shelf under the TV in the academic office. */}
    <group name="Beosound 9000 shelf display" position={ACADEMIC_OFFICE ? [x, y + height, z] : [0, .82, 3.111]}
      rotation={[0, ACADEMIC_OFFICE ? Math.PI / 2 : Math.PI, 0]}>
      <Beosound9000 reducedMotion={reducedMotion} />
    </group>
    <Beolab8000Pair />
  </group>;
}
