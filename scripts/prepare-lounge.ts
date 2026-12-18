// Offline sample assets. Only the seven active references are used, never the legacy catalogue.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { WHISKY_BOTTLES } from '../src/components/studio/scene/WhiskyBottleSpecs';
import { WHISKY_PHOTO_BOUNDS } from '../src/components/studio/scene/WhiskyPhotoBounds';
const dir = 'public/studio/lounge/bar';
await mkdir(dir, { recursive: true });
for (const [i, b] of WHISKY_BOTTLES.entries()) {
  const input = sharp('public' + b.image, b.image.endsWith('svg') ? { density: 160 } : {});
  const { width: w, height: h } = await input.metadata();
  const box = WHISKY_PHOTO_BOUNDS[b.image];
  const left = Math.max(0, Math.round((box.centerU - box.widthU / 2) * w));
  const top = Math.max(0, Math.round((1 - box.bottomV - box.heightV) * h));
  const crop = {
    left,
    top,
    width: Math.min(w - left, Math.round(box.widthU * w)),
    height: Math.min(h - top, Math.round(box.heightV * h)),
  };
  for (const small of [true, false]) {
    const file = dir + '/' + i + (small ? '-small' : '') + '.webp';
    let quality = small ? 72 : 89;
    for (;;) {
      const info = await input
        .clone()
        .extract(crop)
        .resize({ height: small ? 160 : 640, width: small ? 100 : 400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality, effort: 5 })
        .toFile(file);
      if (info.size <= (small ? 6200 : 48000)) {
        console.log(file, info.width, info.height, info.size);
        break;
      }
      if ((quality -= 5) < 45) throw Error(file);
    }
  }
}

// Ship only the 41 measured radii per bottle in the entry chunk.
import { writeFile } from 'node:fs/promises';
import { WHISKY_SILHOUETTES } from '../src/components/studio/scene/WhiskySilhouettes';
const profiles = WHISKY_BOTTLES.map((b) => ({
  name: b.name
    .split(' ')
    .slice(0, b.name.startsWith('The ') ? 2 : 1)
    .join(' '),
  height: b.height,
  radius: b.radius,
  fill: b.fillHeight,
  cap: b.cap,
  closure: b.closure === 'crystal' ? 0.855 : Math.round(1000 * (1 - b.capsuleHeight / b.height)) / 1000,
  label: b.labels.map((l) => [l.low, l.high, l.halfAngle]),
  profile: Buffer.from(WHISKY_SILHOUETTES[b.image].map((p) => Math.round(p[0] * 254))).toString('base64'),
}));
await writeFile('src/components/studio/scene/loungeBottles.json', JSON.stringify(profiles, null, 2) + '\n');
