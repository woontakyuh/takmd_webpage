import { orderedSectors } from './riverSectors';
import { riverOrigin } from './riverProjection';
import { InterleavedBuffer, InterleavedBufferAttribute, BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, ShapeUtils, Uint8BufferAttribute, Vector2 } from 'three';
import { crossings } from './HanCrossings';
import type { Material } from 'three';
import data from './banpo-diorama.json';
import { JAMSU, jamsuHeight } from './BanpoJamsu';

type Point = readonly number[];
type Ring = readonly Point[];
const facade = 1, lamp = 2, glazing = 3, water = 4;

// Local coordinates follow the source database (east, north) with elevation in Y.
class Batch {
  constructor(private readonly local = false) {}
  private readonly xyz: number[] = [];
  private readonly paint: number[] = [];
  private readonly indices: number[] = [];
  private readonly detail: number[] = [];
  fine = false;

  face(points: Ring, color: number, kind = 0) {
    const first = this.xyz.length / 3;
    const indices = this.fine ? this.detail : this.indices;
    for (const [east, north, up] of points) {
      this.xyz.push(east, up, north);
      this.paint.push(color >> 16, (color >> 8) & 255, color & 255, kind);
    }
    if (points.length <= 4) {
      indices.push(first, first + 1, first + 2);
      if (points.length === 4) indices.push(first, first + 2, first + 3);
    } else {
      const outline = points.map(([x, y]) => new Vector2(x, y));
      for (const [a, b, c] of ShapeUtils.triangulateShape(outline, [])) indices.push(first + a, first + b, first + c);
    }
  }

  prism(ring: Ring, low: number, high: number, color: number, roof = color, kind = 0) {
    const top = ring.map(([x, y]) => [x, y, high]);
    this.face(top, roof, kind === lamp ? lamp : 0);
    const winding = Math.sign(ring.reduce((area, [x, y], i) => {
      const [u, v] = ring[(i + 1) % ring.length];
      return area + x * v - y * u;
    }, 0));
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      const [x, y] = ring[i], dx = ring[j][0] - x, dy = ring[j][1] - y;
      if (!this.local && winding * (dx * (riverOrigin[1] - y) - dy * (riverOrigin[0] - x)) > 12 * Math.hypot(dx, dy)) continue;
      this.face([[...ring[i], low], [...ring[j], low], top[j], top[i]], color, kind);
    }
  }

  strip(a: Point, b: Point, width: number, high: number, color: number, thickness = 0, kind = 0) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    if (!length) return;
    const shift = (p: Point, sign: number) => [p[0] + dy * sign / length, p[1] - dx * sign / length];
    const r = width / 2;
    const ring = [shift(a, r), shift(b, r), shift(b, -r), shift(a, -r)];
    if (thickness) this.prism(ring, high - thickness, high, color, color, kind);
    else this.face(ring.map(p => [...p, high]), color, kind);
  }

  upload(splitTrim = false) {
    const geometry = new BufferGeometry();
    const count = this.indices.length + this.detail.length;
    const values = new Float32Array(count * 7);
    let offset = 0;
    // A single interleaved upload can serve two independently culled ranges.
    // Keep the actual building shells and streets in the moving view.
    const trim = splitTrim && this.detail.length && this.indices.length
      ? orderedSectors(this.xyz, [this.detail]) : [];
    const sectors = orderedSectors(this.xyz, trim.length ? [this.indices] : [this.indices, this.detail]);
    const boundary = sectors.length;
    for (const range of trim) {
      range.first += this.indices.length;
      range.end += this.indices.length;
      sectors.push(range);
    }
    for (const sector of sectors) for (const i of sector.indices) {
      for (let j = 0; j < 3; j++) values[offset++] = this.xyz[3 * i + j];
      for (let j = 0; j < 4; j++) values[offset++] = this.paint[4 * i + j];
    }
    const ranges = sectors.map(({ bounds, first, end }) => ({ bounds, first, end }));
    geometry.userData.ranges = ranges;
    if (trim.length) geometry.userData.trimStart = boundary;
    const buffer = new InterleavedBuffer(values, 7);
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('paint', new InterleavedBufferAttribute(buffer, 4, 3));
    return geometry;
  }

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('paint', new Uint8BufferAttribute(this.paint, 4));
    geometry.userData.motionCount = this.indices.length;
    geometry.setIndex(this.detail.length ? this.indices.concat(this.detail) : this.indices);
    return geometry;
  }
}

