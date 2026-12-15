import { useLoader } from '@react-three/fiber';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner } from './FenderMusicCorner';
import { Movable } from './Movable';
import { LoungeSofa } from './LoungeSofa';
import { EamesLounge } from './EamesLounge';
import { NoguchiTable } from './NoguchiTable';
import { StereoPlayer } from './StereoPlayer';
import { AR3aPair } from './AR3a';
import { UsmLowboard } from './UsmLowboard';
import { ROOM } from './config';
import { GUITAR_OFFSET } from './shelfLayout';

export function preloadLounge() {
  useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
}

export function OfficeLounge({ reducedMotion, night }: { readonly night: boolean; readonly reducedMotion: boolean }) {
  return <group name="Office lounge">
    <Movable id="sofa"><LoungeSofa /></Movable>
    <Movable id="table"><NoguchiTable position={[...ROOM.table.position]} /></Movable>
    <Movable id="lounge"><EamesLounge night={night} /></Movable>
    <Movable id="music"><group position={[...ROOM.music.position]} rotation={[0, ROOM.music.rotation, 0]}>
      <group position={[-GUITAR_OFFSET, 0, 0]}>
        <FenderMusicCorner reducedMotion={reducedMotion} />
      </group>
    </group></Movable>
    <UsmLowboard />
    <StereoPlayer reducedMotion={reducedMotion} />
    <AR3aPair />
  </group>;
}
