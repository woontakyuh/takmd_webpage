import { expect, test } from 'bun:test';
import { Box3, Vector3 } from 'three';
import { sofaGeometry } from './LoungeSofa';
import { loungeGeometry } from './EamesLounge';
import { officeChairGeometry } from './OfficeChair';
import { tableGeometry } from './NoguchiTable';

const models = [
  ['Soft Pad chair', officeChairGeometry, [.641, 1.08, .662]],
  ['Florence Knoll sofa', sofaGeometry, [1.6, .794, .889]],
  ['Eames lounge', () => loungeGeometry(false), [.85, .84, .89]],
  ['Eames ottoman', () => loungeGeometry(true), [.66, .44, .54]],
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

test('the glass surface and its cut edge have distinct material slots', () => {
  const { glass, legs } = tableGeometry();
  expect(glass.groups.map(group => group.materialIndex)).toEqual([0, 1]);
  glass.computeBoundingBox();
  legs.computeBoundingBox();
  expect(legs.boundingBox.max.y).toBeCloseTo(glass.boundingBox.min.y, 2);
  glass.dispose();
  legs.dispose();
});

test('seat and back buttons retain recessed shading under diffuse light', () => {
  for (const model of [sofaGeometry(), loungeGeometry(false), loungeGeometry(true)]) {
    const colors = (model.leather ?? model.pads).attributes.color.array;
    expect(colors.some(value => value < .7)).toBe(true);
    expect(colors.every(value => value > 0 && value <= 1)).toBe(true);
    for (const part of Object.values(model)) part.dispose();
  }
});
