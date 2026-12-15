import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';

const Coat = lazy(async () => ({ default: (await import('./GarmentDetail')).DoctorCoat }));
const Gi = lazy(async () => ({ default: (await import('./GarmentDetail')).JiuJitsuGi }));

export function JiuJitsuGi({ focused = false }) {
  return <OrganicPreview item="gi" focused={focused}><Gi /></OrganicPreview>;
}

export function DoctorCoat({ focused = false }) {
  return <OrganicPreview item="coat" focused={focused}><Coat /></OrganicPreview>;
}
