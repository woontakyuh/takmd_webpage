// Run from the repository root with node scripts/build-room-garments.mjs.
// Keep both sources, their UV charts and the hanger contact in original coordinates.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { MeshoptEncoder as encoder, MeshoptDecoder as decoder, MeshoptSimplifier as simplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([encoder.ready, decoder.ready, simplifier.ready]);
const ext = 'EXT_meshopt_compression';
const folder = 'public/models/garments/';
const align = (n) => (n + 3) & ~3;
function unpack(buffer) {
  const length = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + length));
  const binary = buffer.subarray(28 + length);
  const node = json.nodes[0],
    primitive = json.meshes[node.mesh].primitives[0];
  function read(i) {
    const a = json.accessors[i],
      view = json.bufferViews[a.bufferView],
      c = view.extensions[ext];
    const target = Buffer.alloc(c.count * c.byteStride);
    decoder.decodeGltfBuffer(
      target,
      c.count,
      c.byteStride,
      binary.subarray(c.byteOffset ?? 0, (c.byteOffset ?? 0) + c.byteLength),
      c.mode,
      c.filter,
    );
    const components = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const [getter, size, scale] = {
      5125: ['readUInt32LE', 4, 1],
      5126: ['readFloatLE', 4, 1],
      5122: ['readInt16LE', 2, 32767],
      5123: ['readUInt16LE', 2, 65535],
    }[a.componentType];
    const values = components === 1 ? new Uint32Array(a.count) : new Float32Array(a.count * components);
    for (let j = 0; j < a.count; j++)
      for (let k = 0; k < components; k++) {
        let value = target[getter]((a.byteOffset ?? 0) + j * c.byteStride + k * size) / (a.normalized ? scale : 1);
        if (i === primitive.attributes.POSITION) value = value * (node.scale?.[k] ?? 1) + (node.translation?.[k] ?? 0);
        values[j * components + k] = value;
      }
    return values;
  }
  const mat = json.materials[primitive.material];
  function image(texture) {
    const view = json.bufferViews[json.images[json.textures[texture.index].source].bufferView];
    return binary.subarray(view.byteOffset, view.byteOffset + view.byteLength);
  }
  return {
    pos: read(primitive.attributes.POSITION),
    nor: read(primitive.attributes.NORMAL),
    uv: read(primitive.attributes.TEXCOORD_0),
    idx: read(primitive.indices),
    color: image(mat.pbrMetallicRoughness.baseColorTexture),
    normal: image(mat.normalTexture),
    strength: mat.normalTexture.scale ?? 1,
  };
}
function lod(source, target) {
  const { pos, nor, uv, idx } = source;
  const attrs = new Float32Array((pos.length / 3) * 5),
    locks = new Uint8Array(pos.length / 3);
  for (let i = 0; i < locks.length; i++) {
    attrs.set([nor[3 * i], nor[3 * i + 1], nor[3 * i + 2], uv[2 * i], uv[2 * i + 1]], 5 * i);
    if (pos[i * 3 + 1] > 0.414) locks[i] = 1;
  }
  const [faces] = simplifier.simplifyWithAttributes(
    idx,
    pos,
    3,
    attrs,
    5,
    [0.01, 0.01, 0.01, 0.06, 0.06],
    locks,
    target * 3,
    0.036,
  );
  const [map, count] = encoder.reorderMesh(faces, true, true);
  assert(count < 65535);
  const positions = new Int16Array(count * 4),
    normals = new Int8Array(count * 4),
    texcoords = new Uint16Array(count * 2);
  const min = [32767, 32767, 32767],
    max = [-32767, -32767, -32767];
  for (let i = 0; i < map.length; i++) {
    const j = map[i];
    if (j >= count) continue;
    for (let k = 0; k < 3; k++) {
      const q = Math.round(pos[i * 3 + k] * 32767);
      assert(Math.abs(q) < 32767);
      positions[j * 4 + k] = q;
      min[k] = Math.min(min[k], q);
      max[k] = Math.max(max[k], q);
      normals[j * 4 + k] = Math.round(nor[i * 3 + k] * 127);
    }
    for (let k = 0; k < 2; k++) texcoords[j * 2 + k] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + k])) * 65535);
  }
  return { indices: Uint16Array.from(faces), positions, normals, texcoords, min, max, count };
}
async function build(name, target) {
  const source = unpack(await readFile(folder + name + '.glb'));
  const { indices, positions, normals, texcoords, min, max, count } = lod(source, target);
  const chunks = [],
    bufferViews = [],
    accessors = [],
    images = [],
    textures = [];
  let offset = 0,
    decoded = 0;
  function add(bytes) {
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length));
    const entry = { buffer: 0, byteOffset: offset, byteLength: bytes.length };
    offset += align(bytes.length);
    return entry;
  }
  function stream(array, componentType, type, stride, range = {}) {
    const index = type === 'SCALAR',
      mode = index ? 'TRIANGLES' : 'ATTRIBUTES',
      n = index ? indices.length : count;
    const payload = encoder.encodeGltfBuffer(new Uint8Array(array.buffer), n, stride, mode, 0);
    const bufferView =
      bufferViews.push({
        buffer: 1,
        byteOffset: decoded,
        byteLength: array.byteLength,
        ...(index ? { target: 34963 } : { target: 34962, byteStride: stride }),
        extensions: { [ext]: { ...add(payload), count: n, byteStride: stride, mode } },
      }) - 1;
    decoded += align(array.byteLength);
    return accessors.push({ bufferView, componentType, count: n, type, normalized: !index, ...range }) - 1;
  }
  const primitive = {
    indices: stream(indices, 5123, 'SCALAR', 2),
    attributes: {
      POSITION: stream(positions, 5122, 'VEC3', 8, { min, max }),
      NORMAL: stream(normals, 5120, 'VEC3', 4),
      TEXCOORD_0: stream(texcoords, 5123, 'VEC2', 4),
    },
    material: 0,
  };
  for (const [data, width, quality] of [
    [source.color, 768, 76],
    [source.normal, 1024, 70],
  ]) {
    const image = await sharp(data).resize(width, width, { fit: 'inside' }).webp({ quality, effort: 5 }).toBuffer();
    const bufferView = bufferViews.push(add(image)) - 1;
    const index = images.push({ mimeType: 'image/webp', bufferView }) - 1;
    textures.push({ extensions: { EXT_texture_webp: { source: index } } });
  }
  const extensionsUsed = [ext, 'KHR_mesh_quantization', 'EXT_texture_webp'];
  const doc = {
    asset: { version: '2.0' },
    extensionsUsed,
    extensionsRequired: extensionsUsed,
    buffers: [{ byteLength: offset }, { byteLength: decoded, extensions: { [ext]: { fallback: true } } }],
    bufferViews,
    accessors,
    images,
    textures,
    materials: [
      {
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.88 },
        normalTexture: { index: 1, scale: source.strength },
      },
    ],
    meshes: [{ primitives: [primitive] }],
    nodes: [{ mesh: 0, name: name + ' room mesh' }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  const text = Buffer.from(JSON.stringify(doc)),
    len = align(text.length);
  const header = Buffer.alloc(28 + len, 32);
  for (const [o, v] of [
    [0, 0x46546c67],
    [4, 2],
    [8, header.length + offset],
    [12, len],
    [16, 0x4e4f534a],
    [20 + len, offset],
    [24 + len, 0x004e4942],
  ])
    header.writeUInt32LE(v, o);
  text.copy(header, 20);
  const bytes = Buffer.concat([header, ...chunks]);
  console.log(
    name,
    indices.length / 3,
    'triangles',
    count,
    'vertices',
    bytes.length,
    'bytes',
    gzipSync(bytes).length,
    'gzip',
    bufferViews.slice(-2).map((v) => v.byteLength),
  );
  assert(indices.length / 3 >= 10000 && indices.length / 3 <= 25000);
  assert(gzipSync(bytes).length <= 200000);
  await writeFile(folder + name + '-room.glb', bytes);
}
await build('physician-coat', 16500);
await build('control-gi', 14300);
