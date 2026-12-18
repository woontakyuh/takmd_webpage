import { monitorReadingPose } from './scene/monitorReading';
import { ACADEMIC_OFFICE } from './scene/roomEdition';
import type { CameraPose } from './scene/config';

export type OfficeEntryPhase = 'seated' | 'peeking' | 'reading' | 'revealing' | 'complete' | 'capture';

export const DESKTOP_ENTRY: CameraPose = monitorReadingPose(.8);
export const MOBILE_ENTRY: CameraPose = monitorReadingPose(1.45);

export function officeEntryPhase(url: URL): OfficeEntryPhase {
  if (url.searchParams.get('office-capture') === 'seated') return 'capture';
  if (ACADEMIC_OFFICE) return 'complete';
  return url.pathname === '/' && !url.searchParams.has('exhibit') && !url.searchParams.has('office-capture') && !url.hash
    ? 'seated' : 'complete';
}

export function officeInitialView(url: URL): 0 | 1 {
  return ACADEMIC_OFFICE && url.pathname === '/' && !url.searchParams.has('exhibit')
    && !url.searchParams.has('office-capture') && !url.hash ? 1 : 0;
}
