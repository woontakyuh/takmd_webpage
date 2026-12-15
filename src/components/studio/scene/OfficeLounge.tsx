import { useTexture } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner, FENDER_MUSIC_CORNER_BOUNDS } from './FenderMusicCorner';
import { Movable } from './Movable';
import { LoungeSofa } from './LoungeSofa';
import { EamesLounge } from './EamesLounge';
import { NoguchiTable } from './NoguchiTable';
import { Beosound9000 } from './Beosound9000';
import { Beolab8000Pair } from './Beolab8000';
import { UsmLowboard } from './UsmLowboard';
import { ROOM } from './config';
import { BEOSOUND_ALBUMS } from './BeosoundAlbums';
import { sleeveTexture } from './loungeAssets';

const TABLE_POSITION = [0.78, 0.0185, 1.08] as const;

export function preloadLounge() {
  useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
  for (const album of Object.values(BEOSOUND_ALBUMS)) useTexture.preload(sleeveTexture(album.cover));
}

export function OfficeLounge({ reducedMotion }: { readonly reducedMotion: boolean }) {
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
    <group name="Beosound 9000 shelf display" position={[0, .82, 3.111]} rotation={[0, Math.PI, 0]}>
      <Beosound9000 reducedMotion={reducedMotion} />
    </group>
    <Beolab8000Pair />
  </group>;
}
