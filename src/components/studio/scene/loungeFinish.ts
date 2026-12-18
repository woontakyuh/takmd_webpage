import { CanvasTexture, LatheGeometry, MeshBasicMaterial, SRGBColorSpace, Vector2 } from 'three';
import { whenMotionIdle } from './motionIdle';
import bottles from './loungeBottles.json';

export const bottlePath = (i: number, small: boolean) => '/studio/lounge/bar/' + i + (small ? '-small' : '') + '.webp';

// The last lane holds the walnut grain. All seven label lanes are available
// before first paint, with photographs decoded only on opening the door.
const atlasLanes = bottles.length + 1;
const surfaces = ['#935f40', '#482719', '#724526', '#c69962', '#b0641c'] as const;
export const [walnut, dark, edge, brass, whisky] = surfaces;
export type Finish = typeof surfaces[number];

export function cabinetU(finish: Finish, x: number) {
  return (bottles.length + (surfaces.indexOf(finish) + x) / surfaces.length) / atlasLanes;
}

export function bottleRack(low: boolean) {
  const W = 128,
    H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W * atlasLanes;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const grain = c.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y / H + Math.sin(x / 9 + y / 28) * .004 + Math.sin(x / 29 - y / 3) * .002;
    const idx = Math.floor(x * surfaces.length / W);
    const tone = parseInt(surfaces[idx].slice(1), 16);
    const shade = idx < 3 ? .965 + .038 * Math.sin(p * 290) + .025 * Math.sin(p * 643) : 1;
    const i = (y * W + x) * 4;
    grain.data[i] = (tone >> 16) * shade;
    grain.data[i + 1] = ((tone >> 8) & 255) * shade;
    grain.data[i + 2] = (tone & 255) * shade;
    grain.data[i + 3] = 255;
  }
  c.putImageData(grain, W * bottles.length, 0);

  function gloss(i: number) {
    const x = i * W;
    const light = c.createLinearGradient(x, 0, x + W, 0);
    for (const [offset, color] of [
      [0, '#442c1aa8'], [.24, '#442c1a75'], [.29, '#ffffff55'], [.33, '#26130738'],
      [.357, '#fff8e586'], [.38, '#fff5de0a'], [.5, '#00000000'], [.63, '#fff5de08'],
      [.646, '#fff8e54a'], [.68, '#26130738'], [.73, '#ffffff36'], [.80, '#442c1a85'], [1, '#442c1aa8'],
    ] as const) light.addColorStop(offset, color);
    c.fillStyle = light;
    c.fillRect(x, 0, W, H);
  }
  bottles.forEach((b, i) => {
    const x = i * W;
    const fill = c.createLinearGradient(0, 0, 0, H);
    const level = 1 - b.fill;
    fill.addColorStop(0, '#e6c48a');
    fill.addColorStop(level - 0.005, '#9a7143');
    fill.addColorStop(level, b.fill < 0.6 ? '#955126' : '#a65c20');
    fill.addColorStop(0.91, ['#c77a29', '#593317', '#604524', '#a85016', '#6b2b12', '#68270f', '#883718'][i]);
    fill.addColorStop(1, '#402513');
    c.fillStyle = fill;
    c.fillRect(x, 0, W, H);
    c.fillStyle = b.cap;
    c.fillRect(x, 0, W, H * (1 - b.closure));
    c.fillStyle = '#cb985f';
    c.fillRect(x, H * (1 - b.closure), W, 2);
    for (const [bottom, top, angle] of b.label) {
      const w = (W * angle) / Math.PI;
      c.fillStyle = ['#f2e7ca', '#c5ae7b', '#c6bc92', '#985226', '#efdeb6', '#3d5262', '#f2dec2'][i];
      c.fillRect(x + (W - w) / 2, (1 - top) * H, w, (top - bottom) * H);
    }
    gloss(i);
  });
  const atlas = new CanvasTexture(canvas);
  atlas.colorSpace = SRGBColorSpace;
  atlas.generateMipmaps = false;
  // Bake the measured radii into the lathe once. Rigid transforms need
  // neither a profile shader nor vertex uploads during the fan animation.
  const models = bottles.map((b, i) => {
    const shape = atob(b.profile);
    const points = Array.from(shape, (v, j) => new Vector2(v.charCodeAt(0) / 254, j / 40));
    points.unshift(new Vector2(0, 0));
    points.push(new Vector2(0, 1));
    const geometry = new LatheGeometry(points, low ? 16 : 32, -Math.PI);
    const { uv, position } = geometry.attributes;
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (i + .005 + .99 * uv.getX(j)) / atlasLanes, position.getY(j));
    }
    return { geometry, material: new MeshBasicMaterial({ map: atlas, toneMapped: false }) };
  });
  const loaded = new Set<number>();
  function loadPrints(wake: () => void) {
    let alive = true;
    const pending: (() => void)[] = [];
    bottles.forEach((b, i) => {
      if (loaded.has(i)) return;
      const image = new Image();
      image.decoding = 'async';
      image.src = bottlePath(i, true);
      image
        .decode()
        .then(() => {
          if (!alive) return;
          pending.push(
            whenMotionIdle(() => {
              if (!alive) return;
              const labelOnly = i === 6;
              c.save();
              c.beginPath();
              for (const [bottom, top, angle] of b.label) {
                const w = (W * angle) / Math.PI;
                c.rect(i * W + (W - w) / 2, (1 - top) * H, w, (top - bottom) * H);
                c.drawImage(
                  image,
                  0,
                  labelOnly ? 0 : (1 - top) * image.height,
                  image.width,
                  labelOnly ? image.height : (top - bottom) * image.height,
                  i * W + (W - w) / 2,
                  (1 - top) * H,
                  w,
                  (top - bottom) * H,
                );
              }
              c.clip();
              gloss(i);
              c.restore();
              loaded.add(i);
              atlas.needsUpdate = true;
              wake();
            }),
          );
        })
        .catch(() => {
          /* The relief and accessible name remain available offline. */
        });
    });
    return () => {
      alive = false;
      pending.forEach((cancel) => cancel());
    };
  }
  return {
    atlas, models,
    loadPrints,
    dispose() {
      for (const { geometry, material } of models) {
        geometry.dispose();
        material.dispose();
      }
      atlas.dispose();
    },
  };
}