function addBuilding(city: Batch, building: number[], pass: 'shell' | 'detail' | 'full' = 'full') {
  const [style, base, decimetres, x, y] = building;
  const height = decimetres / 10, roof = base + height;
  const ring: number[][] = [];
  for (let j = 3; j < building.length; j += 2) ring.push([building[j], building[j + 1]]);
  const seed = scatter(x + 3 * y);
  const near = Math.hypot(x - riverOrigin[0], y - riverOrigin[1]) < 1850;
  const walls = style === 3 ? [0x7f9ca8, 0x859ca7, 0x6b8997] : near ? [0xe5d6ba, 0xcaa994, 0xcac8bf, 0xe9e4da, 0x98a9ab, 0xc1b29f] : [0xe1d9cc, 0xc7ced0, 0xd6d8d8, 0xe0dad0, 0xb7c2c7];
  const color = !near && style === 2 ? 0xe5daca : walls[Math.floor(seed * walls.length)];
  const cap = style === 3 ? 0x8b9ea3 : seed > .65 ? 0x93b3a6 : 0xc8c8bf;
  if (pass !== 'shell' && Math.hypot(x - riverOrigin[0], y - riverOrigin[1]) < 4700) {
    const shadow = ring.map(([a, b]) => [a - height * .22, b + height * .14, 6.8]);
    city.face(shadow, 0x707d76);
  }
  if (pass !== 'detail') city.prism(ring, 5, roof, color, cap, style === 3 ? 7 : style === 2 ? 6 : style === 1 ? 5 : facade);
  if (pass === 'shell' || (!near && style < 2 && height < 55)) return;
  const u = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const v = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  city.fine = true;
  city.strip([u - 4, v], [u + 4, v], 6, roof + 3.2, 0xc1c6c6, 3.3);
  if (near) {
    city.strip([u - 3, v + 1], [u + 1, v + 1], 2, roof + 4.1, 0x65777a, .95);
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], b = ring[(j + 1) % ring.length];
      if (Math.hypot(a[0]-b[0], a[1]-b[1]) < 8) continue;
      city.strip(a, b, .58, roof + .79, 0xe6dfd4, .86);
      if (height > 17) city.strip(a, b, .95, base + 4.4, 0x82776b, .83);
    }
  }
  if (style === 2 || (style === 1 && (near || height > 55))) {
    for (let j = 0; j < ring.length; j++) {
      const a = ring[j], b = ring[(j + 1) % ring.length];
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (length < 21) continue;
      city.strip(a, b, 1.8, roof + .8, 0xefece1, 1.2);
      for (let k = 8; k < length - 4; k += 15) {
        const point = (s: number) => [a[0] + (b[0] - a[0]) * s / length, a[1] + (b[1] - a[1]) * s / length];
        city.strip(point(k), point(k + 2), 2.7, roof + 1, 0xc3beb2, height, 5);
      }
    }
  }
  city.fine = false;
}

const shellBuildings = data.buildings.map(values => {
  const row = values.slice();
  for (let i = 5; i < row.length; i++) row[i] += row[i - 2];
  return row;
});

function skyline() {
  const city = new Batch();
  for (const building of shellBuildings) {
    city.fine = building[2] < 360;
    addBuilding(city, building, 'shell');
  }
  city.fine = false;
  const tower = (base: number, top: number, diameter: number, color: number, kind = 0) => {
    const ring = Array.from({ length: 12 }, (_, i) => [-343 + diameter * .5 * Math.cos(i * Math.PI / 6),
      4550 + diameter * .5 * Math.sin(i * Math.PI / 6)]);
    city.prism(ring, base, top, color, color, kind);
  };
  tower(225, 367, 16, 0xe6eceb);
  tower(362, 385, 38, 0x84969a, 7);
  for (const z of [362, 369, 376, 384]) tower(z, z + 2.5, 43, 0xffe6af, lamp);
  tower(385, 473, 5, 0xf2e5d9);
  for (let z = 400; z <= 470; z += 14) tower(z, Math.min(473, z + 4), 6, 0xfb5846, lamp);
  return city.geometry();
}

// Deterministic surface variation across lighting changes.
function scatter(seed: number) {
  const value = Math.sin(seed * 136.19) * 43758.5453;
  return value - Math.floor(value);
}

const southBank = data.banks[0];
const walkStart = southBank.findIndex(([x]) => x <= 1600);
const walkEnd = southBank.findIndex(([x]) => x < 740);
const promenade = southBank.slice(walkStart, walkEnd + 1).flatMap(([x, y], i, points) => {
  if (!i || i === points.length - 1) return [[x, y]];
  const [ax, ay] = points[i - 1], [bx, by] = points[i + 1];
  return [0, .5].map(t => [x + ((ax - x) * (1 - t) ** 2 + (bx - x) * t * t) / 2,
    y + ((ay - y) * (1 - t) ** 2 + (by - y) * t * t) / 2]);
});
const shoreline = [
  [...southBank.slice(0, walkStart), ...promenade, ...southBank.slice(walkEnd + 1)],
  data.banks[1],
];
const walkEdge = promenade.map(([x, y], i) => {
  const a = promenade[Math.max(0, i - 1)], b = promenade[Math.min(promenade.length - 1, i + 1)];
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  return (inset: number, up = 6.6) => [x - dy * inset / length, y + dx * inset / length, up];
});

