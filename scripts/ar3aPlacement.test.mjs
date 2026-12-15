import { describe, expect, test } from 'bun:test';
import { Box3, BoxGeometry, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { AR3A as B, AR3A_PAIR } from '../src/components/studio/scene/AR3aLayout';
import { MOBILE_TOUR, ROOM, TOUR, WALL_TV } from '../src/components/studio/scene/config';

const speakers = AR3A_PAIR.map(pose => {
  const group = new Group();
  group.position.set(...pose.position); group.rotation.y = pose.rotation;
  const mesh = new Mesh(new BoxGeometry(B.width, B.stand + B.height, B.depth), new MeshBasicMaterial());
  mesh.position.y = (B.height + B.stand) / 2;
  group.add(mesh); group.updateMatrixWorld(true);
  return group;
});

function occludedSamples(camera, min, max, steps = 20) {
  const origin = new Vector3(...camera), ray = new Raycaster();
  const blocked = [];
  for (let row = 0; row <= steps; row++) for (let column = 0; column <= steps; column++) {
    const point = new Vector3(min[0] + (max[0] - min[0]) * column / steps,
      min[1] + (max[1] - min[1]) * row / steps, min[2]);
    const direction = point.clone().sub(origin);
    ray.set(origin, direction.normalize()); ray.far = origin.distanceTo(point);
    if (ray.intersectObjects(speakers, true).length) blocked.push(point.toArray());
  }
  return blocked;
}

describe('AR-3a stereo speakers', () => {
  test('full-size upright walnut cabinets mirror the TV axis and both grilles face the sofa', () => {
    expect([B.width, B.height, B.depth]).toEqual([.356, .635, .292]);
    expect(speakers.length).toBe(2);
    expect(speakers[0].position.x).toBe(-speakers[1].position.x);
    expect(speakers[0].position.z).toBe(speakers[1].position.z);
    for (const speaker of speakers) {
      const forward = speaker.getWorldDirection(new Vector3());
      const listener = new Vector3(2, speaker.position.y, 1.14).sub(speaker.position).normalize();
      expect(forward.dot(listener)).toBeCloseTo(1, 6);
    }
  });

  test('rotated cabinet and stand envelopes clear the floor, shelving, TV, lamps and seating', () => {
    const obstacles = [
      [[-1.35, .801, 2.961], [1.35, .82, 3.261]],
      [[-2.42, .396, 2.86], [-1.35, 2.56, 3.32]],
      [[1.35, .396, 2.86], [2.42, 2.56, 3.32]],
      [[-WALL_TV.width / 2, ROOM.gallery.position[1] - WALL_TV.height / 2, 3.229],
        [WALL_TV.width / 2, ROOM.gallery.position[1] + WALL_TV.height / 2, 3.261]],
      [[-1.97, .0185, 2.47], [-1.6, .9, 2.78]], // Mantis base and counterweight
      [[-2.69, .0185, 3.12], [-2.57, 1.6, 3.24]], // Signe
      [[-2.61, .0185, -.97], [-2.23, .57, 2.07]], // USM
      [[-1.56, .0185, 1.46], [-.24, .99, 2.78]], // Eames
      [[1.55, .0185, .34], [2.45, .82, 1.94]], // sofa
    ];
    for (const speaker of speakers) {
      const bounds = new Box3().setFromObject(speaker);
      expect(bounds.min.y).toBeCloseTo(.0185, 6);
      expect(bounds.max.y).toBeCloseTo(.0185 + B.stand + B.height, 6);
      expect(bounds.min.x).toBeGreaterThan(ROOM.architecture.leftX);
      expect(bounds.max.x).toBeLessThan(-ROOM.architecture.leftX);
      for (const [min, max] of obstacles) {
        expect(bounds.intersectsBox(new Box3(new Vector3(...min), new Vector3(...max)))).toBe(false);
      }
    }
  });

  test('clock and audio shelf remain visible from desktop and mobile tours', () => {
    for (const { position } of [...TOUR, ...MOBILE_TOUR]) {
      expect(occludedSamples(position, [-.22, 2.58, 3.16], [.22, 2.82, 3.16])).toEqual([]);
      expect(occludedSamples(position, [-.48, .82, 2.86], [.48, 1.12, 2.86])).toEqual([]);
    }
  });

  test('TV screen and nearby award faces stay unobstructed from overview', () => {
    const faces = [
      [[-WALL_TV.screenWidth / 2, ROOM.gallery.position[1] - WALL_TV.screenHeight / 2, 3.228],
        [WALL_TV.screenWidth / 2, ROOM.gallery.position[1] + WALL_TV.screenHeight / 2, 3.228]],
      [[-1.632, 1.32, 3.08], [-1.448, 1.535, 3.08]],
      [[1.442, 1.835, 3.105], [1.741, 2.047, 3.105]],
    ];
    for (const { position } of [TOUR[0], MOBILE_TOUR[0]]) for (const [min, max] of faces) {
      expect(occludedSamples(position, min, max)).toEqual([]);
    }
  });
});
