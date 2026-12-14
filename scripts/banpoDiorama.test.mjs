import { expect, test } from 'bun:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { createBridgeLights, createDiorama } from '../src/components/studio/scene/BanpoDioramaGeometry';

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
      + lights.count * lights.geometry.index.count / 3;
    expect(triangles).toBeLessThan(phone ? 35000 : 60000);
    lights.geometry.dispose();
    lights.dispose();
    material.dispose();
    objects.forEach(mesh => mesh.geometry.dispose());
  });
}
