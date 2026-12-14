import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';
import { useSceneInspection } from './SceneInspection';

const Guitar = lazy(async () => ({ default: (await import('./FenderStratDetail')).FenderStrat }));

export function FenderStrat() {
  const { inspection } = useSceneInspection();
  return <OrganicPreview item="guitar" focused={inspection?.id === 'music-corner'}><Guitar /></OrganicPreview>;
}
