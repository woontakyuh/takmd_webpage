import { readFileSync, writeFileSync } from 'node:fs';
import draco from 'draco3d';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const codec = await draco.createDecoderModule();
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);

async function miniature(name, triangles) {
  const glb = readFileSync(new URL(`../public/studio/office/${name}.glb`, import.meta.url));
  const jsonEnd = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.toString('utf8', 20, jsonEnd));
  const data = index => {
    const { byteOffset = 0, byteLength } = doc.bufferViews[index];
    return glb.subarray(jsonEnd + 8 + byteOffset, jsonEnd + 8 + byteOffset + byteLength);
  };
  const { bufferView, attributes } = doc.meshes[0].primitives[0].extensions.KHR_draco_mesh_compression;
  const decoder = new codec.Decoder(), buffer = new codec.DecoderBuffer(), mesh = new codec.Mesh();
  const values = new codec.DracoFloat32Array(), face = new codec.DracoInt32Array();
  buffer.Init(data(bufferView), data(bufferView).length);
  const status = decoder.DecodeBufferToMesh(buffer, mesh);
  if (!status.ok()) throw new TypeError(status.error_msg());
  const extract = id => {
    const attribute = decoder.GetAttributeByUniqueId(mesh, id);
    decoder.GetAttributeFloatForAllPoints(mesh, attribute, values);
    return Float32Array.from({ length: values.size() }, (_, i) => values.GetValue(i));
  };
  const xyz = extract(attributes.POSITION), uv = extract(attributes.TEXCOORD_0);
  const remap = MeshoptSimplifier.generatePositionRemap(xyz, 3);
  const indices = new Uint32Array(mesh.num_faces() * 3);
  for (let i = 0; i < indices.length; i += 3) {
    decoder.GetFaceFromMesh(mesh, i / 3, face);
    for (let j = 0; j < 3; j++) indices[i + j] = remap[face.GetValue(j)];
  }
  for (const resource of [face, values, mesh, buffer, decoder]) codec.destroy(resource);
  const image = doc.images[doc.textures[0].extensions.EXT_texture_webp.source];
  const { data: pixels, info } = await sharp(data(image.bufferView)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [reduced] = MeshoptSimplifier.simplifySloppy(indices, xyz, 3, null, triangles * 3, .15);
  if (reduced.length < 3) throw new RangeError(`Empty mesh for ${name}`);
  const [map, count] = MeshoptEncoder.reorderMesh(reduced, true, true);
  const bounds = doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION];
  const vertices = Buffer.alloc(count * 5);
  for (let i = 0; i < map.length; i++) {
    const to = map[i] * 5;
    if (to >= vertices.length) continue;
    for (let j = 0; j < 3; j++) {
      const fraction = (xyz[i * 3 + j] - bounds.min[j]) / (bounds.max[j] - bounds.min[j]);
      vertices[to + j] = Math.max(0, Math.min(255, Math.round(fraction * 255)));
    }
    const u = Math.min(info.width - 1, Math.max(0, Math.floor(info.width * uv[i * 2])));
    const v = Math.min(info.height - 1, Math.max(0, Math.floor(info.height * uv[i * 2 + 1])));
    const offset = (u + v * info.width) * 3;
    vertices.writeUInt16LE((pixels[offset] >> 3) << 11 | (pixels[offset + 1] >> 2) << 5 | pixels[offset + 2] >> 3, to + 3);
  }
  const deltas = [];
  let last = 0;
  for (const index of reduced) {
    const delta = index - last;
    const code = (delta << 1) ^ (delta >> 31);
    if (code >= 128) deltas.push(128 | (code & 127));
    deltas.push(code >= 128 ? code >> 7 : code);
    last = index;
  }
  return { vertices: vertices.toString('base64'), faces: Buffer.from(deltas).toString('base64') };
}

const models = {
  spine: await miniature('spine', 6100),
  pig: await miniature('pig', 2100),
  coat: await miniature('coat', 3650),
};
writeFileSync(new URL('../src/components/studio/scene/office-miniatures.json', import.meta.url), JSON.stringify(models) + '\n');
