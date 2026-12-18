import { Vector3, type Object3D } from 'three';
import { focusFov, ROOM, type Point } from './config';
import { M4_MAC_MINI } from './MacMini';
import type { SceneInspection } from './SceneInspection';

export const HALO_DIAL = {
  diameter: .074,
  maxHeight: .0395,
  baseHeight: .0022,
  metalRadius: .037,
  rotatingRingRadius: .0355,
  glassRadius: .034,
  topTilt: Math.PI / 18,
} as const;

const [miniX, top, miniZ] = ROOM.macMini.position;
const [miniWidth, miniHeight, miniDepth] = M4_MAC_MINI.size;
const radius = HALO_DIAL.diameter / 2;

// Desk-local +X is the seated user's right, opposite the monitor clamp.
// Bring the ring 58 mm forward so the taller Mini does not mask the controls.
export const haloDialPosition: Point = [miniX + miniWidth / 2 + .025 + radius, top, miniZ + .058];

function corners(x: number, z: number, width: number, height: number, depth: number): Point[] {
  return [-1, 1].flatMap(i => [-1, 1].flatMap(j => [0, height].map((y): Point =>
    [x - haloDialPosition[0] + i * width / 2, y, z - haloDialPosition[2] + j * depth / 2])));
}

// Both silhouettes, including the front edges near the desk, in dial space.
export const haloPanelBounds = [
  ...corners(miniX, miniZ, miniWidth, miniHeight, miniDepth),
  ...corners(haloDialPosition[0], haloDialPosition[2], HALO_DIAL.diameter, HALO_DIAL.maxHeight, HALO_DIAL.diameter),
];

export const haloDialId = 'halo-dial';

export function haloDialFocus(dial: Object3D, width: number, height: number, panelHeight: number): SceneInspection {
  const below = width < 760 && width < height;
  const offsetX = below ? 0 : 144;
  const offsetY = below ? Math.min(panelHeight / 2 + 4, Math.max(0, height / 2 - 86)) : 0;
  const viewWidth = Math.max(120, width - 2 * offsetX - 48);
  const span = haloDialPosition[0] + radius - (miniX - miniWidth / 2);
  const tangent = Math.tan(focusFov(null, width < 760, width, height) * Math.PI / 360);
  const distance = Math.max(.56, .08 + (span + .032) * height / (2 * viewWidth * tangent));
  const angle = 44 * Math.PI / 180;
  const target = new Vector3(radius - span / 2, .028, (miniZ - haloDialPosition[2]) / 2);
  const eye = target.clone().add(new Vector3(0, distance * Math.sin(angle), distance * Math.cos(angle)));
  return { id: haloDialId, collection: true, offsetX, offsetY,
    position: dial.localToWorld(eye).toArray(), target: dial.localToWorld(target).toArray() };
}
