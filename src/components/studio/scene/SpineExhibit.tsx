import { lazy } from 'react';
import type { StudioSceneProps } from '../types';
import { Interactive } from './Interactive';
import { requestOfficePath } from '../officeNavigation';
import { Block } from './Primitives';
import { ACADEMIC_OFFICE } from './roomEdition';
import { PALETTE, ROOM } from './config';
import { OrganicPreview } from './OrganicPreview';

const AnatomyModel = lazy(async () => ({ default: (await import('./TeachingDetails')).AnatomyModel }));

type SpineProps = Pick<StudioSceneProps, 'selected' | 'onSelect' | 'reducedMotion'>;

export function SpineExhibit({ selected, onSelect, reducedMotion }: SpineProps) {
  return (
    <Interactive id="spine" selected={selected} onSelect={onSelect} reducedMotion={reducedMotion} position={ROOM.spine.position} onActivate={() => ACADEMIC_OFFICE || selected === 'spine' ? requestOfficePath('/workshops/cadaver') : onSelect('spine')}>
      <Block size={[0.34, 0.035, 0.354]} position={[0, 0.0175, 0]} radius={0.006} color={PALETTE.ink} roughness={0.78} />
      <group position={[0, 0.035, 0]} rotation={[0, ROOM.spine.rotation, 0]}>
        <OrganicPreview item="spine" focused={selected === 'spine'}><AnatomyModel /></OrganicPreview>
      </group>
    </Interactive>
  );
}
