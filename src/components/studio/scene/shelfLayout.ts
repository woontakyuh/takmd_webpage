import { ampPosition, guitarPosition, guitarYaw, libraryFinish } from './officePlan';
import type { Point } from './config';

export const SHELF_LEVELS = [1.302, 1.7, 2, 2.4] as const;
export const divisions = [-3.21, -2.40, -1.31, -.63, .63, 1.14, 2.12] as const;
export type Part = { position: Point; size: Point; color: string; axis?: 'x' | 'z' };

const dx = ampPosition[0] - guitarPosition[0], dz = ampPosition[2] - guitarPosition[2];
const c = Math.cos(guitarYaw), s = Math.sin(guitarYaw);
export const AMP_LOCAL = [dx*c - dz*s, 0, dx*s + dz*c] as const;
const [ax, , az] = AMP_LOCAL;
export const ampCabinet: Part[] = [
  { position: [ax - .37, .31, az], size: [.018, .62, .32], color: libraryFinish },
  { position: [ax + .37, .31, az], size: [.018, .62, .32], color: libraryFinish },
  { position: [ax, .63, az], size: [.758, .02, .32], color: libraryFinish },
  { position: [ax, .552, az], size: [.718, .13, .31], color: libraryFinish },
  { position: [ax, .596, az + .16], size: [.14, .01, .01], color: '#746f66' },
];

export function shelfParts() {
  const panels: Part[] = [], rods: Part[] = [], joints: Part[] = [], strips: Part[] = [], backs: Part[] = [];
  function panel(position: Point, size: Point, color = libraryFinish) {
    panels.push({ position, size, color });
  }
  for (const x of divisions) panel([x, 1.515, 3.083], [.026, 2.99, .41]);
  for (const [i, start] of divisions.slice(0, -1).entries()) {
    const end = divisions[i+1], width = end-start-.026, x = (start+end)/2;
    const planter = i === 0 || i === 2;
    backs.push({ position: [x, planter ? 1.21 : 1.61, 3.281], size: [width, planter ? 2.38 : 1.58, .014], color: '#c7beb1' });
    const levels = planter ? [2, 2.4] : i === 3 ? [.82, 1.50, 2, 2.4] : [.82, ...SHELF_LEVELS];
    for (const y of levels) {
      panel([x, y-.011, 3.08], [width, .022, .404]);
      if (y > .82) strips.push({ position: [x, y-.026, 2.933], size: [width-.046, .008, .014], color: libraryFinish });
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
