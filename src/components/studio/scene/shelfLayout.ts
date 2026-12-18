import { cellarWidth } from './cellarWidth';
import { lipHeight, shelfLighting } from './shelfLighting';
import { artDisplay, modularLibrary } from './officeFinishes';
import { floorHeight, wardrobePosts } from './officePlan';
import { ampPosition, guitarPosition, guitarYaw, libraryFinish, storageShelf } from './officePlan';
import type { Point } from './config';

export const awardLevel = 1.666;
export const printLevel = 1.908;
export const SHELF_LEVELS = [1.302, 1.7, 2, 2.4] as const;
export const divisions = [-3.21, -2.40, ...wardrobePosts, .45, .96, 1.94] as const;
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
const caseWidth = divisions[6] - divisions[3] - .026;
const sideThickness = .023;
const postRadius = .014;
const innerEdge = caseWidth / 2 - .026 - sideThickness / 2;
export const niche = {
  center: (divisions[3] + divisions[6]) / 2,
  width: caseWidth, sideThickness, postRadius, innerEdge,
  base: .82, top: 1.50, depth: 3.068,
  // Equal pitch puts the midpoint of each pair halfway between the post and side panel.
  pitch: (innerEdge + postRadius) / 2,
  glassWidth: caseWidth / 2 - .026,
} as const;
// Keep the end posts fixed. The shared upright and both banks of shelving
// move together when the drinks column changes width.
export const divider = divisions[6] - cellarWidth - .0575;
export const cellarX = (divider + divisions[6])/2;
export const galleryX = (divisions[3] + divider)/2;
export const galleryWidth = divider - divisions[3] - .0575;
export const pictureX = galleryX - galleryWidth/2 + .267;
export const documentWidth = galleryWidth - .54;
export const documentCenter = galleryX + .27;

export const [trainerX, pigX, legacySpine, legacyScope] = [1.5, .5, -.5, -1.5].map(i => niche.center + i * niche.pitch);
export const specimenX = modularLibrary ? documentCenter + documentWidth*.235 : legacySpine;
export const scopeX = modularLibrary ? documentCenter - documentWidth*.235 : legacyScope;
export const artBay = (divisions[3] + niche.center) / 2;
export const certificateBay = (niche.center + divisions[6]) / 2;
export const [paintingX, canvasX] = artDisplay === 'shelf'
  ? centeredRow(artBay, [.42, .315], .08) : centeredRow(artBay, [.42, .42], .15);
export function artworkMount(x: number, height: number, thickness: number) {
  if (modularLibrary) {
    const base = height > .5 ? niche.top : niche.base;
    const rise = (height * Math.cos(.09) + thickness * Math.sin(.09)) / 2;
    return {position:[pictureX,base+rise,3.087] as Point, tilt:-.09};
  }
  const wall = artDisplay === 'wall';
  const y = wall ? 1.84 : artDisplay === 'ledge' ? 1.545 + height / 2 : 1.7105;
  // The 80 mm library wall is centred at x = -2.76. Leave a 4 mm
  // mounting gap on its room face in the rotated library coordinate system.
  const z = wall ? 3.296 - thickness / 2 : 3.061;
  return { position: [x, y, z] as [number, number, number], tilt: wall ? 0 : -.09 };
}
const printCenter = modularLibrary ? documentCenter : certificateBay;
const gap = modularLibrary ? (documentWidth-.784)/4.3 : .062;
export const upperPrints = centeredRow(printCenter,[.210,.154,.210,.210],gap);
export const lowerPrints = centeredRow(printCenter,[.154,.154,.210,.140],modularLibrary ? gap+.027 : gap);

export type Part = { position: Point; size: Point; color: string; axis?: 'x' | 'z'; tilt?: number; roll?: number };

const dx = ampPosition[0] - guitarPosition[0], dz = ampPosition[2] - guitarPosition[2];
const c = Math.cos(guitarYaw), s = Math.sin(guitarYaw);
export const AMP_LOCAL = [dx*c - dz*s, 0, dx*s + dz*c] as const;