function alongPromenade(spacing: number, inset: number) {
  const points: number[][] = [];
  let next = spacing / 2;
  for (let i = 1; i < walkEdge.length; i++) {
    const [x, y] = walkEdge[i - 1](inset), [u, v] = walkEdge[i](inset);
    const length = Math.hypot(u - x, v - y);
    for (; next < length; next += spacing) points.push([x + (u - x) * next / length, y + (v - y) * next / length]);
    next -= length;
  }
  return points;
}

const parkLoop = [[1132, 580], [1163, 627], [1175, 651], [1185, 682], [1196, 702], [1214, 717],
  [1242, 731], [1278, 744], [1311, 761], [1335, 783], [1377, 839], [1418, 900], [1458, 952], [1472, 982], [1474, 1016]];

function riverWalk(land: Batch) {
  for (let i = 1; i < walkEdge.length; i++) {
    const a = walkEdge[i - 1], b = walkEdge[i];
    const band = (left: number, right: number, color: number, bottom = 6.6) =>
      land.face([a(left, bottom), b(left, bottom), b(right), a(right)], color);
    band(-7, 0, 0x928c7b, -.4);
    band(0, 3, 0x9aa17a);
    band(3, 7, 0xe0d1b8);
    band(7, 11, 0x7b9164);
    band(11, 13.1, 0xad7361);
    band(13.1, 13.42, 0xf3d4a3);
    band(13.42, 15.52, 0xad7361);
    band(15.52, 21, 0x869c70);
  }
  for (let i = 1; i < parkLoop.length; i++) land.strip(parkLoop[i - 1], parkLoop[i], 4, 7, 0xdec9a7);
  land.strip(parkLoop[6], [1239, 818], 3, 7, 0xd2c1a4);
  land.strip(parkLoop[3], [1157, 685], 3, 7, 0xd2c1a4);
  for (const [x, y] of alongPromenade(32, 7.8)) {
    land.face([[x - .15, y, 6.6], [x + .15, y, 6.6], [x + .15, y, 11], [x - .15, y, 11]], 0x495150);
    land.strip([x - .55, y], [x + .55, y], 1.1, 11.5, 0xffcd83, .8, lamp);
  }
}

export function createWalkTrees(material: Material, reduced: boolean) {
  const tree = new Batch(true);
  const winter = [11, 0, 1].includes(new Date().getMonth());
  const bark = 0x67594e;
  tree.strip([-.04, 0], [.04, 0], .17, 2.65, bark, 2.65);
  const count = reduced ? 5 : 8;
  for (let i = 0; i < count; i++) {
    const a = i * 2 * Math.PI / count;
    const branch = (r: number, z: number, angle = a) => [r * Math.cos(angle), r * Math.sin(angle), z];
    const h = 3.2 + .95 * scatter(i);
    tree.face([[0,0,1.35], [0,0,1.68], branch(1.68, h)], bark);
    tree.face([branch(.74,h-.8), branch(.84,h-.65), branch(1.95, h-.18, a+.48)], bark);
    const r = winter ? .36 : .95;
    const crown = [branch(1-r,h), branch(1.18,h-.38,a-.6*r), branch(1.18+r,h-.18), branch(1.2,h+.12,a+.6*r)];
    for (let j = 0; j < 4; j++) tree.face([crown[j], crown[(j+1)%4], branch(1,h+r*.62)],
      winter ? (i%2 ? 0x877564 : 0x705e51) : (i%2 ? 0x647650 : 0x4d6648));
  }
  const trees = new InstancedMesh(tree.geometry(), material, data.trees.length);
  const matrix = new Matrix4();
  data.trees.forEach(([x, y, base], i) => {
    const size = .8 + scatter(i) * .34;
    trees.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, base, y));
  });
  return trees;
}

export const expressways = data.highways.map((line, side) => line.map(([x, y]) => {
  const approach = Math.abs(x + y * .295 - 592);
  return [x, y, side ? Math.min(22, 12 + Math.max(0, approach - 32) * .05) : 12];
}));

function mountains(land: Batch) {
  data.ridges.forEach((band, layer) => {
    const peak = (i: number, fraction: number) => {
      const [range, height] = band[i % band.length];
      const angle = i * 2 * Math.PI / band.length;
      return [riverOrigin[0] + range * 10 * Math.sin(angle), riverOrigin[1] + range * 10 * Math.cos(angle),
        height * fraction - (1 - fraction) * 20];
    };
    for (let i = 0; i < band.length; i++) {
      land.face([peak(i, 0), peak(i + 1, 0), peak(i + 1, 1), peak(i, 1)], layer ? 0x6c8799 : 0x597d74, layer ? 10 : 8);
    }
  });
}

