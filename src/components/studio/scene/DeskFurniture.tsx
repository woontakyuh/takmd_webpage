import { Movable } from './Movable';
import { MotionDesk } from './MotionDesk';
import { DeskAccessories } from './DeskAccessories';
import { ROOM } from './config';
import type { StudioSceneProps } from '../types';
import IndoorPlants from './IndoorPlants';
import BankersLamp from './BankersLamp';

export function DeskFurniture(props: StudioSceneProps) {
  return <>
    <IndoorPlants />
    <Movable id="desk"><group position={[...ROOM.desk.position]} rotation={[0, ROOM.desk.rotation, 0]}>
      <MotionDesk night={props.night} />
      <DeskAccessories {...props} />
      <BankersLamp night={props.night} />
    </group></Movable>
  </>;
}
