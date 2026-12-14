import { ACADEMIC_OFFICE } from './roomEdition';

export const GUITAR_MODEL = '/studio/lounge/stratocaster.glb';
export const SOFA_MODEL = ACADEMIC_OFFICE
  ? '/studio/lounge/sofa.glb' : '/models/florence-knoll/relaxed-two-seater-ivory-packed.glb';
export const TABLE_MODEL = ACADEMIC_OFFICE ? '/studio/lounge/table.glb' : '/models/noguchi/table-packed.glb';
export const EAMES_MODELS = ACADEMIC_OFFICE
  ? ['/studio/lounge/lounge.glb', '/studio/lounge/ottoman.glb']
  : ['/models/eames/lounge.glb', '/models/eames/ottoman.glb'];

// Only the 3D sleeves and discs use thumbnails. The opened booklet keeps the original art.
export function sleeveTexture(cover: string) {
  return ACADEMIC_OFFICE ? cover.replace('/models/audio/', '/studio/lounge/').replace(/\.jpg$/, '.webp') : cover;
}
