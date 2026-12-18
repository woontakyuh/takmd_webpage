import { bookBar } from './officeFinishes';
import { LoungeBar } from './LoungeBar';
import { Movable } from './Movable';
import { OfficeChair } from './OfficeChair';
import { OfficeStorage } from './OfficeStorage';
import type { StudioSceneProps } from '../types';
import { ROOM } from './config';
import { usePrintedTexture } from './Textures';

export function Furniture({ lamp, barPower, night, reducedMotion, selected, onAwardPhoto }: { readonly lamp: number; barPower: number } & Pick<StudioSceneProps, 'night' | 'selected' | 'onAwardPhoto' | 'reducedMotion'>) {
  const wood = usePrintedTexture('wood');
  const { chair } = ROOM;
  return (
    <group>
      <Movable id="chair"><group position={[...chair.position]} rotation={[0, chair.rotation, 0]}>
        <OfficeChair night={night} reducedMotion={reducedMotion} />
      </group></Movable>
      {!bookBar && <LoungeBar power={barPower} reducedMotion={reducedMotion} />}
      <OfficeStorage wood={wood} lamp={lamp} selected={selected} reducedMotion={reducedMotion} onAwardPhoto={onAwardPhoto} />
    </group>
  );
}