function banks() {
  const land = new Batch();
  const grid = data.terrain;
  const step = 1;
  const vertex = (i: number, j: number) => {
    const x = i * 200 - 3500, n = j * 200 - 200;
    const approach = n >= 1100 && n <= 1900 && x >= -200 && x <= 500;
    return [x, n, approach ? Math.min(16, grid[j][i]) : grid[j][i]];
  };
  for (let j = 0; j < grid.length - step; j += step) {
    for (let i = 0; i < grid[j].length - step; i += step) {
      const cell = [vertex(i, j), vertex(i + step, j), vertex(i + step, j + step), vertex(i, j + step)];
      if (cell.some(p => p[2] < 0) || cell[0][1] < 400) continue;
      if (cell.some(([x, y]) => x >= 700 && x <= 1600 && y <= x - 240 && y >= x - 790)) continue;
      land.face(cell, 0x919e94, 9);
    }
  }
  mountains(land);
  riverWalk(land);
  for (const ring of data.islands) land.prism(ring, -1, 9, 0x7a846a, 0x839967);
  for (const [side, bank] of shoreline.entries()) {
    const limit = side ? 23000 : -21500;
    land.face([...bank, [bank[bank.length - 1][0], limit], [bank[0][0], limit]].map(p => [...p, 6]), 0xa4ab9f, 9);
    for (let i = 1; i < bank.length; i++) {
      if (!side && i > walkStart && i < walkStart + promenade.length) continue;
      const a = bank[i - 1], b = bank[i];
      const reach = Math.hypot(a[0] - riverOrigin[0], a[1] - riverOrigin[1]);
      const inset = side ? 1 : -1;
      const slope = (p: Point, d: number, z: number) => [p[0], p[1] + inset * d, z];
      land.face([slope(a, -3, -.2), slope(b, -3, -.2), slope(b, 1, 7), slope(a, 1, 7)], 0xa8a493);
      land.face([slope(a, 1, 7), slope(b, 1, 7), slope(b, 54, 6.4), slope(a, 54, 6.4)], 0x819660);
      if (reach > 4700) continue;
      land.strip(slope(a, 6, 7), slope(b, 6, 7), 5, 7.6, 0xe6d9c0);
      land.fine = true;
      land.strip(slope(a, 14, 7), slope(b, 14, 7), 4, 7.6, 0xb47764);
      land.fine = false;
    }
  }
  for (const { kind, p } of data.park) {
    if (kind === 'island') land.prism(p, -1, 6, 0x64855a, 0xa8b663);
    else if (kind === 'pier') land.prism(p, 2, 6, 0xbfa982, 0xf6e6c9);
    else if (kind === 'building') land.prism(p, 6, 14, 0xc99f82, 0xebe0d3, facade);
    else land.face(p.map(v => [...v, 6.4]), kind === 'lawn' ? 0xb1c778 : kind === 'parking' ? 0x737979 : 0xc69a73);
  }
  for (const road of expressways) {
    const edge = road.map(([x, y, height], i) => {
      const a = road[Math.max(0, i - 1)], b = road[Math.min(i + 1, road.length - 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], norm = Math.hypot(dx, dy);
      return (side: number, up = height) => [x + side * dy / norm, y - side * dx / norm, up];
    });
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1], b = edge[i];
      land.face([a(-9), a(9), b(9), b(-9)], 0x676d75);
      for (const side of [-9, 9]) land.face([a(side), b(side), b(side, 6), a(side, 6)], 0x96978a);
    }
  }
  land.fine = true;
  for (const path of data.paths) {
    for (let i = 1; i < path.length; i++) land.strip(path[i - 1], path[i], 3, 7, 0xdec9a7);
  }
  land.fine = false;
  return land.geometry();
}

export const bridgeLength = Math.hypot(445, 1510);
export const banpoSpine = [[0, 611, -65], [62, 593.5, -5.5], [107, 584, 38],
  [1110, 226, 975], [1237, 196, 1099], [bridgeLength, 166, 1445]];
export function bridgePoint(station: number, side = 0) {
  let i = 1;
  while (i + 1 < banpoSpine.length && station > banpoSpine[i][0]) i++;
  const [s, x, y] = banpoSpine[i - 1], [end, u, v] = banpoSpine[i];
  const t = (station - s) / (end - s);
  const length = Math.hypot(u - x, v - y);
  return [x + (u - x) * t + (v - y) * side / length, y + (v - y) * t - (u - x) * side / length];
}
const at = bridgePoint;
const stations = Array.from({ length: Math.ceil((bridgeLength - 75) / 30) }, (_, i) => 45 + 30 * i);

export function createBridgeLights(material: Material) {
  const fixture = new Batch(true);
  fixture.strip([0, 0], [0, .68], .68, 29, 0x576879, 8);
  fixture.strip([0, -1], [0, 1], 2, 29.5, 0xffedb8, 1.7, lamp);
  const lights = new InstancedMesh(fixture.geometry(), material, stations.length * 2);
  const matrix = new Matrix4().makeRotationY(Math.atan2(-445, 1510));
  let index = 0;
  for (const station of stations) {
    for (const side of [-13, 13]) {
      const [east, north] = at(station, side);
      lights.setMatrixAt(index++, matrix.setPosition(east, 0, north));
    }
  }
  return lights;
}

export function crossingHeight(name: string) {
  return name === 'Dongjak' ? 24 : name === 'Hannam' ? 25 : name === 'Dongho' ? 26 : name === 'Cheongdam' ? 32 : 23;
}

