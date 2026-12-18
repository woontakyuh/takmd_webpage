import { ConversationSet } from './ConversationSet';
import { useLoader } from '@react-three/fiber';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { FenderMusicCorner } from './FenderMusicCorner';
import { Movable } from './Movable';
import { NoguchiTable } from './NoguchiTable';
import { StereoPlayer } from './StereoPlayer';
import { ROOM } from './config';

export function preloadLounge() {
  useLoader.preload(SVGLoader, '/models/fender/fender-logo.svg');
}

export function OfficeLounge({ reducedMotion }: { readonly reducedMotion: boolean }) {
  return <group name="Office lounge">
    <ConversationSet />
    <Movable id="table"><NoguchiTable position={[...ROOM.table.position]} /></Movable>
    <Movable id="music"><group position={[...ROOM.music.position]} rotation={[0, ROOM.music.rotation, 0]}>
      <FenderMusicCorner reducedMotion={reducedMotion} />
    </group></Movable>

    <StereoPlayer reducedMotion={reducedMotion} />
  </group>;
}
