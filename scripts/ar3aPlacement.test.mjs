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
  test('full-size upright walnut cabinets mirror the TV axis with equal toe-in toward the listening area', () => {
    expect([B.width, B.height, B.depth]).toEqual([.356, .635, .292]);
    expect(speakers.length).toBe(2);
    expect(B.stand + B.height - .095).toBeCloseTo(1.05, 4);
    expect(speakers.map(s => s.position.toArray())).toEqual([[-1.035, .0185, 3.04], [1.035, .0185, 3.04]]);
    expect(speakers[0].rotation.y).toBe(-speakers[1].rotation.y);
    for (const speaker of speakers) {
      const forward = speaker.getWorldDirection(new Vector3());
      expect(forward.z).toBeLessThan(-.85);
      const crossing = speaker.position.clone().addScaledVector(forward, -speaker.position.x / forward.x);
      expect(crossing.z).toBeCloseTo(ROOM.sofa.position[2], 6);
      expect(Math.hypot(speaker.position.x, speaker.position.z - crossing.z) / 2.07).toBeWithin(.8, 1.2);
    }
  });

  test('rotated cabinet and stand envelopes clear the floor, shelving, TV, lamps and seating', () => {
    const [mx, my, mz] = ROOM.music.position;
    const [sx, sy, sz] = ROOM.sofa.position;
    const [lx, ly, lz] = ROOM.lounge.position;
    const [ox, oy, oz] = ROOM.ottoman.position;
    const obstacles = [
      [[-.7615, .0185, 2.862], [.7615, .42, 3.260]], // console
      [[-.69, .42, 2.87], [.69, 1.18, 3.25]], // LPs, receiver and turntable
      [[mx - .576, my, mz - .17], [mx + .576, my + 1.112, mz + .17]],
      [[-2.42, .396, 2.86], [-1.35, 2.56, 3.32]],
      [[1.35, .396, 2.86], [2.42, 2.56, 3.32]],
      [[-WALL_TV.width / 2, ROOM.gallery.position[1] - WALL_TV.height / 2, 3.229],
        [WALL_TV.width / 2, ROOM.gallery.position[1] + WALL_TV.height / 2, 3.261]],
      [[-1.97, .0185, 2.47], [-1.6, .9, 2.78]], // Mantis base and counterweight
      [[-2.69, .0185, 3.12], [-2.57, 1.6, 3.24]], // Signe
      [[-2.61, .0185, -.97], [-2.23, .57, 2.07]], // USM
      [[lx - .61, ly, lz - .61], [lx + .61, ly + .86, lz + .61]],
      [[ox - .45, oy, oz - .45], [ox + .45, oy + .46, oz + .45]],
      [[sx - .8, sy, sz - .445], [sx + .8, sy + .795, sz + .445]], // sofa
    ];
    for (const speaker of speakers) {
      const bounds = new Box3().setFromObject(speaker);
      expect(bounds.min.y).toBeCloseTo(.0185, 6);
      expect(bounds.max.y).toBeCloseTo(.0185 + B.stand + B.height, 6);
      expect(bounds.min.x).toBeGreaterThan(ROOM.architecture.leftX);
      expect(bounds.max.x).toBeLessThan(-ROOM.architecture.leftX);
      expect(bounds.max.z).toBeLessThan(3.32);
      expect(bounds.min.z).toBeGreaterThan(2.82);
      expect(Math.min(Math.abs(bounds.min.x), Math.abs(bounds.max.x))).toBeGreaterThan(.80);
      expect(Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x))).toBeLessThan(1.27);
      for (const [min, max] of obstacles) {
        expect(bounds.intersectsBox(new Box3(new Vector3(...min), new Vector3(...max)))).toBe(false);
      }
    }
  });

  test('clock, console and audio components remain visible from desktop and mobile tours', () => {
    for (const { position } of [...TOUR, ...MOBILE_TOUR]) {
      expect(occludedSamples(position, [-.22, 2.58, 3.16], [.22, 2.82, 3.16])).toEqual([]);
      expect(occludedSamples(position, [-.69, .42, 2.87], [.69, 1.18, 2.87])).toEqual([]);
    }
  });

  test('front views keep the entire console and both bays clear', () => {
    for (const position of [[0, 1.6, -.8], [0, 1.55, -2.7]]) {
      expect(occludedSamples(position, [-.7615, .06, 2.862], [.7615, .42, 2.862])).toEqual([]);
      for (const x of [-1.875, 1.875]) {
        expect(occludedSamples(position, [x - .51, .82, 3.11], [x + .51, 2.56, 3.11])).toEqual([]);
      }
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
