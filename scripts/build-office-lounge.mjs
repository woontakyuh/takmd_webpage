// Use Node 22 with @gltf-transform/{core,extensions,functions} 4.5.1 and draco3dgltf
// installed under NODE_PATH, as for build-office-assets.mjs.
import { createRequire } from 'node:module';
import { mkdir, stat, readFile } from 'node:fs/promises';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve('@gltf-transform/functions'))('sharp');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { dequantize, draco, prune, simplify, textureCompress } = require('@gltf-transform/functions');
const draco3d = require('draco3dgltf');
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
});

const output = 'public/studio/lounge';
await mkdir(output, { recursive: true });
for (const [source, name, ratio] of [
  ['florence-knoll/relaxed-two-seater-ivory-packed', 'sofa', .32],
  ['noguchi/table-packed', 'table', .6],
  ['eames/lounge', 'lounge', .3],
  ['eames/ottoman', 'ottoman', .3],
  ['fender/stratocaster-sunburst', 'stratocaster', 1],
]) {
  const input = 'public/models/' + source + '.glb';
  const target = output + '/' + name + '.glb';
  const document = await io.read(input);
  const size = name === 'stratocaster' ? 256 : 384;
  for (const extension of document.getRoot().listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose();
  }
  await document.transform(
    prune(), dequantize(),
    // The guitar finish depends on the complete body's connected vertices.
    ...(ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: .002 })] : []),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 78 }),
    draco({ encodeSpeed: 2 }),
  );
  await io.write(target, document);
  const decoded = await io.read(target);
  const root = decoded.getRoot();
  const triangles = root.listMeshes().flatMap(mesh => mesh.listPrimitives()).filter(primitive => primitive.getMode() === 4)
    .reduce((total, primitive) => total + primitive.getIndices().getCount() / 3, 0);
  if (!triangles) throw new Error('No geometry in ' + name);
  console.log(name, (await stat(input)).size, '->', (await stat(target)).size, 'bytes', triangles, 'triangles');
}
const catalog = await readFile('src/components/studio/scene/BeosoundAlbums.ts', 'utf8');
for (const [, file] of catalog.matchAll(/cover: ["']\/models\/audio\/([^"']+)["']/g)) {
  const target = output + '/' + file.replace(/\.jpg$/, '.webp');
  await sharp('public/models/audio/' + file).resize(112, 112, { fit: 'inside' })
    .webp({ quality: 72, effort: 5 }).toFile(target);
}
