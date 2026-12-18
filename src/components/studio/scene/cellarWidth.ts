import { finishOption } from './officeFinishes';

// The half bay needs at least 588 mm inside for seven measured red wines.
// Snap to half the old post pitch instead of narrowing the glass bottles.
export const halfBay = finishOption('cellarW', { half: true, thirds: true }, 'thirds') === 'half';
export const cellarWidth = halfBay ? 0.636 : 0.81;
export const clearWidth = cellarWidth - 0.048;
