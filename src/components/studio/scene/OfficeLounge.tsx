import { useLoader } from '@react-three/fiber';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner, FENDER_MUSIC_CORNER_BOUNDS } from './FenderMusicCorner';
import { Movable } from './Movable';
import { LoungeSofa } from './LoungeSofa';
import { EamesLounge } from './EamesLounge';
import { NoguchiTable } from './NoguchiTable';
import { StereoPlayer } from './StereoPlayer';
import { AR3aPair } from './AR3a';
import { UsmLowboard } from './UsmLowboard';
import { ROOM } from './config';

const TABLE_POSITION = [0.78, 0.0185, 1.08] as const;

export function preloadLounge() {
  useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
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
    <StereoPlayer reducedMotion={reducedMotion} />
    <AR3aPair />
  </group>;
}