export function shelfParts() {
  const top = floorHeight + 2.2;
  const crown = top, prints = printLevel;
  const panels: Part[] = [], rods: Part[] = [], joints: Part[] = [], backs: Part[] = [];
  const { strips, washes, trim, channel, pool } = shelfLighting();
  function panel(position: Point, size: Point, color = libraryFinish) {
    panels.push({ position, size, color });
  }
  function shelf(x: number, width: number, y: number) {
    // Stop the crown 40 mm short of the rear wall for the concealed uplight.
    const depth = y === crown ? .382 : .404;
    panel([x, y-.011, 2.878+depth/2], [width, .022, depth]);
    if (y > niche.base) channel(x, width-.046, y-.022, 3.08-.404/2, libraryFinish, .008);
  }
  function back(x: number, width: number, bottom: number, top: number) {
    if (top > niche.base) pool(x, width-.008, bottom, top-.022, 3.274, .404);
    const end = top === crown ? top-.022 : top;
    backs.push({ position: [x, (bottom + end)/2, 3.281], size: [width, end-bottom, .014], color: '#c7beb1' });
  }
  // The white variant retains its continuous light and lower cabinet joints.
  for (const [i, x] of divisions.entries()) {
    if (!i) continue; // The window-end reveal is open to the ceiling for the olive.
    if (i === 4 || i === 5) {
      panel([x, .409, 3.083], [.026, .778, .41]);
    } else panel([x, (crown+.02)/2, 3.083], [.026, crown-.02, .41]);
  }
  for (const y of [niche.base, niche.top, top]) shelf(niche.center, niche.width, y);
  back(niche.center, niche.width, niche.base, niche.top);
  panel([niche.center, (niche.top + top-.022) / 2, 3.083], [.026, top-.022 - niche.top, .41]);
  for (const x of [artBay, certificateBay]) {
    const span = (niche.width - .026) / 2;
    // S0 has a shelf above its leaning paintings. Keep that bay full height.
    const level = x === artBay ? 1.968 : prints;
    shelf(x, span, level);
    back(x, span, niche.top, level);
    back(x, span, level, top);
  }
  panel([artBay, 1.53, 3.087], [.84, .060, .022]);
  for (const [i, start] of divisions.slice(0, -1).entries()) {
    if (!i) continue;
    const end = divisions[i+1], width = end-start-.026, x = (start+end)/2;
    const wardrobe = i === 2;
    if (i === 2) panel([x, .076, 3.092], [width, .108, .356]);
    if (i < 3) {
      const levels = i === 2 ? [.15, storageShelf, top] : [niche.base, SHELF_LEVELS[0], awardLevel, prints, top];
      let bottom = wardrobe ? .02 : niche.base;
      for (const y of levels) {
        shelf(x, width, y);
        if (y > bottom) back(x, width, bottom, y);
        bottom = y;
      }
    }
    if (!wardrobe) {
      const low = .068, high = .798;
      const h = high-low, y = (low+high)/2;
      panel([x, y, 3.099], [width,h,.369], '#756e64');
      const count = width > .72 ? 2 : 1;
      for (let j = 0; j < count; j++) {
        const w = width/count, u = x-width/2+(j+.5)*w;
        panel([u, y, 2.898], [w-.006,h-.006,.033]);
        const handle: Point = [u, high-.066, 2.87];
        rods.push({ position: handle, size: [.005, .115, .005], axis: 'x', color: '#c4c8cb' });
        for (const sign of [-1,1]) joints.push({ position: [u+.052*sign,handle[1],2.876], size: [.007,.007,.01], color: '#c4c8cb' });
      }
    }
  }

  // Reuse the recessed light and wall wash, facing up over the lid.
  const x = (divisions[6]+divisions[1])/2, width = divisions[6]-divisions[1];
  channel(x, width-.08, top-lipHeight, 3.26, libraryFinish, .006, true);
  washes.push({position:[x,top+.23,3.291],size:[width-.03,.46,1],color:'#c6b4a7',roll:Math.PI});
  backs.push({position:[x,top+.23,3.296],size:[width-.03,.46,.008],color:'#d8d3ca',tilt:Math.PI});
  return { panels, rods, joints, strips, backs, trim, washes };
}