function crossing(deck: Batch, route: typeof crossings[number], detail: boolean) {
  const { from: [x, y], to: [u, v], name, kind } = route;
  const length = Math.hypot(u - x, v - y);
  const dx = (u - x) / length, dy = (v - y) / length;
  const z = crossingHeight(name);
  const p = (s: number, side = 0, up = 0) => [x + dx * s + dy * side, y + dy * s - dx * side, z + up];
  const beam = (a: Point, b: Point, width: number, color: number, lit = false) => {
    const slope = (b[2] - a[2]) / Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
    const radius = width / 2 / Math.hypot(1, slope);
    const edge = (point: Point, sign: number) => [point[0] - dx * sign * radius * slope,
      point[1] - dy * sign * radius * slope, point[2] + sign * radius];
    deck.face([edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1)], color, lit ? lamp : 0);
  };
  const pier = (s: number, side: number, width: number) => {
    deck.strip(p(s - 2.4, side), p(s + 2.4, side), width, z - 2, 0xb8b8b2, z);
    if (detail) deck.strip(p(s - 3, side), p(s + 3, side), width + 6, z - 1, 0xd2cfc3, 3);
  };
  const near = Math.hypot(x - riverOrigin[0], y - riverOrigin[1]) < 5400;
  const rail = kind === 'rail' || kind === 'railbeam';
  const wide = kind === 'twin';
  const width = wide ? 51.2 : name === 'Dongjak' ? 36 : name === 'Dongho' ? 35 : kind === 'rail' ? 55 : rail ? 23 : 30;
  const steel = name === 'Dongjak' ? 0x579cc3 : kind === 'truss' ? 0xd67b46 : kind === 'under' ? 0x78bed6 :
    kind === 'rail' ? 0x5e8275 : 0xc6c8c5;
  const light = name === 'Dongjak' ? 0x75caff : kind === 'truss' ? 0xff7445 : kind === 'under' ? 0x6fcdff :
    kind === 'arch' ? 0xffdc92 : wide ? 0xffbc63 : 0xffdfac;
  const spans = name === 'Dongjak' ? 13 : wide ? 27 : kind === 'truss' ? 16 : Math.max(3, Math.round(length / (near ? 72 : 115)));
  const bay = length / spans;
  if (!detail) {
    for (const side of wide ? [-13, 13] : [0]) {
      deck.strip(p(0, side), p(length, side), wide ? 24 : width, z, rail ? 0x596977 : 0x687680, 3.4);
      if (near || wide) deck.strip(p(0, side), p(length, side), 1.6, z + .35, 0xe8e0c8);
    }
    if (kind === 'double') deck.strip(p(0), p(length), 19, z - 9, 0x677880, 3);
    if (name !== 'Seogang' && !rail) {
      for (const side of [-1, 1]) beam(p(0, side * width / 2, -1), p(length, side * width / 2, -1), 2.4, light, true);
    }
    if (near) {
      for (let j = 0; j < spans; j++) {
        const s = (j + (wide ? .5 : 0)) * bay;
        if (wide) { pier(s, -13, 9); pier(s, 13, 9); }
        else pier(s, 0, width * .48);
      }
      if (!wide) pier(length, 0, width * .48);
    }
    return;
  }
  if (!near) {
    for (let j = 0; j < spans; j++) {
      const s = (j + .5) * bay;
      deck.face([p(s - 3, 0, -z), p(s + 3, 0, -z), p(s + 3), p(s - 3)], 0xbcc1bf);
    }
  }
  if (wide) for (const side of [-13, 13]) {
    for (const offset of [-8, -2.7, 2.7, 8]) {
      const k = side + offset;
      deck.strip(p(0, k), p(length, k), 1.6, z - 2.8, 0x8b9d9c, 3.5);
    }
    for (let j = 0; j < spans; j++) {
      const s = (j + .5) * bay;
      deck.strip(p(s - 3, side), p(s + 3, side), 20, z - 4, 0xc1beb4, 3);
      beam(p(s - 4, side, -5.5), p(s + 4, side, -5.5), 2.5, 0xffb763, true);
    }
  }
  if (kind === 'arch') {
    const dongjak = name === 'Dongjak';
    const count = dongjak ? 13 : Math.max(1, Math.round(length / (name.startsWith('Hangang') ? 82 : 380)));
    const span = length / count;
    for (const side of [-1, 1]) {
      const margin = side * (dongjak ? 5 : width / 2);
      const n = dongjak ? 10 : 8;
      const rise = dongjak ? 10.5 : Math.min(55, span * .16);
      for (let j = 0; j < count; j++) {
        const arch = (t: number) => p((j + t) * span, margin, 1.2 + 4 * t * (1 - t) * rise);
        for (let i = 0; i < n; i++) {
          const t = i / n;
          beam(arch(t), arch((i + 1) / n), dongjak ? 1.9 : 2.6, light, true);
          if (i && i % 2 === 0) {
            const a = arch(t), b = p((j + t) * span, margin);
            deck.face([a, b, [b[0] + dx, b[1] + dy, b[2]], [a[0] + dx, a[1] + dy, a[2]]], steel);
          }
        }
      }
      if (dongjak) deck.strip(p(0, side * 3), p(length, side * 3), 4.4, z + .5, 0x344559);
    }
  }
  if (kind === 'rail' || kind === 'truss' || kind === 'under') {
    const below = kind === 'under';
    const count = kind === 'truss' ? 8 : spans;
    const step = length / count;
    const offsets = kind === 'rail' ? [-22, -7, 7, 22] : [-(below ? 15 : 6), below ? 15 : 6];
    for (const side of offsets) {
      for (let j = 0; j < count; j++) {
        const node = (k: number, top: boolean) => {
          const high = kind === 'truss' ? [4, 10, 16, 10, 4][k] : below ? 7 + Math.abs(k - 2) * 3 : 10;
          return p((j + k / 4) * step, side, (top ? high : 1) * (below ? -1 : 1));
        };
        for (let i = 0; i < 4; i++) {
          beam(node(i, true), node(i + 1, true), 2.3, rail ? steel : light, !rail);
          beam(node(i, i % 2 === 0), node(i + 1, i % 2 === 1), 1.6, steel);
        }
      }
    }
  }
  if (kind === 'cable') {
    const s = length / 2;
    deck.strip(p(s - 6), p(s + 6), 10, z + 88, 0xf4eee4, 88);
    for (let i = -9; i <= 9; i++) if (i) beam(p(s, 0, 86), p(s + i * 22), 1.4, light, true);
  }
  if (near && !rail) for (let s = 12; s < length; s += 36) {
    for (const k of [-width / 2, width / 2]) {
      const a = p(s, k);
      deck.face([a, p(s + .5, k), p(s + .5, k, 7), p(s, k, 7)], 0x656b6d);
      deck.strip(p(s - 1.1, k), p(s + 1.1, k), 2, z + 7, 0xffdd9b, 1.5, lamp);
    }
  }
}

