import { bookBar } from './officeFinishes';
import type { CameraPose, Point } from './config';

// Keep the cabinets behind the front of the console so they cannot mask
// the receiver from the door. A wider baseline moves the listening point back.
export const speakerZ = bookBar ? 3.06 : 3.04;
// Preserve the sofa centre and the equilateral listening triangle.
export const speakerHalfSpan = 1.485 + (speakerZ - 3.04) / Math.sqrt(3);
export const sofaCenter = speakerZ - Math.sqrt(3) * speakerHalfSpan;
export const coffeeGap = .425;
export const deskAdvance = .55;
const main = { width: 1.60, depth: .889, height: .723, seat: .405 };
export const plan = {
  main,
  barCenter: [2.13, .0185, 3.045] as Point,
  size: [.4, 1.70, .39] as Point,
  guest: {
    center: [1.42, .0185, 1.42], width: .85, depth: .89, height: .84, yaw: -Math.PI / 2,
  },
} as const;

export function barView(phone: boolean) {
  const [x, , z] = plan.barCenter;
  return {
    position: [x - .19, 1.31, z - (phone ? 1.75 : 2.45)] as [number, number, number],
    target: [x, .87, z] as [number, number, number],
  };
}
export const seatFront = main.depth / 2;
export const tableCenter = sofaCenter + seatFront + coffeeGap + .45;
export const lampX = 1.79;
export const lampZ = -2.71 + deskAdvance;
export const library = { position: [.58, 0, 0], rotation: [0, -Math.PI / 2, 0] } as const;

export function onLibrary([x, y, z]: Point): Point {
  return [library.position[0] - z, y, x];
}

export function libraryView(position: Point, target: Point): CameraPose {
  return { position: onLibrary(position), target: onLibrary(target), zoom: 1 };
}

export const floorHeight = .0185;
export const railHeight = floorHeight + 1.70;
export const storageShelf = 2.00;
export const garmentCenter = railHeight - .375;
export const garmentFront = 2.45;
// The garments hang side-on. The rail and both cabinets share these posts.
export const wardrobePosts = [-1.51, -.605] as const;
export const giX = wardrobePosts[0] + .247;
export const coatX = wardrobePosts[1] - .222;
export const switchLabels = { room: 'Room lights', shades: 'Sheer shades' } as const;
// The gi shoulders span 550 mm. Leave 23 mm between the sleeve and the back panel.
export const railDepth = 2.976;

export const libraryFinish = '#ede7dc';
export const wallFinish = '#d8d3ca';
export const entry = { hinge: 3.24, width: .90, height: 2.28, casing: .042 } as const;
export const switchZ = entry.hinge - entry.width - entry.casing - .112;
export const guitarYaw = -Math.PI / 2;
export const guitarPosition = [2.41, .0185, bookBar ? 2.61 : 2.26] as const;
export const ampPosition = [2.425, .0185, bookBar ? 1.83 : 1.365] as const;
