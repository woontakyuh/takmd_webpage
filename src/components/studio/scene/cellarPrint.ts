import { BufferGeometry, CanvasTexture, Float32BufferAttribute, SRGBColorSpace, LinearFilter } from 'three';
import { dimensions, profile, slot, type Bottle } from './cellarLayout';

export const atlasUrl = '/studio/lounge/cellar.webp';
const cols = 6,
  rows = 6;
const profiles = new Map<string, number[]>();
export function outline(b: Bottle) {
  const key = profile(b).radii;
  let path = profiles.get(key);
  if (!path) {
    path = Array.from(atob(key), (c) => c.charCodeAt(0) / 255);
    profiles.set(key, path);
  }
  return path;
}

// Front label bounds in the measured 96-unit bottle portraits. The closed
// cabinet uses the catalogue lettering until the visitor opens either section.
const labels = [
  [42, 72],
  [52, 86],
  [25, 81],
  [67, 88],
  [42, 64],
  [52, 78],
  [40, 76],
  [42, 80],
  [39, 78],
  [29, 82],
  [37, 80],
  [59, 86],
  [44, 66],
  [46, 81],
  [42, 75],
  [72, 88],
  [59, 86],
  [58, 89],
  [34, 81],
  [38, 74],
  [38, 76],
  [37, 80],
  [40, 77],
  [40, 79],
  [37, 79],
  [36, 69],
  [40, 68],
  [40, 69],
  [51, 80],
  [57, 80],
  [40, 85],
  [57, 83],
  [64, 84],
  [60, 90],
  [63, 89],
  [49, 89],
];