export function riverStructures(part?: 'crossings' | 'banpo') {
  const deck = new Batch();
  if (part !== 'banpo') for (const route of crossings) crossing(deck, route, true);
  if (part === 'crossings') return deck.upload();
  for (const side of [-1, 1]) {
    const edge = (s: number, offset: number, h: number) => [...at(s, side * offset), h];
    for (let s = 300; s < 1170; s += 5) {
      const i = Math.floor((s - 300) / 48) % 7;
      const color = [0x74bbff, 0x9490ff, 0xf584bb, 0xffb988, 0xffe695, 0x73dcbe, 0x70cafa][i];
      deck.face([edge(s, 16.2, 18.7), edge(s + 4.6, 16.2, 18.7), edge(s + 4.6, 16.2, 20), edge(s, 16.2, 20)], color, lamp);
      deck.strip(at(s, side * 15.8), at(s, side * 17.4), .7, 19.6, 0x78949c, .8);
    }
    for (let s = 45; s < bridgeLength - 22; s += 30) {
      deck.strip(at(s - 2, side * 8), at(s + 2, side * 8), 13, 17.6, 0xb8b7b1, 2.1);
      deck.face([edge(s - 1.9, 13.6, 3), edge(s + 1.9, 13.6, 3), edge(s + 1.9, 13.6, 16), edge(s - 1.9, 13.6, 16)], 0x88c9e9, lamp);
    }
    for (let i = 0; i < JAMSU.length; i += 15) {
      const rail = (t: number, h: number) => edge(JAMSU.southStation + t, JAMSU.width / 2, jamsuHeight(t) + h);
      deck.face([rail(i, 0), rail(i + 15, 0), rail(i + 15, 1.2), rail(i, 1.2)], 0xe1c399);
    }
  }
  return deck.upload();
}

