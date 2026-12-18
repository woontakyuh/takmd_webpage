import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Box3, BufferGeometry, Group, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { createRiverCuller } from './riverSectors';
import { MOBILE_TOUR, TOUR, overviewFov } from './config';
import { sebit } from './banpo-diorama.json';
import { bridgePoint } from './BanpoDioramaGeometry';
import { riverHeading, riverOrigin, riverProjection } from './riverProjection';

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

test('only submit sectors inside the visible glass, including when the aperture moves', () => {
  const [east, north, height] = riverOrigin;
  const camera = new PerspectiveCamera(90, 1, .1, 50);
  const crop = new Matrix4().makeScale(2, 1, 1);
  const cull = createRiverCuller(crop);
  const geometry = new BufferGeometry();
  const sin = Math.sin(riverHeading), cos = Math.cos(riverHeading);
  geometry.userData.ranges = [-500, 500].map((x, i) => {
    const center = new Vector3(east + sin * x - cos * 1000, height, north + cos * x + sin * 1000);
    return { bounds: new Box3().setFromCenterAndSize(center, new Vector3(5, 5, 5)), first: i * 3, end: i * 3 + 3 };
  });
  for (const [offset, start] of [[1, 0], [-1, 3]]) {
    crop.setPosition(offset, 0, 0);
    cull(geometry, camera);
    assert.deepEqual(geometry.drawRange, { start, count: 3 });
  }
});

test('both Front views and the phone Overview retain the river landmarks at true scale', () => {
  const [east, north, elevation] = riverOrigin;
  const sin = Math.sin(riverHeading), cos = Math.cos(riverHeading);
  const sites = sebit.map(ring => ring.reduce(([x, z], [a, b]) =>
    [x + a / ring.length, z + b / ring.length], [0, 0]));
  sites.push(bridgePoint(650));
  const cull = createRiverCuller();
  for (const [pose, fov, aspect] of [
    [TOUR[1], 60, 1280 / 800], [MOBILE_TOUR[1], 68, 393 / 852],
    [MOBILE_TOUR[0], overviewFov(true, 393, 852), 393 / 852],
  ] as const) {
    const camera = new PerspectiveCamera(fov, aspect, .015, 60);
    camera.position.set(...pose.position);
    camera.lookAt(pose.target[0], pose.position[1], pose.target[2]);
    const distance = Math.hypot(pose.position[0]-pose.target[0],pose.position[2]-pose.target[2]);
    const offset = (pose.position[1]-pose.target[1])/(2*distance*Math.tan(fov*Math.PI/360));
    camera.setViewOffset(aspect,1,0,offset,aspect,1);
    camera.updateMatrixWorld();
    // The portrait Front crops the easternmost pavilion, as in production.
    const visible = pose === MOBILE_TOUR[1] ? sites.slice(1) : sites;
    for (const [x, z] of visible) {
      const a = x - east, b = z - north;
      const ndc = new Vector3(sin*a + cos*b, 20 - elevation, cos*a - sin*b)
        .project(camera);
      assert.ok(Math.abs(ndc.x) < .95 && Math.abs(ndc.y) < .95);
      const geometry = new BufferGeometry();
      const bounds = new Box3().setFromCenterAndSize(new Vector3(x, 20, z), new Vector3(1, 1, 1));
      geometry.userData.ranges = [{ bounds, first: 0, end: 3 }];
      cull(geometry, camera);
      assert.equal(geometry.drawRange.count, 3);
    }
  }
});

test('wide monitors keep the horizontal framing of the 16:10 interior view', () => {
  const halfSpan = (w: number, h: number) => Math.tan(overviewFov(false,w,h) * Math.PI / 360) * w / h;
  assert.ok(Math.abs(halfSpan(1280,800) - halfSpan(1920,1080)) < 1e-6);
  assert.equal(overviewFov(true,393,852), 70);
  assert.match(riverProjection, /\) - cameraPosition;/);
});
