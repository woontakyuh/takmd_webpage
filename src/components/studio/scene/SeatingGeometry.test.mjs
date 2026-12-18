import { expect, test } from 'bun:test';
import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { sofaGeometry } from './LoungeSofa';
import { readFileSync } from 'node:fs';
import { GLTFLoader, MeshoptDecoder } from 'three-stdlib';
import { officeChairGeometry } from './OfficeChair';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { createNoguchiGlassMaterials, tableGeometry, tableOpacity } from './NoguchiTable';
import { MOBILE_TOUR, ROOM, TOUR } from './config';

const models = [
  ['Soft Pad chair', officeChairGeometry, [.641, 1.08, .662]],
  ['Florence Knoll sofa', sofaGeometry, [1.6, .794, .889]],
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

test('seat and back buttons retain recessed shading under diffuse light', () => {
  const model = sofaGeometry();
  const colors = model.leather.attributes.color.array;
  expect(colors.some(value => value < .7)).toBe(true);
  expect(colors.every(value => value > 0 && value <= 1)).toBe(true);
  for (const part of Object.values(model)) part.dispose();
});

function readModel(name) {
  const bytes = readFileSync(new URL('../../../../public/studio/lounge/' + name + '.glb', import.meta.url));
  const end = 20 + bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, end));
  const images = json.images.map(image => {
    const view = json.bufferViews[image.bufferView];
    const start = end + 8 + (view.byteOffset ?? 0);
    return bytes.subarray(start, start + view.byteLength);
  });
  return { bytes, json, images, end };
}

for (const [name, expected] of [['lounge', [.85, .84, .89]], ['ottoman', [.66, .44, .54]]]) {
  test('Eames ' + name + ' preserves the office model and decodes without Draco', async () => {
    const source = readModel(name);
    const { bytes, json, images, end } = readModel('eames-' + name);
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression');
    expect(json.extensionsUsed).not.toContain('KHR_draco_mesh_compression');
    expect(json.nodes.map(node => node.name)).toEqual(source.json.nodes.map(node => node.name));
    expect(json.materials).toEqual(source.json.materials);
    expect(images).toEqual(source.images);

    // Image bytes are checked above. Decode the real geometry without a browser image loader.
    delete json.images;
    delete json.textures;
    json.materials = json.materials.map(({ name }) => ({ name }));
    bytes.fill(32, 20, end);
    bytes.write(JSON.stringify(json), 20);
    const loader = new GLTFLoader().setMeshoptDecoder(typeof MeshoptDecoder === 'function' ? MeshoptDecoder() : MeshoptDecoder);
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
    const bounds = new Box3().setFromObject(scene, true);
    const size = bounds.getSize(new Vector3()).toArray();
    const triangles = [];
    scene.traverse(part => {
      if (!part.isMesh) return;
      expect(part.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
      triangles.push(part.geometry.index.count / 3);
      part.geometry.dispose();
      part.material.dispose();
    });
    const counts = source.json.meshes.flatMap(mesh => mesh.primitives.map(p => source.json.accessors[p.indices].count / 3));
    expect(triangles).toEqual(counts);
    console.log('Eames', name, size, 'floor', bounds.min.y, 'triangles', triangles.reduce((a, b) => a + b, 0));
    expect(Math.abs(bounds.min.y)).toBeLessThan(.001);
    size.forEach((extent, i) => expect(Math.abs(extent - expected[i])).toBeLessThan(.001));
  });
}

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
