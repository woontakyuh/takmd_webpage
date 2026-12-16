import { ampPosition, guitarPosition, guitarYaw, libraryFinish, storageShelf } from './officePlan';
import type { Point } from './config';

export const SHELF_LEVELS = [1.302, 1.7, 2, 2.4] as const;
export const divisions = [-3.21, -2.40, -1.51, -.425, .63, 1.14, 2.12] as const;
// Measured widths after scaling, in left-to-right order on the library wall.
export const awardBay = (divisions[1] + divisions[2]) / 2;
function centeredRow(center: number, widths: readonly number[], gap: number) {
  let edge = center + (widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1)) / 2;
  return widths.map(width => {
    const x = edge - width / 2;
    edge -= width + gap;
    return x;
  });
}
export const plaqueX = centeredRow(awardBay, [.172, .094, .092], .065);
export const [goldX, ceremonyX] = centeredRow(awardBay, [.1365, .294 * .72], .065);
export const niche = {
  center: (divisions[3] + divisions[6]) / 2,
  width: divisions[6] - divisions[3] - .026,
  base: .82, top: 1.50, depth: 3.08, pitch: .76,
} as const;
export const artBay = (divisions[3] + niche.center) / 2;
export const certificateBay = (niche.center + divisions[6]) / 2;
export const [paintingX, canvasX] = centeredRow(artBay, [.42, .315], .08);
export const upperPrints = centeredRow(certificateBay, [.210, .154, .210, .210], .062);
export const lowerPrints = centeredRow(certificateBay, [.154, .154, .210, .140], .062);

export type Part = { position: Point; size: Point; color: string; axis?: 'x' | 'z'; tilt?: number };

const dx = ampPosition[0] - guitarPosition[0], dz = ampPosition[2] - guitarPosition[2];
const c = Math.cos(guitarYaw), s = Math.sin(guitarYaw);
export const AMP_LOCAL = [dx*c - dz*s, 0, dx*s + dz*c] as const;

export function shelfParts() {
  const panels: Part[] = [], rods: Part[] = [], joints: Part[] = [], strips: Part[] = [], backs: Part[] = [];
  function panel(position: Point, size: Point, color = libraryFinish) {
    panels.push({ position, size, color });
  }
  function shelf(x: number, width: number, y: number) {
    panel([x, y-.011, 3.08], [width, .022, .404]);
    if (y > niche.base) strips.push({ position: [x, y-.026, 2.933], size: [width-.046, .008, .014], color: libraryFinish });
  }
  function back(x: number, width: number, bottom: number, top: number) {
    backs.push({ position: [x, (bottom + top)/2, 3.281], size: [width, top-bottom, .014], color: '#c7beb1' });
  }
  // Retain the door joints above and below the opening. The two display
  // modules share one full-length model shelf and one recessed light.
  for (const [i, x] of divisions.entries()) {
    if (i === 4 || i === 5) {
      panel([x, .409, 3.083], [.026, .778, .41]);
      panel([x, 2.705, 3.083], [.026, .61, .41]);
    } else panel([x, 1.515, 3.083], [.026, 2.99, .41]);
  }
  for (const y of [niche.base, niche.top, 2, 2.4]) shelf(niche.center, niche.width, y);
  back(niche.center, niche.width, niche.base, niche.top);
  panel([niche.center, (niche.top + 2.378) / 2, 3.083], [.026, 2.378 - niche.top, .41]);
  for (const x of [artBay, certificateBay]) {
    const span = (niche.width - .026) / 2;
    back(x, span, niche.top, 2);
    back(x, span, 2, 2.4);
  }
  panel([artBay, 1.53, 3.069], [.84, .060, .022]);
  for (const [i, start] of divisions.slice(0, -1).entries()) {
    const end = divisions[i+1], width = end-start-.026, x = (start+end)/2;
    const planter = i === 0 || i === 2;
    if (i === 2) panel([x, .076, 3.092], [width, .108, .356]);
    if (i < 3) {
      const levels = i === 2 ? [.15, storageShelf, 2.4] : i === 0 ? [2, 2.4] : [niche.base, ...SHELF_LEVELS];
      let bottom = planter ? .02 : niche.base;
      for (const y of levels) {
        shelf(x, width, y);
        if (y > bottom) back(x, width, bottom, y);
        bottom = y;
      }
    }
    for (const [low, high] of [[.068,.798],[2.4,3.01]]) {
      if (planter && low < 1) continue;
      const h = high-low, y = (low+high)/2;
      panel([x, y, 3.099], [width,h,.369], '#756e64');
      const count = width > .72 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const w = width/count, u = x-width/2+(j+.5)*w;
        panel([u, y, 2.898], [w-.006,h-.006,.033]);
        const handle: Point = [u, low < 1 ? high-.066 : low+.066, 2.87];
        rods.push({ position: handle, size: [.005, .115, .005], axis: 'x', color: '#c4c8cb' });
        for (const sign of [-1,1]) joints.push({ position: [u+.052*sign,handle[1],2.876], size: [.007,.007,.01], color: '#c4c8cb' });
      }
    }
  }
  return { panels, rods, joints, strips, backs };
}
