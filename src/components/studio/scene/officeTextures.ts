import { useEffect, useState } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { LoadingManager, TextureLoader } from 'three';
import type { Texture } from 'three';
import { useSceneInspection } from './SceneInspection';
import { inspectionBelongsToCollection } from './CollectionInspectionState';
import type { CollectionId } from './CollectionInspectionState';
import { officeDetailUrl } from './phoneImages';
import { ACADEMIC_OFFICE } from './roomEdition';
import { whenMotionIdle } from './motionIdle';

const detailLoader = new TextureLoader(new LoadingManager().setURLModifier(officeDetailUrl));
const details = new Map<string, Promise<Texture>>();

function loadDetail(url: string) {
  let pending = details.get(url);
  if (!pending) {
    pending = detailLoader.loadAsync(url);
    details.set(url, pending);
    pending.catch(() => details.delete(url));
  }
  return pending;
}

export function useOfficeTextures(urls: string[], focused: boolean) {
  const previews = useLoader(TextureLoader, urls);
  const invalidate = useThree(state => state.invalidate);
  const [upgrade, setUpgrade] = useState<{ previews: Texture[]; maps: Texture[] } | null>(null);
  const key = urls.join('\n');
  useEffect(() => {
    if (!ACADEMIC_OFFICE || !focused) return;
    let active = true;
    const cancel = key.split('\n').map((url, index) => whenMotionIdle(() => {
      // Loading may finish in the middle of a new drag. Recheck idle before each upload.
      void loadDetail(url).then(texture => {
        if (!active) return;
        cancel.push(whenMotionIdle(() => {
          setUpgrade(previous => {
            const maps = (previous?.previews === previews ? previous.maps : previews).slice();
            maps[index] = texture;
            return { previews, maps };
          });
          invalidate();
        }));
      }, () => { /* Keep the thumbnail if this upgrade failed. */ });
    }));
    return () => { active = false; cancel.forEach(stop => stop()); };
  }, [focused, key, previews, invalidate]);
  useEffect(() => {
    if (!focused && upgrade) return whenMotionIdle(() => setUpgrade(null));
  }, [focused, upgrade]);
  return upgrade?.previews === previews ? upgrade.maps : previews;
}

export function useCollectionTextures(urls: string[], ...collections: CollectionId[]) {
  const { inspection } = useSceneInspection();
  return useOfficeTextures(urls, collections.some(id => inspectionBelongsToCollection(inspection?.id ?? null, id)));
}
