import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BufferGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { createRiverCuller } from './riverSectors';
import { riverHeading, riverOrigin } from './riverProjection';

test('the upload draws only visible river sectors and the next camera can reveal the rest', () => {
  const [x, z, y] = riverOrigin;
  const geometry = new BufferGeometry();
  const camera = new PerspectiveCamera(55, 1, .1, 50);
  const cull = createRiverCuller();
  const mesh = new Mesh(geometry);
  const group = new Group().add(mesh);
  geometry.userData.ranges = [-1000, 1000].map((d, i) => {
    const point = new Vector3(x + Math.cos(riverHeading) * d, y, z - Math.sin(riverHeading) * d);
    return { bounds: new Box3().setFromCenterAndSize(point, new Vector3(5, 5, 5)), first: i * 3, end: i * 3 + 3 };
  });
  for (const [x, z, start, count] of [[0,-1,0,3], [1,0,0,0], [0,1,3,3]]) {
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    cull(geometry, camera);
    assert.deepEqual(geometry.drawRange, { start, count });
    geometry.setDrawRange(0, Infinity);
    cull(group, camera);
    assert.deepEqual(geometry.drawRange, { start, count });
    assert.equal(mesh.visible, count > 0);
  }
});
