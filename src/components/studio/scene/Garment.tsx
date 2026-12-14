import { lazy } from 'react';
import { OrganicPreview } from './OrganicPreview';

const Coat = lazy(async () => ({ default: (await import('./GarmentDetail')).DoctorCoat }));
export const JiuJitsuGi = lazy(async () => ({ default: (await import('./GarmentDetail')).JiuJitsuGi }));

export function DoctorCoat() {
  return <OrganicPreview item="coat"><Coat /></OrganicPreview>;
}
