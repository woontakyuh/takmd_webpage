import { Movable } from './Movable';
import { HaloDeskPool } from './ScreenBarHalo2';
import { useRenderTier } from './Device';
import { MotionDesk } from './MotionDesk';
import { DeskAccessories } from './DeskAccessories';
import { ROOM } from './config';
import type { StudioSceneProps } from '../types';
import IndoorPlants from './IndoorPlants';

export function DeskFurniture(props: StudioSceneProps) {
  const low = useRenderTier() === 'low';
  return <>
    <IndoorPlants />
    <Movable id="desk"><group position={[...ROOM.desk.position]} rotation={[0, ROOM.desk.rotation, 0]}>
      <MotionDesk />
      {low && <HaloDeskPool {...props.halo} />}
      <DeskAccessories {...props} />
    </group></Movable>
  </>;
}
