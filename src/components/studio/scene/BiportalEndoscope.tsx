import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';

const Detail = lazy(async () => ({ default: (await import('./TeachingDetails')).BiportalEndoscope }));

export function BiportalEndoscope() {
  return <OrganicPreview item="scope"><Detail /></OrganicPreview>;
}