export function riverPark() {
  const park = new Batch();
  const avenue = (a: Point, b: Point, shift: number, spacing: number, base: number, seed: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length = Math.hypot(dx, dy);
    const center = (s: number, d: number) => [a[0] + (dx * s - dy * d) / length, a[1] + (dy * s + dx * d) / length];
    for (let s = spacing / 2; s < length; s += spacing) {
      const [x, y] = center(s, shift + 4 * scatter(seed + s));
      if (Math.abs(x + y * .37 - 598) < 21) continue;
      if (s < spacing || (s - spacing / 2) % (spacing * 4) === 0) {
        const [e, n] = center(s, shift * .55);
        park.strip([e - 1.15, n], [e + 1.15, n], 2, base + 6, 0xffcf7c, 1.6, lamp);
      }
    }
  };
  for (const [i, line] of shoreline.entries()) {
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1], b = line[j];
      if (Math.abs(a[0]) > 5600 || (!i && j > walkStart && j < walkStart + promenade.length)) continue;
      avenue(a, b, 25, 24, 7, j);
      avenue(a, b, 42, 40, 7, j + 313);
    }
  }
  for (const road of expressways) {
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1], b = road[i];
      if (Math.abs(a[0]) > 7200) continue;
      const h = Math.max(a[2], b[2]);
      park.strip(a, b, 1.3, h + .5, 0xc4b590);
      avenue(a, b, 16, 38, h - 2, i);
    }
  }
  for (const { kind, p } of data.park) {
    if (kind === 'fountain' || kind === 'stage') {
      park.prism(p, 6.3, 8.4, 0xa89985, kind === 'fountain' ? 0x67bcca : 0x908780);
      for (const [x, y] of p) park.strip([x, y], [x + .6, y], .75, 9.5, 0xffce90, 1.3, lamp);
    }
    if (kind === 'court' || kind === 'parking') {
      const [a, b] = p.map((p0, i) => [p0, p[(i + 1) % p.length]])
        .sort(([a, b], [c, d]) => Math.hypot(c[0]-d[0], c[1]-d[1]) - Math.hypot(a[0]-b[0], a[1]-b[1]))[0];
      const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
      const dx = (b[0]-a[0]) / length, dy = (b[1]-a[1]) / length;
      const sign = Math.sign(p.reduce((area, q, i) => area + q[0]*p[(i+1)%p.length][1]-q[1]*p[(i+1)%p.length][0], 0));
      const at = (s: number, t: number) => [a[0]+s*dx-t*dy*sign, a[1]+s*dy+t*dx*sign];
      if (kind === 'court') {
        for (const [i, q] of p.entries()) park.strip(q, p[(i+1)%p.length], .4, 6.9, 0xfff6da);
        park.strip(at(length/2, 0), at(length/2, 15), .35, 7, 0xfff8ef);
      } else for (let j = 6; j < length - 6; j += 3.4) {
        park.strip(at(j, 1), at(j, 6), .22, 7, 0xf4eee7);
        if (scatter(j + a[0]) < .58) park.strip(at(j + 1.6, 1), at(j + 1.6, 5.6), 2.2, 8.4,
          [0x4a5e6a, 0xf0f1ee, 0x9caaa9, 0xb26a51][Math.floor(scatter(j) * 4)], 1.6);
      }
    }
  }
  for (const side of [-1, 1]) {
    const edge = [[507,267],[523,259],[542,256],[558,251],[574,250],[591,253],[608,264],[623,280],[635,296],[647,305]];
    for (let j = 1; j < edge.length; j++) {
      const offset = (p: Point) => [p[0], p[1] + side * 2];
      park.strip(offset(edge[j-1]), offset(edge[j]), 2.5, 8 + side * .45, 0xd1c1a6);
    }
  }
  return park.upload();
}

export function riverFacades(part = 0, total = 1) {
  const city = new Batch();
  // Interleave nearby and distant buildings so a dense block cannot monopolize one frame.
  for (let i = part; i < shellBuildings.length; i += total) addBuilding(city, shellBuildings[i], 'detail');
  return city.upload();
}

export function riverTile(bytes: Uint8Array, splitTrim = false) {
  const batch = new Batch();
  let pos = 0, x = 0, y = 0;
  function take() {
    let n = 0, shift = 0;
    while (pos < bytes.length && shift < 32) {
      const b = bytes[pos++];
      n |= (b & 127) << shift;
      if (!(b & 128)) return (n >>> 1) ^ -(n & 1);
      shift += 7;
    }
    throw Error('Invalid Han River coordinate');
  }
  while (pos < bytes.length) {
    const count = take(), kind = take(), value = take(), elevation = take();
    if (count < 5 || !(count % 2) || count > bytes.length) throw Error('Invalid Han River feature');
    const row = [kind, value, elevation];
    for (let j = 3; j < count; j += 2) row.push(x += take(), y += take());
    if (kind >= 0) addBuilding(batch, row);
    else if (kind === -4) {
      const angle = value % 8 * Math.PI / 8;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const size = Math.floor(value / 64) * 3;
      const point = (s: number) => [x * 5 + s * dx, y * 5 + s * dy];
      const variation = scatter(x + y * 3);
      const roof = Math.max(7, elevation * 4 - 5) + 8 + variation * 15;
      batch.strip(point(-size), point(size), ((value >> 3) % 8) * 5, roof,
        [0xbaafa4, 0xa5b0ac, 0xbfc3c1, 0xbcb8ae][Math.floor(variation * 4)], roof - 4, facade);
    }
    else {
      const street = kind === -2;
      const width = street ? value : value / 10;
      const z = street ? 10 : 7.1;
      for (let j = 5; j < row.length; j += 2) {
        const a = row.slice(j - 2, j), b = row.slice(j, j + 2);
        const close = street && Math.hypot(a[0] - riverOrigin[0], a[1] - riverOrigin[1]) < 2100;
        if (close || street && width >= 10) batch.strip(a, b, width + 10, z - .18, 0xc3bdb1);
        if (close) batch.strip(a, b, width + 1.4, z - .06, 0xebe5d6);
        batch.strip(a, b, width, z, street ? 0x80868a : elevation ? 0xb2806c : 0xdacbae);
        if (street && width >= 7) batch.strip(a, b, .65, z + .4, 0xcac9b7);
        if (street && width >= 10) {
          const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
          if (close) for (let s = 0; s + 4 < d; s += 11) {
            for (const offset of [-width / 4, width / 4]) {
              const mark = (t: number) => [a[0]+(t*dx-dy*offset)/d, a[1]+(t*dy+dx*offset)/d];
              batch.strip(mark(s), mark(s + 4), .38, z + .1, 0xece4cf);
            }
          }
          for (let s = 18; s < d; s += 48) {
            const offset = width * .55 + 2;
            const e = a[0] + (s * dx - dy * offset) / d, n = a[1] + (s * dy + dx * offset) / d;
            batch.strip([e - 1, n], [e + 1, n], 2, z + 10, 0xffca81, 1.6, lamp);
          }
        }
      }
    }
  }
  return batch.upload(splitTrim);
}

