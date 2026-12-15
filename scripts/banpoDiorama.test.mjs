import { expect, test } from 'bun:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createBridgeLights, createDiorama, createWalkTrees, setDioramaMotion } from '../src/components/studio/scene/BanpoDioramaGeometry';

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

    expect(elevations(385, 702)).toContain(21);
    expect(elevations(385, 702)).toContain(9);
    expect(elevations(385, 702)).toContain(0);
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
    expect(trees.count).toBeGreaterThan(70);
    expect(trees.boundingBox.min.y).toBeCloseTo(6.6);
    expect(trees.boundingBox.max.y).toBeLessThan(14);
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
