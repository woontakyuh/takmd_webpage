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

// Front print extents (96 units high), paper, ink and primary mark from each
// atlas tile. The low-detail pass needs no image request or WebGL variant.
const labels = [
  [40, 72, '#ede4d9', '#231819', '響'],
  [52, 87, '#a12531', '#fff0d4', 'Glenfarclas'],
  [29, 82, '#1e1b20', '#d7b05e', 'LARK'],
  [68, 89, '#ede1ca', '#6c2e16', 'LAGAVULIN'],
  [42, 65, '#18335a', '#eee8d9', 'GLENDRONACH'],
  [52, 78, '#fbefda', '#502610', 'CASTARÈDE'],
  [41, 76, '#f6eee3', '#221715', '山崎'],
  [43, 81, '#f4dece', '#4b291d', 'BALVENIE'],
  [31, 89, '#ecebf2', '#986222', '22'],
  [30, 92, '#102038', '#ebc787', '釣魚臺'],
  [37, 81, '#dfc8a3', '#7d271d', '大聖'],
  [59, 86, '#f5e4c2', '#46190d', 'REDBREAST'],
  [44, 68, '#19181a', '#f5ecdf', 'BOWMORE'],
  [51, 86, '#f8c7bb', '#59251f', '기원'],
  [42, 75, '#ede8d4', '#382c21', 'Ballantine’s'],
  [72, 85, '#f7ead4', '#693a26', 'LIMITED'],
  [59, 86, '#efe0ba', '#34231b', 'Booker’s'],
  [60, 89, '#211e1c', '#dedbd0', 'Blue Eyed Boy'],
  [34, 81, '#181519', '#d4ad53', 'MARQUÉS'],
  [38, 74, '#eee9df', '#393128', 'PARADUXX'],
  [38, 76, '#f9f0d4', '#986b45', 'ROCAILLES'],
  [37, 80, '#dfdfcf', '#4f3921', 'SALICI'],
  [40, 77, '#fffdee', '#182444', 'TEXTBOOK'],
  [40, 79, '#e8e4dd', '#292642', 'TEXTBOOK'],
  [37, 79, '#f5f4ef', '#3e2623', 'RÈMOLE'],
  [36, 69, '#252433', '#f3edd6', 'EDIZIONE'],
  [40, 68, '#f7f6f2', '#575247', 'CANTEMERLE'],
  [40, 69, '#edebe6', '#715451', 'LA LAGUNE'],
  [51, 80, '#f3eacb', '#553928', 'ST. JEAN'],
  [57, 80, '#eee7cf', '#332318', 'Barolo'],
  [40, 85, '#fff6d5', '#835e30', '청수'],
  [57, 83, '#564f23', '#ffeabf', 'SELAKS'],
  [64, 84, '#fffbea', '#583a28', 'CLOUDY BAY'],
  [60, 90, '#302e33', '#c89e70', 'WIRSCHING'],
  [63, 89, '#c66d1e', '#2e180d', 'RĂDĂCINI'],
  [49, 89, '#151317', '#f7efdf', '久保田'],
] as const;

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
    const tone = (row: number) => 'rgb(' + [0, 1, 2].map((d) => strip.charCodeAt(row * 3 + d)).join(',') + ')';
    const [start, end, paper, ink, mark] = labels[index];
    const height = end - start;
    const seal = profile(b).seal * 96;
    const body = c.createLinearGradient(0, y, 0, y + 96);
    body.addColorStop(0, tone(0));
    body.addColorStop(seal / 96, tone(Math.floor(seal / 4)));
    body.addColorStop(0.35, tone(7));
    body.addColorStop(0.52, tone(Math.max(5, Math.floor(start / 4) - 2)));
    body.addColorStop(0.93, tone(22));
    body.addColorStop(1, tone(23));
    c.fillStyle = body;
    c.fillRect(x, y, 32, 96);
    c.save();
    c.translate(x + 16, y + start);
    c.textAlign = 'center';
    c.fillStyle = paper;
    c.fillRect(-14, 0, 28, height);
    c.strokeStyle = '#be985c';
    c.lineWidth = 0.45;
    c.strokeRect(-13, 1, 26, height - 2);
    if (index === 3) {
      c.beginPath();
      c.ellipse(0, -13, 6, 10, 0, 0, 2 * Math.PI);
      c.fill();
    }
    c.fillStyle = ink;
    c.font = mark.length <= 3 ? 'bold 12px serif' : 'bold 5px Georgia';
    c.fillText(mark, 0, height * 0.55, 23);
    c.font = '3px Georgia';
    c.fillText(b.vintage ?? b.style, 0, height * 0.8, 20);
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
    return { start, end: positions.length / 3, travel: cold ? 0.132 : cz > 0 ? 0.06 : 0.008 };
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
