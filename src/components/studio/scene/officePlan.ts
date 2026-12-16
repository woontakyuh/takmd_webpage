import type { CameraPose, Point } from './config';

export const speakerHalfSpan = 1.43;
// The listening triangle translates as one unit. The glass table stays put.
export const tableCenter = 1.743;
export const seatFront = .098 + .683 / 2;
export const coffeeGap = .425;
export const sofaCenter = tableCenter - .45 - coffeeGap - seatFront;
export const speakerZ = sofaCenter + Math.sqrt(3) * speakerHalfSpan;
export const lampX = 1.79;
export const lampZ = -2.71;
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
export const giX = -1.194;
// The gi shoulders span 550 mm. Leave 23 mm between the sleeve and the back panel.
export const railDepth = 2.976;

export const libraryFinish = '#ede7dc';
export const wallFinish = '#d8d3ca';
export const entry = { hinge: 3.24, width: .90, height: 2.28, casing: .042 } as const;
export const switchZ = entry.hinge - entry.width - entry.casing - .112;
export const guitarYaw = -Math.PI + .84;
export const guitarPosition = [2.315, .0185, 2.30] as const;
export const ampPosition = [2.32, .0185, 2.90] as const;
