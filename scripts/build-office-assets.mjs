// From the repo root, with @gltf-transform/cli 4.5.1 installed in a tools directory:
// NODE_PATH=/path/to/tools/node_modules node scripts/build-office-assets.mjs
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const require = createRequire(import.meta.url);
// Use the same native libvips as the transform package.
const sharp = createRequire(require.resolve('@gltf-transform/functions'))('sharp');
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const { dequantize, draco, prune, simplify, textureCompress } = require('@gltf-transform/functions');
const draco3d = require('draco3dgltf');

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder,
  'draco3d.decoder': await draco3d.createDecoderModule(),
  'draco3d.encoder': await draco3d.createEncoderModule(),
});

const output = '/studio/office';
await mkdir('public' + output, { recursive: true });
const variants = {};
for (const [source, name, ratio, size] of [
  ['garments/physician-coat-2k', 'coat', 0.23, 512],
  ['plant-dypsis/scene-packed', 'palm', 0.48, 768],
  ['soft-pad/chair-packed', 'chair', 0.34, 512],
  ['workshop/plush-pig-packed', 'pig', 0.45, 384],
  ['mx-master-4/mouse', 'mouse', 0.32, 256],
  ['spine', 'spine', 0.55, 384],
  ['workshop/biportal-endoscope', 'endoscope', 0.55, 256],
]) {
  const path = '/models/' + source + '.glb';
  const target = output + '/' + name + '.glb';
  const document = await io.read('public' + path);
  const root = document.getRoot();
  // Greenery replaces the original pot with its white planter and wooden stand.
  root.listNodes().find(node => node.getName() === 'DARK_PLASTIC_POT')?.dispose();
  for (const extension of root.listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose();
  }
  await document.transform(
    prune(), dequantize(),
    simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 80 }),
    // Keep the coat vertices in their original coordinate system for the hook and embroidery.
    draco({ encodeSpeed: 2 }),
  );
  await io.write('public' + target, document);
  variants[path] = target;
}
variants['/models/garments/physician-coat-phone.glb'] = variants['/models/garments/physician-coat-2k.glb'];

const studio = 'src/components/studio/';
const phoneImages = JSON.parse(await readFile(studio + 'phone-images.json', 'utf8'));
const thumbnails = phoneImages.filter(path =>
  /^\/models\/(personal-|gold-award|award-photo|books\/rhoton)|^\/images\/photo-frame\/|^\/textures\/interior\/oak\//.test(path));
thumbnails.push('/models/personal-art/szq-canvas-2020-relief.webp',
  '/models/personal-awards/hallym/wood-back.webp', '/models/gold-award/triangle-logo.webp',
  '/models/garments/chamjoeun-pocket-embroidery.webp');
for (const path of thumbnails) {
  const target = output + '/' + basename(path).replace(/\.\w+$/, '.webp');
  if (Object.values(variants).includes(target)) throw new Error('Duplicate thumbnail ' + target);
  const size = path.endsWith('/diffuse.webp') || path.startsWith('/images/photo-frame/') ? 1024 : 512;
  await sharp('public' + path).resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80, alphaQuality: 90, effort: 5 }).toFile('public' + target);
  variants[path] = target;
}
await writeFile(studio + 'office-assets.manifest.json', JSON.stringify(variants, null, 2) + '\n');
