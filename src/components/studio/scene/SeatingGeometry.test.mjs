import { expect, test } from 'bun:test';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { conversationGeometry } from './conversationGeometry';
import { officeChairGeometry } from './OfficeChair';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { createNoguchiGlassMaterials, tableGeometry, tableOpacity } from './NoguchiTable';
import { MOBILE_TOUR, ROOM, TOUR } from './config';

const models = [
  ['Soft Pad chair', officeChairGeometry, [.641, 1.08, .662]],
  ['Noguchi table', tableGeometry, [1.26, .37, .9]],
];

for (const [name, build, expected] of models) {
  test(name + ' retains the original footprint, height and floor contact', () => {
    const bounds = new Box3();
    const parts = Object.values(build());
    let triangles = 0;
    for (const part of parts) {
      expect(part.attributes.normal.array.every(Number.isFinite)).toBe(true);
      part.computeBoundingBox();
      bounds.union(part.boundingBox);
      triangles += part.attributes.position.count / 3;
      part.dispose();
    }
    const size = bounds.getSize(new Vector3()).toArray();
    console.log(name, size, 'floor', bounds.min.y, 'triangles', triangles);
    expect(Math.abs(bounds.min.y)).toBeLessThan(.002);
    expect(triangles).toBeLessThan(18000);
    size.forEach((extent, i) => expect(Math.abs(extent - expected[i])).toBeLessThan(.025));
  });
}

test('the hidden Noguchi glass compiles with its first visible render key', () => {
  const { face, edge } = createNoguchiGlassMaterials();
  expect(face.customProgramCacheKey()).toContain('noguchi-glass-facing-v1');
  for (const material of [face, edge]) {
    const key = material.customProgramCacheKey();
    const version = material.version;
    prepareAreaLightMaterial(material);
    expect(material.customProgramCacheKey()).toBe(key);
    expect(material.version).toBe(version);
    material.dispose();
  }
});

test('the glass surface and its cut edge have distinct material slots', () => {
  const { glass, legs } = tableGeometry();
  expect(glass.groups.map(group => group.materialIndex)).toEqual([0, 1]);
  glass.computeBoundingBox();
  legs.computeBoundingBox();
  expect(legs.boundingBox.max.y).toBeCloseTo(glass.boundingBox.min.y, 2);
  glass.dispose();
  legs.dispose();
});

test('the two Knoll frames share one tufted cushion and rest on the floor', () => {
  const model = conversationGeometry();
  const colors = model.pads.attributes.color.array;
  expect(colors.some(value => value < .7)).toBe(true);
  expect(colors.every(value => value > 0 && value <= 1)).toBe(true);
  for (const [parts, expected] of [[model.main, [1.6, .723, .889]], [model.chair, [.819, .794, .819]]]) {
    const bounds = new Box3();
    for (const part of Object.values(parts)) {
      expect(part.attributes.normal.array.every(Number.isFinite)).toBe(true);
      part.computeBoundingBox();
      bounds.union(part.boundingBox);
      part.dispose();
    }
    expect(Math.abs(bounds.min.y)).toBeLessThan(.001);
    bounds.getSize(new Vector3()).toArray().forEach((n, i) => expect(Math.abs(n - expected[i])).toBeLessThan(.002));
  }
  model.pads.dispose();
});

test('Front clears the tabletop and a deliberate look at the table restores it', () => {
  const top = new Vector3(...ROOM.table.position);
  top.y += .37;
  for (const [pose, fov, aspect] of [[TOUR[1], 60, 1.6], [MOBILE_TOUR[1], 72, 393 / 852]]) {
    const camera = new PerspectiveCamera(fov, aspect, .015, 60);
    camera.position.set(...pose.position);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
    expect(tableOpacity(camera, top.clone())).toBe(0);
    camera.lookAt(top);
    camera.updateMatrixWorld();
    expect(tableOpacity(camera, top.clone())).toBe(1);
  }
});
