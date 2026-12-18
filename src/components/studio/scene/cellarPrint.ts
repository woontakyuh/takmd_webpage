import { CanvasTexture, LatheGeometry, LinearFilter, SRGBColorSpace, Vector2 } from 'three';
import { existing, type Bottle, type Profile } from './cellarLayout';

const shapes = {
  malt: [
    [1, 0.53],
    [0.98, 0.59],
    [0.9, 0.64],
    [0.56, 0.69],
    [0.35, 0.73],
  ],
  decanter: [
    [1, 0.51],
    [0.96, 0.58],
    [0.77, 0.64],
    [0.37, 0.69],
  ],
  porcelain: [
    [1, 0.55],
    [0.93, 0.65],
    [0.74, 0.73],
    [0.41, 0.77],
  ],
  square: [
    [1, 0.55],
    [0.95, 0.62],
    [0.77, 0.68],
    [0.32, 0.73],
  ],
  bordeaux: [
    [1, 0.596],
    [0.97, 0.635],
    [0.84, 0.68],
    [0.52, 0.72],
    [0.36, 0.753],
  ],
  burgundy: [
    [1, 0.46],
    [0.96, 0.528],
    [0.82, 0.6],
    [0.47, 0.718],
    [0.34, 0.79],
  ],
  flute: [
    [1, 0.38],
    [0.94, 0.48],
    [0.76, 0.573],
    [0.54, 0.67],
    [0.36, 0.794],
  ],
  champagne: [
    [1, 0.42],
    [0.97, 0.51],
    [0.84, 0.61],
    [0.53, 0.71],
    [0.33, 0.78],
  ],
  sake: [
    [1, 0.54],
    [0.96, 0.59],
    [0.7, 0.665],
    [0.4, 0.72],
  ],
};

export function outline(shape: Profile) {
  if (shape === 'glen' || shape === 'armagnac') {
    return Array.from(atob(existing[shape].profile), (v, j) => [v.charCodeAt(0) / 254, j / 40]);
  }
  const r = shape === 'decanter' || shape === 'porcelain' ? 0.46 : 0.38;
  return [
    [0.91, 0],
    [0.98, 0.012],
    [1, 0.038],
    ...shapes[shape],
    [0.34, 0.83],
    [0.34, 0.883],
    [r, 0.89],
    [r, 0.918],
    [r * 0.955, 0.92],
    [r * 0.955, 0.982],
    [r * 0.9, 0.995],
    [r * 0.79, 1],
  ];
}

export function vessel(shape: Profile, low: boolean) {
  const points = [[0, 0], ...outline(shape), [0, 1]].map(([x, y]) => new Vector2(x, y));
  const geometry = new LatheGeometry(points, low ? 20 : 32, -Math.PI);
  const { uv, position } = geometry.attributes;
  for (let j = 0; j < uv.count; j++) {
    const y = position.getY(j);
    uv.setY(j, y);
    if ((shape === 'decanter' || shape === 'square') && y < 0.64) {
      const x = position.getX(j),
        z = position.getZ(j);
      const k = Math.hypot(x, z) / (Math.pow(x ** 6 + z ** 6, 1 / 6) || 1);
      position.setXYZ(j, x * k, y, z * k);
    }
  }
  return geometry;
}

const width = 256,
  height = 384;
