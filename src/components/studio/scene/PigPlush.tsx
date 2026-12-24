import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';

const Detail = lazy(async () => ({ default: (await import('./TeachingDetails')).PigPlush }));

export function PigPlush() {
  return <OrganicPreview item="pig"><Detail /></OrganicPreview>;
}
