import { useLoader } from '@react-three/fiber';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner } from './FenderMusicCorner';
import { Movable } from './Movable';
import { LoungeSofa } from './LoungeSofa';
import { EamesLounge } from './EamesLounge';
import { NoguchiTable } from './NoguchiTable';
import { StereoPlayer } from './StereoPlayer';
import { OfficeSeat } from './OfficeSeat';
import { ROOM } from './config';

export function preloadLounge() {
  useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
}

export function OfficeLounge({ reducedMotion, night }: { readonly night: boolean; readonly reducedMotion: boolean }) {
  return <group name="Office lounge">
    <Movable id="sofa"><OfficeSeat seat="sofa"><LoungeSofa /></OfficeSeat></Movable>
    <Movable id="table"><NoguchiTable position={[...ROOM.table.position]} /></Movable>
    <Movable id="lounge"><OfficeSeat seat="eames"><EamesLounge night={night} /></OfficeSeat></Movable>
    <Movable id="music"><group position={[...ROOM.music.position]} rotation={[0, ROOM.music.rotation, 0]}>
      <FenderMusicCorner reducedMotion={reducedMotion} />
    </group></Movable>

    <StereoPlayer reducedMotion={reducedMotion} />
  </group>;
}
