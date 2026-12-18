import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';
import type { Point } from './config';

const Detail = lazy(async () => ({ default: (await import('./TeachingDetails')).MxMasterMouse }));

export function MxMasterMouse({ position }: { readonly position: Point }) {
  return <group name="Logitech MX Master 4" position={[...position]} rotation={[0, 0.08, 0]}>
    <OrganicPreview item="mouse"><Detail /></OrganicPreview>
  </group>;
}
