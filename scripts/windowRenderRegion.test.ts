import assert from 'node:assert/strict';
import { Box3, Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';
import { createGlassProjector, createWindowRegionProjector, cropExteriorCamera, looksTowardRear } from '../src/components/studio/scene/WindowRenderRegion';

const bounds = new Box3(new Vector3(-1, -.6, -.02), new Vector3(1, .6, .02));
const regionFor = createWindowRegionProjector(bounds);
for (const [width, height, offsetX, offsetY] of [[1440, 900, 0, 0], [1280, 900, 219, 0], [390, 844, 0, 202.56]]) {
  const camera = new PerspectiveCamera(42, width / height, .015, 60);
  camera.position.set(1, 1, 6); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  if (offsetX || offsetY) camera.setViewOffset(width, height, offsetX, offsetY, width, height);
  const region = regionFor(camera, width, height);
  assert(region.width * region.height < width * height * .65, 'A distant window must render only its visible pixel area');
  const cropped = camera.clone(); cropped.far = 12000; cropped.updateProjectionMatrix();
  cropExteriorCamera(cropped, region, width, height);
  for (const x of [bounds.min.x, 0, bounds.max.x]) for (const y of [bounds.min.y, 0, bounds.max.y]) {
    const original = new Vector3(x, y, 0).project(camera);
    const local = new Vector3(x, y, 0).project(cropped);
    assert(Math.abs((original.x + 1) * width / 2 - (region.x + (local.x + 1) * region.width / 2)) < 1e-8);
    assert(Math.abs((1 - original.y) * height / 2 - (region.y + (1 - local.y) * region.height / 2)) < 1e-8);
  }
}
const crossing = new PerspectiveCamera(42, 1.6, .015, 60);
crossing.position.set(0, 0, .02); crossing.lookAt(0, 0, 0); crossing.updateMatrixWorld();
assert.deepEqual(regionFor(crossing, 1280, 800), {x:0,y:0,width:1280,height:800}, 'Near-plane crossing keeps full coverage');
const approach = new PerspectiveCamera(47, 1.6, .015, 60);
approach.position.set(.74, 2.02, -3.16);
approach.lookAt(-.59, 1.15, -1.48);
assert.equal(looksTowardRear(approach), false);
approach.lookAt(-2.76, 1.59, -3.16);
assert.equal(looksTowardRear(approach), true);
approach.lookAt(-.69, 1.59, -3.36);
assert.equal(looksTowardRear(approach), true);
console.log('Window pixel crop preserves perspective, exhibit offsets and near-window coverage.');

const side = new Box3(new Vector3(2.76, .035, -3.36), new Vector3(2.76, 3.08, 3.36));
const visibleSide = createGlassProjector(side);
const screen = new Vector4();
const matrix = new Matrix4();
for (const x of [-1.5, .45, 1.84, 2.1]) {
  approach.position.set(x, 2.2, -2.35);
  approach.lookAt(1.4, 1.6, .7);
  approach.updateMatrixWorld();
  matrix.multiplyMatrices(approach.projectionMatrix, approach.matrixWorldInverse);
  const visible = visibleSide(matrix, 1280, 800, screen);
  for (let z = -3.36; z <= 3.36; z += .1) for (let y = .04; y <= 3.08; y += .1) {
    const p = new Vector3(2.76, y, z).project(approach);
    if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) >= 1) continue;
    assert(visible);
    assert((p.x + 1)*640 >= screen.x && (p.x + 1)*640 <= screen.x + screen.z);
    assert((p.y + 1)*400 >= screen.y && (p.y + 1)*400 <= screen.y + screen.w);
  }
}
