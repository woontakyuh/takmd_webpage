import { expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { miniatureGeometry, nearMiniature } from './officeMiniatures';

const dimensions = {
  spine: [.355, .54, .33],
  pig: [.36, .198, .33],
  scope: [.162, .05, .353],
  coat: [.282, .90, .524],
  mouse: [.088, .051, .128],
  guitar: [.377, 1.103, .211],
};

for (const [item, dimensionsM] of Object.entries(dimensions)) {
  test(`${item} has a colored silhouette fitted to its detail model`, () => {
    const geometry = miniatureGeometry(item, .54);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new Vector3()).toArray();
    const position = geometry.attributes.position;
    const index = geometry.index?.array;
    expect(size.every((v, i) => Math.abs(v - dimensionsM[i]) < .007)).toBe(true);
    expect(geometry.attributes.color.count).toBe(position.count);
    expect(geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
    if (index) expect(index.every(v => v < position.count)).toBe(true);
    if (item !== 'coat') expect(geometry.boundingBox.min.y).toBeGreaterThanOrEqual(-1e-7);
    geometry.dispose();
  });

  test(`${item} detail only activates in the camera's near field of view`, () => {
    const camera = new PerspectiveCamera(42, 1.6, .015, 60);
    camera.position.set(1, 2, 3);
    camera.lookAt(0, 2, 3);
    camera.updateMatrixWorld();
    expect(nearMiniature(camera, new Vector3(.4, 2, 3), item)).toBe(true);
    expect(nearMiniature(camera, new Vector3(-1.5, 2, 3), item)).toBe(false);
    expect(nearMiniature(camera, new Vector3(1.2, 2, 3), item)).toBe(false);
    expect(nearMiniature(camera, new Vector3(.9, 2.45, 3), item)).toBe(false);
  });
}
