import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ALBUM_IDS, MUSIC_ALBUMS } from '../src/components/studio/scene/MusicAlbums.ts';

const root = new URL('../public/', import.meta.url);
const size = 112;
const columns = 4;
const cells = await Promise.all(ALBUM_IDS.map(async (id, index) => ({
  input: await sharp(fileURLToPath(new URL(MUSIC_ALBUMS[id].cover.slice(1), root)))
    .rotate().resize(size, size).png().toBuffer(),
  left: index % columns * size, top: Math.floor(index / columns) * size,
})));
const width = columns * size;
const height = Math.ceil(cells.length / columns) * size;
const strip = sharp({ create: { width, height, channels: 3, background: '#fff' } }).composite(cells);
for (let quality = 78; quality >= 30; quality -= 2) {
  const image = await strip.clone().webp({ quality, effort: 6 }).toBuffer();
  if (image.length > 15_000) {
    if (quality === 30) throw new Error('LP atlas exceeds 15,000 bytes');
    continue;
  }
  await writeFile(new URL('studio/lp-atlas.webp', root), image);
  console.log(`LP atlas: ${width}×${height}, quality ${quality}, ${image.length} bytes`);
  break;
}
