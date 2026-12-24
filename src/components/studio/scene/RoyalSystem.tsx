import { WineCellar } from './WineCellar';
import { librarySample } from './officeFinishes';
import { library } from './officePlan';
import type { Texture } from 'three';
import type { StudioSceneProps } from '../types';
import { ACADEMIC_OFFICE } from './roomEdition';
import { DisplayShelving } from './DisplayShelving';
import { SHELF_LEVELS } from './shelfLayout';
import { HallymPlaque } from './HallymPlaque';
import { SnuhAward } from './SnuhAward';
import { KomissAward } from './KomissAward';
import { AwardCeremonyPhoto, CertificateFrames } from './CertificateFrames';
import { CollectionInspectionExit, CollectionInspectionItem } from './CollectionInspection';
import { AWARD_ITEMS } from './CollectionInspectionData';
import { AdditionalHonors } from './AdditionalHonors';
import { AcademicHonors } from './AcademicHonors';
import { CgbioCertificate } from './CgbioCertificate';
import { StereoConsole } from './StereoConsole';

type RoyalSystemProps = {
  readonly lamp: number;
  readonly wood: Texture;
  readonly onAwardPhoto: () => void;
} & Pick<StudioSceneProps, 'selected' | 'reducedMotion'>;

export function RoyalSystem({ lamp, wood, onAwardPhoto, selected, reducedMotion }: RoyalSystemProps) {
  return <group name="Library display and stereo">
    <group {...library}>
      <DisplayShelving wood={wood} lamp={lamp} />
      {librarySample !== 'S0' && <WineCellar lamp={lamp} reducedMotion={reducedMotion} />}
      {ACADEMIC_OFFICE && <AcademicHonors wood={wood} onAwardPhoto={onAwardPhoto} selected={selected} reducedMotion={reducedMotion} />}
      {!ACADEMIC_OFFICE && <group name="personal-awards-collection">
        <AdditionalHonors wood={wood} />
        <CgbioCertificate />
        <CertificateFrames />
        <AwardCeremonyPhoto onOpen={onAwardPhoto} selected={selected} reducedMotion={reducedMotion} />
        <CollectionInspectionItem item={AWARD_ITEMS[0]}>
          <group name="Hallym appreciation display" position={[-1.54, SHELF_LEVELS[2], 3.095]} rotation={[0, Math.PI, 0]}>
            <HallymPlaque />
          </group>
        </CollectionInspectionItem>
        <CollectionInspectionItem item={AWARD_ITEMS[1]}>
          <group name="SNUH merit display" position={[-1.875, SHELF_LEVELS[2], 3.115]} rotation={[0, Math.PI, 0]}>
            <SnuhAward />
          </group>
        </CollectionInspectionItem>
        <CollectionInspectionItem item={AWARD_ITEMS[2]}>
          <group name="KOMISS membership display" position={[-2.21, SHELF_LEVELS[2], 3.115]} rotation={[0, Math.PI, 0]}>
            <KomissAward />
          </group>
        </CollectionInspectionItem>
        <CollectionInspectionExit collection="awards" />
      </group>}
    </group>
    <StereoConsole wood={wood} />
  </group>;
}
