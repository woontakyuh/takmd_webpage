import { useDeferredValue } from 'react';
import { useLoader } from '@react-three/fiber';
import { LoadingManager, TextureLoader } from 'three';
import { useSceneInspection } from './SceneInspection';
import { inspectionBelongsToCollection } from './CollectionInspectionState';
import type { CollectionId } from './CollectionInspectionState';
import { officeDetailUrl } from './phoneImages';
import { ACADEMIC_OFFICE } from './roomEdition';

// Use a separate loader key so the preview stays mounted until the detail maps are ready.
const detailLoader = new TextureLoader(new LoadingManager().setURLModifier(officeDetailUrl));

export function useOfficeTextures(urls: string[], focused: boolean) {
  const detail = useDeferredValue(ACADEMIC_OFFICE && focused, false);
  return useLoader(detail ? detailLoader : TextureLoader, urls);
}

export function useCollectionTextures(urls: string[], ...collections: CollectionId[]) {
  const { inspection } = useSceneInspection();
  return useOfficeTextures(urls, collections.some(id => inspectionBelongsToCollection(inspection?.id ?? null, id)));
}
