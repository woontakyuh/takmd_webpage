import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import sharp from 'sharp';

const studio = 'src/components/studio/';
const office = JSON.parse(await readFile(studio + 'office-assets.manifest.json', 'utf8'));
const sources = Object.keys(office).filter(path => office[path].endsWith('.webp'));
const sizes = {
  '/models/garments/chamjoeun-pocket-embroidery.webp': 128,
  '/images/profile-chamjoeun-front.webp': 192,
  '/models/books/spines.webp': 208,
  '/models/books/emory-cover.webp': 256,
  '/models/books/csrs-cover.webp': 256,
  '/models/gold-award/satin-grain.webp': 96,
  '/textures/interior/oak/normal.jpg': 192,
  '/textures/interior/oak/diffuse.webp': 512,
  '/textures/interior/oak/roughness.jpg': 192,
  '/studio/stickers/claude-heart.png': 96,
  '/src/assets/studio/codex-pet.png': 96,
};
const output = '/studio/thumbnails/';
const manifest = {};
let bytes = 0;
await mkdir('public' + output, { recursive: true });
for (const path of new Set([...sources, ...Object.keys(sizes)])) {
  const file = path.startsWith('/src/') ? path.slice(1) : 'public' + path;
  const url = output + basename(path).replace(/\.\w+$/, '.webp');
  if (Object.values(manifest).includes(url)) throw new Error('Duplicate thumbnail ' + url);
  const size = sizes[path] ?? 224;
  const quality = path.startsWith('/textures/interior/') ? 68 : 78;
  const info = await sharp(file).resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality, alphaQuality: quality, effort: 5 }).toFile('public' + url);
  bytes += info.size;
  manifest[path] = url;
  console.log(path, info.width, info.height, info.size);
}
await writeFile(studio + 'office-thumbnails.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('Thumbnail bytes', bytes);
