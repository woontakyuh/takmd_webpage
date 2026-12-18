import type { Texture } from 'three';
import type { StudioSceneProps } from '../types';
import { Movable } from './Movable';
import { WhiskyCabinet } from './WhiskyCabinet';
import { WHISKY_CABINET } from './WhiskyCabinetLayout';
import { RoyalSystem } from './RoyalSystem';
import { ACADEMIC_OFFICE, TV_WALL_SHIFT } from './roomEdition';

type OfficeStorageProps = { readonly wood: Texture; readonly lamp: number; readonly onAwardPhoto: () => void } & Pick<StudioSceneProps, 'selected' | 'reducedMotion'>;

export function OfficeStorage({ wood, selected, reducedMotion, onAwardPhoto, lamp }: OfficeStorageProps) {
  return <group name="office-storage">
    <group position={[0, 0, TV_WALL_SHIFT]}><RoyalSystem wood={wood} lamp={lamp} onAwardPhoto={onAwardPhoto} selected={selected} reducedMotion={reducedMotion} /></group>
    {!ACADEMIC_OFFICE && <Movable id="whisky"><group position={[...WHISKY_CABINET.center]} rotation={[0, WHISKY_CABINET.rotation, 0]}>
      <WhiskyCabinet wood={wood} reducedMotion={reducedMotion} lamp={lamp} />
    </group></Movable>}
  </group>;
}