export function printBottle(ctx: CanvasRenderingContext2D, b: Bottle, shape: Profile, i: number) {
  const ceramic = shape === 'porcelain';
  const wine = b.category === 'Wine';
  const pale = b.style === 'White';
  const dark = shape === 'glen' ? '#14273f' : ['#502e28', '#172f36', '#293542', '#52201c', '#494125'][i % 5];
  const special = shape === 'glen' || shape === 'armagnac' ? existing[shape] : null;
  const cap =
    special?.cap ??
    (shape === 'champagne'
      ? '#deb96b'
      : pale
        ? '#e2c989'
        : shape === 'sake'
          ? '#bec6d6'
          : ceramic
            ? '#be3625'
            : wine
              ? ['#86293c', '#262632', '#b4523b', '#48202c'][i % 4]
              : dark);
  const liquid = ceramic
    ? '#faf3de'
    : shape === 'sake'
      ? '#244252'
      : pale
        ? '#9b923d'
        : wine || shape === 'champagne'
          ? '#1d271b'
          : shape === 'square'
            ? '#b29461'
            : ['#8e4017', '#ac591b', '#723410', '#a56825'][i % 4];
  const level = height * (1 - (b.status === 'Opened' ? 0.36 : (special?.fill ?? 0.73)));
  const fill = ctx.createLinearGradient(0, 0, 0, height);
  const air = ceramic ? liquid : wine ? '#38402a' : b.name.startsWith('Lagavulin') ? '#42492f' : '#9b805e';
  fill.addColorStop(0, air);
  fill.addColorStop(0.21, air);
  fill.addColorStop(level / height - 0.01, air);
  fill.addColorStop(level / height, liquid);
  fill.addColorStop(0.89, liquid);
  fill.addColorStop(0.95, ceramic ? liquid : wine ? '#32341f' : '#652c0e');
  fill.addColorStop(1, ceramic ? '#bab098' : '#231915');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, width, height);
  if (!ceramic) {
    ctx.fillStyle = '#ffd69291';
    ctx.fillRect(0, level, width, 1.5);
  }
  const seal = height * (special ? 1 - special.closure : wine || shape === 'champagne' ? 0.235 : 0.123);
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, width, seal);
  ctx.fillStyle = '#d8b475';
  for (const y of [7, seal - 7, seal - 3]) ctx.fillRect(0, y, width, 2);
  if (!wine && !ceramic && shape !== 'champagne') {
    ctx.fillStyle = cap;
    ctx.fillRect(0, seal + 4, width, 12);
    ctx.fillStyle = '#d9ae66';
    ctx.fillRect(0, seal + 13, width, 1.5);
  }
  const [bottom, top, angle] = special?.label[0] ?? [0.135, shape === 'flute' ? 0.41 : 0.495, 1.32];
  const w = (width * angle) / Math.PI,
    h = (top - bottom) * height;
  const paper = shape === 'glen' || i % 5 === 3 ? dark : ['#f4e9cd', '#ddc696', '#f5f0df'][i % 3];
  ctx.save();
  ctx.translate(width / 2, (1 - top) * height);
  ctx.fillStyle = paper;
  ctx.fillRect(-w / 2, 0, w, h);
  ctx.strokeStyle = '#b49355';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(4 - w / 2, 4, w - 8, h - 8);
  ctx.fillStyle = cap;
  ctx.fillRect(-w / 2, h - 18, w, 8);
  ctx.textAlign = 'center';
  ctx.fillStyle = paper === dark ? '#f8e8c6' : '#33241c';
  ctx.font = 'bold 10px Georgia';
  ctx.fillText(b.country.toUpperCase(), 0, 20, w - 16);
  ctx.font = 'bold 16px Georgia';
  ctx.fillText(b.name.split(' ').slice(0, 2).join(' '), 0, h * 0.41, w - 15);
  ctx.font = '11px Georgia';
  ctx.fillText(b.name.split(' ').slice(2).join(' '), 0, h * 0.54, w - 17);
  ctx.font = 'italic 15px Georgia';
  ctx.fillText(b.vintage ?? b.style, 0, h * 0.76, w - 16);
  ctx.restore();
  const gloss = ctx.createLinearGradient(0, 0, width, 0);
  for (const [x, c] of [
    [0, '#110e0d99'],
    [0.21, '#00000055'],
    [0.29, '#fff1d979'],
    [0.32, '#00000033'],
    [0.35, '#fff3da20'],
    [0.36, '#fff3dac7'],
    [0.375, '#ffffff06'],
    [0.49, '#ffffff00'],
    [0.61, '#22190935'],
    [0.653, '#fff2d763'],
    [0.67, '#00000029'],
    [0.75, '#ffefd73b'],
    [1, '#000000a1'],
  ] as const)
    gloss.addColorStop(x, c);
  ctx.fillStyle = gloss;
  ctx.fillRect(0, 0, width, height);
}

export function labelAtlas(list: Bottle[], shape: Profile) {
  const cols = Math.min(list.length, 4),
    rows = Math.ceil(list.length / cols);
  const canvas = document.createElement('canvas');
  canvas.width = cols * width;
  canvas.height = rows * height;
  const ctx = canvas.getContext('2d')!;
  list.forEach((b, i) => {
    ctx.setTransform(1, 0, 0, 1, (i % cols) * width, Math.floor(i / cols) * height);
    printBottle(ctx, b, shape, i);
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  return { map, grid: [cols, rows] };
}
