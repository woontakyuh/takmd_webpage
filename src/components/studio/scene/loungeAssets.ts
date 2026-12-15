import { ACADEMIC_OFFICE } from './roomEdition';

export const GUITAR_MODEL = '/studio/lounge/stratocaster-room.glb';

// Only the 3D sleeves and discs use thumbnails. The opened booklet keeps the original art.
export function sleeveTexture(cover: string) {
  return ACADEMIC_OFFICE ? cover.replace('/models/audio/', '/studio/lounge/').replace(/\.jpg$/, '.webp') : cover;
}
