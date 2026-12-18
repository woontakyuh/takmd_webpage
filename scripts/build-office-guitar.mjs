// Run from the checkout root with Node 22 and the project's meshoptimizer and sharp.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const source = await readFile('public/models/fender/stratocaster-sunburst.glb');
assert.equal(hash(source), 'd1d53193ad9ffb909d2a51e46f0d12d2d3bbb5e07dc054c465f46172d005c88a');
const jsonLength = source.readUInt32LE(12);
const original = JSON.parse(source.subarray(20, 20 + jsonLength));
const binary = source.subarray(28 + jsonLength);
const slice = view => binary.subarray(view.byteOffset, view.byteOffset + view.byteLength);
const align = n => Math.ceil(n / 4) * 4;
const decoded = original.bufferViews.filter(v => v.extensions?.EXT_meshopt_compression).map(view => {
  const ext = view.extensions.EXT_meshopt_compression;
  const data = new Uint8Array(view.byteLength);
  MeshoptDecoder.decodeGltfBuffer(data, ext.count, ext.byteStride, slice(ext), ext.mode, ext.filter);
  return data.buffer;
});

// Keep local float positions and index order intact for the welded body mask and Sienna shader.
function pack(name, accessor) {
  const { bufferView, count, byteOffset = 0 } = accessor;
  const buffer = decoded[bufferView];
  switch (name) {
    case 'indices':
      return { data: Uint16Array.from(new Uint32Array(buffer, byteOffset, count)), componentType: 5123 };
    case 'POSITION':
      return { data: new Float32Array(buffer, byteOffset, count * 3), componentType: 5126 };
    case 'TEXCOORD_0': {
      const uv = new Float32Array(buffer, byteOffset, count * 2);
      assert(uv.every(x => x >= 0 && x <= 1));
      return { data: Uint16Array.from(uv, x => Math.round(x * 65535)), componentType: 5123 };
    }
    case 'NORMAL':
    case 'TANGENT': {
      const tangent = name === 'TANGENT';
      const values = new Float32Array(buffer, byteOffset, count * (tangent ? 4 : 3));
      const vectors = tangent ? values : Float32Array.from({ length: count * 4 }, (_, i) =>
        i % 4 === 3 ? 0 : values[Math.floor(i / 4) * 3 + i % 4]);
      return { data: MeshoptEncoder.encodeFilterOct(vectors, count, 4, 8), componentType: 5120, filter: 'OCTAHEDRAL' };
    }
    default: throw new Error('Unexpected attribute ' + name);
  }
}

function glb(json, bin) {
  const text = Buffer.from(JSON.stringify(json));
  const length = align(text.length);
  const header = Buffer.alloc(28 + length, 0x20);
  const words = [0x46546c67, 2, header.length + bin.length, length, 0x4e4f534a];
  words.forEach((value, i) => header.writeUInt32LE(value, i * 4));
  text.copy(header, 20);
  header.writeUInt32LE(bin.length, 20 + length);
  header.writeUInt32LE(0x004e4942, 24 + length);
  return Buffer.concat([header, bin]);
}

async function build({ variant, maps, budget }) {
  const json = structuredClone(original);
  json.extensionsUsed.push('KHR_mesh_quantization');
  json.extensionsRequired.push('KHR_mesh_quantization');
  json.asset.generator = 'TakMD build-office-guitar.mjs';
  json.bufferViews = [];
  json.accessors = [];
  json.buffers[1].byteLength = 0;
  const chunks = [];
  let offset = 0;
  function append(bytes) {
    const byteOffset = offset;
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length));
    offset += align(bytes.length);
    return { buffer: 0, byteOffset, byteLength: bytes.length };
  }

  function attribute(name, index) {
    const accessor = original.accessors[index];
    const { data, componentType, filter } = pack(name, accessor);
    const { count, type } = accessor;
    const byteStride = data.byteLength / count;
    const mode = name === 'indices' ? 'INDICES' : 'ATTRIBUTES';
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const encoded = MeshoptEncoder.encodeGltfBuffer(bytes, count, byteStride, mode);
    const ext = { ...append(encoded), byteStride, count, mode, filter };
    const view = {
      buffer: 1, byteOffset: json.buffers[1].byteLength, byteLength: data.byteLength,
      target: mode === 'INDICES' ? 34963 : 34962, extensions: { EXT_meshopt_compression: ext },
    };
    if (mode === 'ATTRIBUTES') view.byteStride = byteStride;
    json.buffers[1].byteLength += align(data.byteLength);
    const bufferView = json.bufferViews.push(view) - 1;
    const output = { bufferView, componentType, count, type };
    if (name === 'POSITION') Object.assign(output, { min: accessor.min, max: accessor.max });
    else if (name !== 'indices') output.normalized = true;
    return json.accessors.push(output) - 1;
  }

  for (const mesh of json.meshes) {
    for (const primitive of mesh.primitives) {
      if (!maps.normalTexture) delete primitive.attributes.TANGENT;
      for (const [name, index] of Object.entries(primitive.attributes)) primitive.attributes[name] = attribute(name, index);
      primitive.indices = attribute('indices', primitive.indices);
    }
  }
  const geometry = offset;
  json.textures = [];
  json.images = [];
  for (const material of json.materials) {
    const pbr = material.pbrMetallicRoughness;
    if (!maps.normalTexture) delete material.normalTexture;
    for (const [name, [size, quality]] of Object.entries(maps)) {
      const ref = name === 'normalTexture' ? material[name] : pbr[name];
      const input = original.textures[ref.index];
      const image = original.images[input.source ?? input.extensions.EXT_texture_webp.source];
      const view = original.bufferViews[image.bufferView];
      const webp = await sharp(slice(view)).resize(size).webp({ quality, effort: 6 }).toBuffer();
      const bufferView = json.bufferViews.push({ ...append(webp), name: view.name.replace(/\.\w+$/, '.webp') }) - 1;
      const source = json.images.push({ bufferView, mimeType: 'image/webp' }) - 1;
      ref.index = json.textures.push({ sampler: input.sampler, extensions: { EXT_texture_webp: { source } } }) - 1;
      if (name === 'metallicRoughnessTexture') material.occlusionTexture.index = ref.index;
    }
  }
  json.buffers[0].byteLength = offset;
  const result = glb(json, Buffer.concat(chunks));
  console.log({ variant, bytes: result.length, geometry, textures: offset - geometry, sha256: hash(result) });
  assert(result.length <= budget, variant + ' exceeds budget');
  await writeFile('public/studio/lounge/stratocaster-' + variant + '.glb', result);
}

await build({ variant: 'room', budget: 280000, maps: {
  baseColorTexture: [1024, 80], metallicRoughnessTexture: [256, 75],
} });
await build({ variant: 'detail', budget: 600000, maps: {
  baseColorTexture: [2048, 83], metallicRoughnessTexture: [2048, 67], normalTexture: [2048, 80],
} });
await build({ variant: 'detail-phone', budget: 600000, maps: {
  baseColorTexture: [1024, 92], metallicRoughnessTexture: [1024, 86], normalTexture: [1024, 90],
} });