export function preview(bottles: Bottle[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 128 * cols;
  canvas.height = 256 * rows;
  const c = canvas.getContext('2d')!;
  c.scale(4, 256 / 96);
  for (const b of bottles) {
    const { index, tones } = profile(b);
    const x = (index % cols) * 32,
      y = Math.floor(index / cols) * 96;
    const strip = atob(tones);
    for (let i = 0; i < 24; i++) {
      c.fillStyle = 'rgb(' + [0, 1, 2].map((d) => strip.charCodeAt(i * 3 + d)).join(',') + ')';
      c.fillRect(x, y + i * 4, 32, 4);
    }
    const [start, end] = labels[index];
    const row = Math.floor((start + end) / 8);
    const ink = strip.charCodeAt(3 * row + 1) > 129 ? '#342118' : '#f6e6c2';
    c.save();
    c.translate(x + 16, y + start);
    c.textAlign = 'center';
    c.fillStyle = ink;
    c.font = 'bold 4px Georgia';
    c.fillText(b.name.split(' ')[0], 0, (end - start) * 0.5, 22);
    c.font = '2.5px Georgia';
    c.fillText(b.vintage ?? b.style, 0, (end - start) * 0.76, 20);
    c.fillStyle = '#d4ae62';
    c.fillRect(-9, 0.3, 18, 0.42);
    c.fillRect(-9, end - start - 0.45, 18, 0.42);
    c.restore();
    const shade = c.createLinearGradient(x, 0, x + 32, 0);
    shade.addColorStop(0, '#100800a0');
    shade.addColorStop(0.2, '#fff7e840');
    shade.addColorStop(0.28, '#ffffff00');
    shade.addColorStop(0.68, '#ffffff00');
    shade.addColorStop(0.85, '#fff8e630');
    shade.addColorStop(1, '#140c06b0');
    c.fillStyle = shade;
    c.fillRect(x, y, 32, 96);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  return map;
}
let download: Promise<HTMLImageElement> | undefined;
export function prints() {
  if (!download) {
    const image = new Image();
    image.src = atlasUrl;
    download = image
      .decode()
      .then(() => image)
      .catch((error) => {
        download = undefined;
        throw error;
      });
  }
  return download;
}
export function applyPrints(map: CanvasTexture, image: HTMLImageElement) {
  if (map.userData.printed) return;
  const c = map.image.getContext('2d')!;
  c.resetTransform();
  c.drawImage(image, 0, 0);
  map.userData.printed = true;
  map.needsUpdate = true;
}

export function portrait(ctx: CanvasRenderingContext2D, bottle: Bottle, image: HTMLImageElement) {
  const { index, w, h } = profile(bottle);
  const path = outline(bottle);
  const scale = Math.min(176 / w, 380 / h);
  const width = w * scale,
    height = h * scale;
  const x = 96 - width / 2,
    y = 192 - height / 2;
  ctx.save();
  ctx.clearRect(0, 0, 192, 384);
  ctx.beginPath();
  for (const sign of [-1, 1]) {
    for (let j = 0; j < path.length; j++) {
      const k = sign < 0 ? j : path.length - 1 - j;
      ctx.lineTo(96 + (sign * path[k] * width) / 2, y + (height * k) / (path.length - 1));
    }
  }
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(
    image,
    (index % cols) * 128 + 1,
    Math.floor(index / cols) * 256 + 1,
    126,
    254,
    x,
    y,
    width,
    height,
  );
  ctx.restore();
}

// One indexed draw per cabinet. Crown, neck, shoulder, body and heel share
// one continuous contour. A square body transitions to a circular closure.
export function makeRack(list: Bottle[], cold: boolean, low: boolean, upright = false) {
  const positions: number[] = [],
    uv: number[] = [],
    triangles: number[] = [];
  const spans = list.map((b, i) => {
    const start = positions.length / 3;
    const { section, depth, index, seal } = profile(b);
    const path = outline(b);
    const [r, h] = dimensions(b);
    const [cx, cy, cz] = upright ? [0, 0, 0] : slot(i, cold);
    const facets = section === 'facets';
    const square = section === 'chamfer' || section === 'flask';
    const segments = facets ? 24 : low ? 24 : 40;
    let previous = -1;
    function ring(y: number, radius: number, t: number, top = false) {
      const offset = positions.length / 3;
      const shoulder = Math.max(0, Math.min(1, (radius - 0.49) * 3.4));
      for (let j = 0; j <= segments; j++) {
        const angle = (2 * Math.PI * j) / segments;
        let x = Math.sin(angle),
          z = Math.cos(angle);
        if (square) {
          const bevel = 1 / Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) / 1.82);
          x *= 1 + (bevel - 1) * shoulder;
          z *= 1 + (bevel - 1) * shoulder;
        }
        const a = x * radius;
        const d = z * radius * (1 + (depth - 1) * shoulder);
        // Local +Y is the neck, +Z the label. Stored wine points exactly
        // along the cabinet's +Z axis with its front print facing +Y.
        if (cold && !upright) positions.push(cx - r * a, cy + r * d, cz + y);
        else positions.push(cx + r * a, cy + y, cz + r * d);
        const u = top ? 0.5 + a * 0.15 : 0.5 + a * 0.482;
        const v = top ? 0.019 + d * 0.02 : Math.max(0.009, Math.min(0.99, t));
        uv.push(((index % cols) + u) / cols, 1 - (Math.floor(index / cols) + v) / rows);
        if (j && previous >= 0) {
          const p = previous + j,
            q = offset + j;
          triangles.push(p - 1, p, q - 1, p, q, q - 1);
        }
      }
      previous = offset;
    }
    const punt = b.category === 'Sparkling' ? 0.026 : cold ? 0.011 : 0.003;
    ring(punt, 0, 1);
    ring(0, path.at(-1)! * 0.84, 1);
    for (let j = path.length - 1; j >= 0; j--) {
      const t = j / (path.length - 1);
      if (j && t >= seal && (j - 1) / (path.length - 1) < seal) {
        ring(h * (1 - t), path[j], t);
        ring(h * (1 - seal), path[j] * 1.04, seal);
        ring(h * (1 - seal) + 0.001, path[j] * 1.04, seal - 0.004);
      } else ring(h * (1 - t), path[j], t);
    }
    ring(h + 0.0004, path[0] * 0.85, 0, true);
    ring(h + 0.0005, 0, 0, true);
    return { start, end: positions.length / 3, travel: cold ? 0.132 : cz > 0 ? 0.082 : 0.032 };
  });
  const geometry = new BufferGeometry();
  const position = new Float32BufferAttribute(positions, 3);
  geometry.setAttribute('position', position);
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.14;
  let current = -1;
  function select(index: number) {
    if (current === index) return;
    for (const i of [current, index]) {
      const span = spans[i];
      if (!span) continue;
      for (let j = span.start; j < span.end; j++)
        position.setZ(j, positions[3 * j + 2] + (i === index ? span.travel : 0));
      position.addUpdateRange(span.start * 3, (span.end - span.start) * 3);
    }
    position.needsUpdate = true;
    current = index;
  }
  return { geometry, spans, select };
}
