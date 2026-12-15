import { useGLTF } from '@react-three/drei';
import { lazy } from 'react';
import { GUITAR_MODEL } from './loungeAssets';
import { ACADEMIC_OFFICE } from './roomEdition';

const loadGuitar = () => import('./FenderStratDetail');

export function preloadGuitar() {
  if (ACADEMIC_OFFICE) useGLTF.preload(GUITAR_MODEL, false);
  void loadGuitar().catch(() => { /* React's lazy boundary reports a failed import. */ });
}

export const FenderStrat = lazy(async () => ({ default: (await loadGuitar()).FenderStrat }));