function bridge() {
  const deck = new Batch();
  const length = bridgeLength;
  for (let i = 1; i < banpoSpine.length; i++) {
    const a = banpoSpine[i - 1][0], b = banpoSpine[i][0];
    deck.strip(at(a - .9), at(b + .9), 32, 21, 0x596471, 4);
    deck.strip(at(a), at(b), 1.4, 21.3, 0xffdc94);
    for (const side of [-16, 16]) deck.strip(at(a, side), at(b, side), 1.4, 22, 0xffcc83, 1.4, lamp);
  }
  deck.strip(at(length), at(length + 465), 32, 20.5, 0x636b78, 6);
  deck.strip(at(length), at(length + 465), 1.4, 21, 0xe5bf71);
  for (const side of [-1, 1]) {
    deck.strip(at(length + 125), at(length + 185, side * 260), 16, 20, 0x6a717b, 5);
    for (let s = 0; s < length; s += 24) {
      deck.strip(at(s, side * 8), at(s + 10, side * 8), .65, 21.5, 0xf4f3e8);
    }
  }
  for (let s = 0; s < JAMSU.length; s += 15) {
    const point = (station: number, side: number, drop = 0) =>
      [...at(JAMSU.southStation + station, side), jamsuHeight(station) - drop];
    const half = JAMSU.width / 2;
    deck.face([point(s, -half), point(s, half), point(s + 15, half), point(s + 15, -half)], 0xc8c7b8);
    for (const side of [-half, half]) {
      deck.face([point(s, side), point(s + 15, side), point(s + 15, side, JAMSU.deckThickness),
        point(s, side, JAMSU.deckThickness)], 0xa29b91);
    }
  }
  for (const side of [-1, 1]) {
    for (const s of stations) {
      deck.strip(at(s - 2, side * 11), at(s + 2, side * 11), 5, 17, 0xced0c8, 18);
    }
  }
  for (const route of crossings) crossing(deck, route, false);
  return deck.geometry();
}

function islands() {
  // The cutaway also sees the river-facing sides of the pavilions.
  const batch = new Batch(true);
  batch.strip([268, 270], [276, 210], 7, 5, 0xf4e2bf, 2);
  batch.strip([290, 272], [350, 266], 7, 5, 0xf4e2bf, 2);
  for (const [i, ring] of data.sebit.entries()) {
    batch.prism(ring, -1, 5, 0x516372, 0xede5d7);
    const cx = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
    const cy = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
    const floor = (r: number) => ring.map(([x, y]) => [cx + (x - cx) * r, cy + (y - cy) * r]);
    const levels = [3, 4, 2][i];
    const glass = [0x50aecb, 0xab8ccc, 0x5bc6be][i];
    for (let j = 0; j < levels; j++) {
      const top = 12 + j * 7;
      batch.prism(floor(.72 + j * .04), top - 7, top, glass, 0xe2eced, glazing);
      batch.prism(floor(.78 + j * .04), top, top + (j === levels - 1 ? .7 : 1.3), 0xf2e8cc);
    }
    // Keep the roof glazing and perimeter light inside the 1.3 m parapet.
    const roof = 5 + levels * 7 + 1.3;
    batch.face(floor(.70).map(p => [...p, roof - .3]), glass, lamp);
    batch.face(floor(.61).map(p => [...p, roof]), 0x476773, glazing);
  }
  return batch.geometry();
}

export function createDiorama(_phone: boolean, _low = false, _prepareWindow = false) {
  const river = new Batch();
  river.face(shoreline.flat().map(p => [...p, 0]), 0x4d93aa, water);
  return {
    'Han water': river.geometry(),
    'Riverbanks': banks(),
    'Seoul skyline': skyline(),
    'Banpo and Jamsu': bridge(),
    'Sebitseom': islands(),
  };
}

export function setDioramaMotion(batches: ReturnType<typeof createDiorama>, moving: boolean, windowView = false) {
  for (const geometry of [batches.Riverbanks, batches['Seoul skyline']]) {
    geometry.setDrawRange(0, moving && !windowView ? geometry.userData.motionCount : Infinity);
  }
}
