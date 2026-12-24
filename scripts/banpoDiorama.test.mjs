import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tiles, trees as sites } from '../src/components/studio/scene/banpo-diorama.json';
import { crossings } from '../src/components/studio/scene/HanCrossings';
import { expect, test } from 'bun:test';
import { createRiverCuller } from '../src/components/studio/scene/riverSectors';
import { riverHeading, riverOrigin } from '../src/components/studio/scene/riverProjection';
import { DoubleSide, Group, PerspectiveCamera, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { riverTile, riverPark, riverFacades, riverStructures, createBridgeLights, createDiorama, createWalkTrees, setDioramaMotion } from '../src/components/studio/scene/BanpoDioramaGeometry';

test.each([false, true])('motion reuses uploaded buffers and keeps river landmarks (low=%s)', low => {
  const batches = createDiorama(true, low);
  const indices = Object.values(batches).map(g => g.index);
  setDioramaMotion(batches, true);
  for (const geometry of [batches.Riverbanks, batches['Seoul skyline']]) {
    expect(geometry.drawRange.count).toBeGreaterThan(0);
    expect(geometry.drawRange.count).toBeLessThan(geometry.index.count);
    expect(geometry.drawRange.count % 3).toBe(0);
  }
  for (const key of ['Han water', 'Banpo and Jamsu', 'Sebitseom']) {
    expect(batches[key].drawRange.count).toBe(Infinity);
  }
  setDioramaMotion(batches, false);
  Object.values(batches).forEach((geometry, i) => {
    expect(geometry.drawRange.count).toBe(Infinity);
    expect(geometry.index).toBe(indices[i]);
    expect(geometry.index.version).toBe(0);
    geometry.dispose();
  });
});

for (const phone of [false, true]) {
  test(`Banpo ${phone ? 'phone' : 'desktop'} has two distinct crossings over water, three pavilions and the mapped skyline`, () => {
    const scene = createDiorama(phone);
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const objects = Object.values(scene).map(geometry => new Mesh(geometry, material));
    const elevations = (e, n) => new Raycaster(new Vector3(e, 500, n), new Vector3(0, -1, 0))
      .intersectObjects(objects).map(hit => Math.round(hit.point.y));

    expect(elevations(331, 702)).toContain(21);
    expect(elevations(331, 702)).toContain(9);
    expect(elevations(331, 702)).toContain(0);
    expect(elevations(200, 420)).toEqual([0]);
    expect(elevations(1045, 585)).toEqual([0]);
    const path = north => {
      const hit = new Raycaster(new Vector3(1045, 100, north), new Vector3(0, -1, 0))
        .intersectObjects(objects)[0];
      expect(hit.point.y).toBeCloseTo(6.6);
      const paint = hit.object.geometry.attributes.paint;
      return [paint.getX(hit.face.a), paint.getY(hit.face.a), paint.getZ(hit.face.a)];
    };
    expect(path(568)).not.toEqual(path(561));
    const trees = createWalkTrees(material, phone);
    trees.computeBoundingBox();
    expect(sites.length).toBeGreaterThan(0);
    expect(trees.count).toBe(sites.length);
    sites.forEach(([x, y, z], i) => {
      expect(Array.from(trees.instanceMatrix.array.slice(i*16 + 12, i*16 + 15))).toEqual([x, z, y]);
    });
    expect(trees.boundingBox.min.y).toBeCloseTo(7);
    expect(trees.boundingBox.max.y).toBeLessThan(16);
    expect(elevations(480, 130)[0]).toBeGreaterThan(0);
    expect(elevations(10, 1150)[0]).toBeGreaterThan(0);
    expect([elevations(364, 263)[0], elevations(274, 175)[0], elevations(266, 275)[0]]).toEqual([27, 34, 20]);
    // OSM 610247143 at Ichon and the spire above Namsan.
    expect(elevations(-1084, 822)).toContain(153);
    expect(elevations(-343, 4550)[0]).toBe(473);
    const lights = createBridgeLights(material);
    expect(lights.count).toBe(100);
    lights.computeBoundingBox();
    expect(lights.boundingBox.min.y).toBe(21);
    expect(lights.boundingBox.max.y).toBe(29.5);
    const ray = new Raycaster(new Vector3(585.82, 40, -25.5), new Vector3(0, -1, 0));
    expect(ray.intersectObject(lights)[0]?.point.y).toBeCloseTo(29.5);
    expect(ray.intersectObjects(objects)[0]?.point.y).toBeLessThan(22.1);
    const triangles = objects.reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
      + lights.count * lights.geometry.index.count / 3 + trees.count * trees.geometry.index.count / 3;
    expect(triangles).toBeLessThan(phone ? 35000 : 60000);
    lights.geometry.dispose();
    lights.dispose();
    trees.geometry.dispose();
    trees.dispose();
    material.dispose();
    objects.forEach(mesh => mesh.geometry.dispose());
  });
}

test('idle layers use one interleaved upload per tile and contain valid mapped coordinates', () => {
  const bytes = Array.from({ length: tiles.count }, (_, i) => readFileSync(
    new URL('../public/models/han-river/map/' + tiles.revision + '-' + i + '.bin', import.meta.url)));
  const archive = Buffer.concat(bytes);
  expect(createHash('sha256').update(archive).digest('hex').slice(0, 10)).toBe(tiles.revision);
  expect(archive.byteLength).toBeLessThan(80000);
  for (const build of [riverStructures, riverFacades, riverPark, ...bytes.map(b => () => riverTile(gunzipSync(b)))]) {
    const g = build();
    const {position, paint} = g.attributes;
    expect(g.index).toBeNull();
    expect(position.data).toBe(paint.data);
    expect(position.count).toBeGreaterThan(2);
    expect(position.count % 3).toBe(0);
    expect(position.data.array.every(Number.isFinite)).toBe(true);
    g.dispose();
  }
  expect(() => riverTile(new Uint8Array([11, 0]))).toThrow('Invalid Han River');
});

test('crossings in both directions have a deck at each mapped midpoint', () => {
  const scene = createDiorama(false);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const deck = new Mesh(scene['Banpo and Jamsu'], material);
  expect(crossings.length).toBeGreaterThanOrEqual(27);
  for (const {from: [x,y], to: [a,b], kind} of crossings) {
    const ray = new Raycaster(new Vector3((a+x)/2, 100, (b+y)/2 + (kind === 'twin' ? 12 : 0)), new Vector3(0,-1,0));
    expect(ray.intersectObject(deck).length).toBeGreaterThan(0);
  }
  material.dispose();
  Object.values(scene).forEach(g => g.dispose());
});

test('culling preserves visible detail at both panes, the corner and all window magnifications', () => {
  const group = new Group();
  const layer = new Mesh(riverStructures(), new MeshBasicMaterial());
  group.add(layer);
  const cull = createRiverCuller();
  const camera = new PerspectiveCamera(55, 1.6, .05, 40);
  const sin = Math.sin(riverHeading), cos = Math.cos(riverHeading);
  const points = layer.geometry.attributes.position;
  const q = new Vector3();
  for (const [x,z,heading] of [[-.69,-2.82,0], [2.34,0,90], [-.48,.36,42]]) {
    camera.position.set(x,1.62,z);
    for (const zoom of [1,2,4,6]) for (const offset of [-20,0,20]) {
      const yaw = (heading + offset)*Math.PI/180;
      camera.lookAt(x + Math.sin(yaw), 1.50, z - Math.cos(yaw));
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      cull(group,camera);
      const {start,count} = layer.geometry.drawRange;
      let omissions = 0;
      for (let i=0; i<points.count; i++) {
        if (layer.visible && i>=start && i<start+count) continue;
        const e=points.getX(i)-riverOrigin[0], n=points.getZ(i)-riverOrigin[1];
        q.set(e*sin+n*cos, points.getY(i)-riverOrigin[2],e*cos-n*sin).applyMatrix4(camera.matrixWorldInverse);
        if (q.z >= 0) continue;
        q.applyMatrix4(camera.projectionMatrix);
        if (Math.abs(q.x)<=1 && Math.abs(q.y)<=1) omissions++;
      }
      expect(omissions).toBe(0);
      if (zoom === 6) expect(layer.visible ? count : 0).toBeLessThan(points.count);
    }
  }
  layer.geometry.dispose();
  layer.material.dispose();
});
