// Same NODE_PATH dependencies as build-office-lounge.mjs, which supplies the two source GLBs.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { MeshoptEncoder } from 'meshoptimizer';

const require = createRequire(import.meta.url);
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { meshopt } = require('@gltf-transform/functions');

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await require('draco3dgltf').createDecoderModule(),
  'meshopt.encoder': MeshoptEncoder,
});

for (const name of ['lounge', 'ottoman']) {
  const directory = 'public/studio/lounge/';
  const document = await io.read(directory + name + '.glb');
  const draco = document.getRoot().listExtensionsUsed().find(ext => ext.extensionName === 'KHR_draco_mesh_compression');
  draco?.dispose();
  // Repack the original office meshes without simplifying the upholstery, plywood or metalwork.
  await document.transform(meshopt({
    encoder: MeshoptEncoder, level: 'high', quantizePosition: 12, quantizeNormal: 8, quantizeTexcoord: 12,
  }));
  const bytes = await io.writeBinary(document);
  await writeFile(directory + 'eames-' + name + '.glb', bytes);
  console.log(name, bytes.length, 'bytes');
}
