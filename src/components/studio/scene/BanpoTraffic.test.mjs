import { expect, test } from 'bun:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, Vector4 } from 'three';
import { createBanpoTraffic } from './BanpoTraffic';
import { createDiorama } from './BanpoDioramaGeometry';

function setup() {
  const uniforms = { time: { value: 0 }, night: { value: 0 }, aperture: { value: new Vector4() } };
  return { ...createBanpoTraffic(uniforms), uniforms };
}

test('both expressways and all road bridges use deterministic two-way lanes and one shared GPU clock', () => {
  const { mesh, dispose, uniforms } = setup();
  const copy = setup();
  const lane = mesh.geometry.getAttribute('lane');
  expect(mesh.isInstancedMesh).toBe(true);
  expect(mesh.count).toBeGreaterThan(300);
  expect(mesh.userData.routes.slice(0, 4).map(r => r.name)).toEqual(['Banpo', 'Jamsu', 'Olympic-daero', 'Gangbyeonbuk-ro']);
  const names = mesh.userData.routes.map(r => r.name);
  for (const name of ['Dongjak', 'Hannam', 'Dongho', 'Seongsu', 'Hangang North', 'Hangang South']) expect(names).toContain(name);
  expect(names).not.toContain('Hangang Railway');
  expect(lane.array).toEqual(copy.mesh.geometry.getAttribute('lane').array);
  expect(mesh.instanceColor.array).toEqual(copy.mesh.instanceColor.array);
  for (const { first, count, length } of mesh.userData.routes) {
    const lanes = new Map();
    for (let i = first; i < first + count; i++) {
      const velocity = lane.getZ(i);
      const offsets = lanes.get(velocity) ?? [];
      offsets.push(lane.getY(i));
      lanes.set(velocity, offsets);
    }
    expect(Math.min(...lanes.keys())).toBeLessThan(0);
    expect(Math.max(...lanes.keys())).toBeGreaterThan(0);
    for (const offsets of lanes.values()) {
      offsets.sort((a, b) => a - b);
      const gaps = offsets.map((start, i) => ((offsets[(i + 1) % offsets.length] - start + 1) % 1) * length);
      expect(Math.min(...gaps)).toBeGreaterThan(10);
      expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(1);
    }
  }
  const version = mesh.instanceMatrix.version;
  uniforms.time.value = 7;
  uniforms.night.value = 1;
  expect(mesh.material.uniforms.time.value).toBe(7);
  expect(mesh.material.uniforms.night.value).toBe(1);
  expect(mesh.material.uniforms.aperture).toBe(uniforms.aperture);
  expect(mesh.instanceMatrix.version).toBe(version);
  dispose(); copy.dispose();
});

test('sampled vehicle paths follow actual bridge decks, Jamsu crest and both expressways', () => {
  const { mesh, dispose } = setup();
  const data = mesh.material.uniforms.roads.value.image;
  const geometry = createDiorama(true, true);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const decks = new Mesh(geometry['Banpo and Jamsu'], material);
  const banks = new Mesh(geometry.Riverbanks, material);
  for (let road = 0; road < data.height; road++) {
    const errors = [];
    for (let i = 8; i < data.width - 1; i += 13) {
      const start = 4 * (road * data.width + i);
      const [x, north, y] = data.data.slice(start, start + 3);
      const twin = mesh.userData.routes[road].name === 'Hannam';
      const hits = new Raycaster(new Vector3(x + (twin ? 10.4 : 0), 100, north + (twin ? 7.8 : 0)), new Vector3(0, -1, 0))
        .intersectObject(road === 2 || road === 3 ? banks : decks);
      errors.push(Math.min(...hits.map(hit => Math.abs(hit.point.y - y))));
    }
    expect(Math.max(...errors)).toBeLessThan(.08);
  }
  material.dispose();
  Object.values(geometry).forEach(g => g.dispose());
  dispose();
});

test('a close view adds opposing lanes on the same buffers without resetting the river clock', () => {
  const { mesh, uniforms, setFlow, dispose } = setup();
  const base = mesh.count;
  const lane = mesh.geometry.getAttribute('lane');
  const matrix = mesh.instanceMatrix;
  const versions = [lane.version, matrix.version];
  uniforms.time.value = 42;
  setFlow(true, .85);
  expect(mesh.count).toBeGreaterThan(base);
  const lanes = new Set();
  for (let i = base; i < mesh.count; i++) {
    lanes.add([lane.getX(i), Math.sign(lane.getZ(i)), lane.getW(i).toFixed(2)].join('/'));
  }
  for (const sign of [-1, 1]) {
    for (const [route, offset] of [[0, '5.85'], [0, '13.05'], [2, '6.25'], [3, '6.25']]) {
      expect(lanes.has([route, sign, offset].join('/'))).toBe(true);
    }
  }
  expect(mesh.material.uniforms.density.value).toBe(.85);
  setFlow(false, .45);
  expect(mesh.count).toBe(base);
  expect(mesh.material.uniforms.time.value).toBe(42);
  expect(mesh.geometry.getAttribute('lane')).toBe(lane);
  expect(mesh.instanceMatrix).toBe(matrix);
  expect([lane.version, matrix.version]).toEqual(versions);
  dispose();
});
