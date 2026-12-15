import { riverOrigin } from './riverProjection';
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, ShapeUtils, Uint8BufferAttribute, Vector2 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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

  geometry() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('paint', new Uint8BufferAttribute(this.paint, 4));
    geometry.userData.motionCount = this.indices.length;
    geometry.setIndex(this.detail.length ? this.indices.concat(this.detail) : this.indices);
    return geometry;
  }
}

function skyline(phone: boolean, low: boolean) {
  const city = new Batch();
  const colors = [0xe1d8c8, 0xb4c6d3, 0xf3ebe2, 0xc3c8cc, 0xd8d9d3];
  for (const [i, building] of data.buildings.entries()) {
    const [base, height, x, y] = building;
    if (low && height < 30 && i % 3) continue;
    if (phone && height < 16 && (y > 1700 || i % 2)) continue;
    const ring = [];
    for (let j = 2; j < building.length; j += 2) ring.push([building[j], building[j + 1]]);
    const roof = base + height;
    city.fine = height < 40 && i % 4 !== 0;
    city.prism(ring, Math.min(8, base), roof, colors[i % colors.length], 0xf1eadc, facade);
    city.fine = true;
    if (height > 55) city.strip([x, y], ring[1], 6, roof + 5, 0xc6c3bd, 5);
  }
  const district = [0xcac6ba, 0xcdd5d9, 0xe0d9cc, 0xbac5ca];
  for (let block = -2; block < 18; block++) {
    for (let row = 0; row < 9; row++) {
      const id = block * 11 + row + 30;
      if ((low && row > 3 && id % 3) || (phone && row > 5 && id % 2)) continue;
      const offset = 72 + 112 * row;
      const x = 1360 + 104 * block + offset;
      const n = 740 + 110 * block - offset;
      const high = 58 + 82 * scatter(id * 3) + (row > 2 ? 37 : 0);
      city.fine = row > 2 && id % 2 === 0;
      for (let j = 0; j < (phone ? 1 : 2); j++) {
        const east = x + j * 58, north = n + 46 * j;
        city.strip([east - 13, north + 11], [east + 13, north - 11], 22, high, district[id % 4], high - 6, facade);
        if (!phone && row < 3) city.strip([east - 6, north], [east + 6, north], 9, high + 4, 0xbcc0bf, 5);
      }
    }
  }
  city.fine = false;
  for (let i = 0; i < 38; i++) {
    const x = 1470 + 88 * i;
    const n = 2730 + 96 * i;
    city.strip([x, n], [x + 45, n], 24, 130 + 82 * scatter(i), district[i % 4], 210, facade);
  }
  // N Seoul Tower, same summit and deck elevation as the full landscape.
  for (const [base, top, width] of [[236, 365, 19], [361, 384, 53], [384, 473, 7]]) {
    city.strip([-343 - width / 2, 4550], [-343 + width / 2, 4550], width, top, 0xf7e6d7, top - base, top === 384 ? lamp : 0);
  }
  return city.geometry();
}

// Deterministic variation keeps each tree in the same place across lighting changes.
function scatter(seed: number) {
  const value = Math.sin(seed * 136.19) * 43758.5453;
  return value - Math.floor(value);
}

function crown(batch: Batch, x: number, y: number, base: number, r: number, phone: boolean) {
  const seed = scatter(x + y);
  const colors = [0x528053, 0x4b805e, 0x73994c, 0x859e44, 0x367062, 0x94ab54];
  const color = colors[Math.floor(seed * colors.length)];
  const distant = Math.hypot(x - riverOrigin[0], y - riverOrigin[1]) > 1450;
  const count = phone || distant ? 4 : 5;
  const edge = Array.from({ length: count }, (_, i) => {
    const angle = i * 2 * Math.PI / count + seed * 3;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r, base + r * (1.2 + .36 * scatter(i + x))];
  });
  for (let i = 0; i < count; i++) {
    const pair = [edge[i], edge[(i + 1) % count]];
    batch.face([...pair, [x + r * .24, y, base + r * (1.9 + seed * .53)]], color);
    if (!distant && pair[0][0] + pair[1][0] - 2 * x > pair[0][1] + pair[1][1] - 2 * y)
      batch.face([...pair, [x, y, base]], 0x365e40);
  }
  if (!phone && !distant && y < 350) batch.face(edge.map(([e, n]) => [e - r * .56, n, base + .3]), 0x597551);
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
  const count = reduced ? 5 : 7;
  const ring = (i: number, radius: number, height: number) => {
    const angle = 2 * Math.PI * i / count;
    return [radius * Math.cos(angle), radius * Math.sin(angle), height];
  };
  tree.face([[-.13, 0, 0], [.13, 0, 0], [.13, 0, 3], [-.13, 0, 3]], 0x645240);
  for (let i = 0; i < count; i++) {
    const a = ring(i, 2.35, 3.8), b = ring(i + 1, 2.35, 3.8);
    const c = ring(i, 1.7, 5.6), d = ring(i + 1, 1.7, 5.6);
    if (!reduced) tree.face([a, b, [0, 0, 1.4]], 0x315846);
    tree.face([a, b, d, c], 0x52774c);
    if (!reduced) tree.face([c, d, [.25, 0, 6.1]], 0x85a35d);
  }
  if (reduced) tree.face(Array.from({ length: count }, (_, i) => ring(i, 1.7, 5.6)), 0x85a35d);
  else tree.face(Array.from({ length: count }, (_, i) => {
    const [x, y] = ring(i, 2.2, 0);
    return [x - 1, y + .6, .24];
  }), 0x607853);
  const sites = alongPromenade(16, 18.5);
  parkLoop.forEach(([x, y], i) => {
    sites.push([x + 6, y - 6]);
    if (!reduced) sites.push([x - 8, y + 8]);
    if (i > 1 && i < 10) sites.push([x - 18 + scatter(i) * 10, y + 30 + scatter(i + 8) * 12]);
  });
  for (const [i, [, [x, y]]] of data.paths.entries()) {
    if (x > 800 && y > 365 && i % (reduced ? 5 : 3) === 0) sites.push([x - 6, y - 8]);
  }
  const trees = new InstancedMesh(tree.geometry(), material, sites.length);
  const matrix = new Matrix4();
  sites.forEach(([x, y], i) => {
    const size = .75 + scatter(i) * .5;
    trees.setMatrixAt(i, matrix.makeScale(size, .9 + .25 * scatter(i + 4), size).setPosition(x, 6.6, y));
  });
  return trees;
}

export const expressways = [
  [...data.roads[86].slice(0, 9).reverse(), ...data.roads[7].slice(0, 2),
    [1000, 154], [1190, 335], [1248, 572], [1360, 740], [1510, 894],
    [1832, 1260], [2160, 1622], [2488, 1982], [2830, 2380], [3120, 2600],
  ].map(([x, y]) => [x, y, 12]),
  [...data.roads[0]].reverse().concat(data.roads[14]).map(([x, y]) => {
    const distance = Math.abs(x + y * .295 - 592);
    return [x, y, Math.min(27, 12 + Math.max(0, distance - 24) * .09)];
  }),
];

function banks(phone: boolean, low: boolean) {
  const land = new Batch();
  const grid = data.terrain;
  const step = low ? 3 : phone ? 2 : 1;
  const vertex = (i: number, j: number) => {
    const x = i * 100 - 3500, n = j * 100 - 200;
    const approach = n >= 1100 && n <= 1900 && x >= -200 && x <= 500;
    return [x, n, approach ? Math.min(16, grid[j][i]) : grid[j][i]];
  };
  for (let j = 0; j < grid.length - step; j += step) {
    for (let i = 0; i < grid[j].length - step; i += step) {
      const cell = [vertex(i, j), vertex(i + step, j), vertex(i + step, j + step), vertex(i, j + step)];
      if (cell.some(p => p[2] < 0) || cell[0][1] < 400) continue;
      if (cell.some(([x, y]) => x >= 700 && x <= 1600 && y <= x - 240 && y >= x - 790)) continue;
      land.face(cell, cell[0][2] > 85 ? 0x5c826e : 0x91a181);
    }
  }
  riverWalk(land);
  for (const [side, bank] of shoreline.entries()) {
    const limit = side ? 6900 : -2200;
    land.face([...bank, [bank[bank.length - 1][0], limit], [bank[0][0], limit]].map(p => [...p, 6]), side ? 0x92af73 : 0x91a67d);
    for (let i = 1; i < bank.length; i++) {
      if (!side && i > walkStart && i < walkStart + promenade.length) continue;
      const a = bank[i - 1], b = bank[i];
      land.strip(a, b, 12, 8, 0xe5d4b2, 9);
      if (a[0] < -2700 || a[0] > 2650) continue;
      const segment = !side && i > walkStart ? i - promenade.length + walkEnd - walkStart + 1 : i;
      const count = Math.floor(Math.hypot(a[0] - b[0], a[1] - b[1]) / (low ? 34 : phone ? 27 : 15));
      for (let n = 0; n < count; n++) {
        const seed = segment * 181 + n;
        const t = (n + scatter(seed)) / count;
        const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        const offset = side ? 1 : -1;
        if (Math.abs(x + y * .295 - 592) < 28) continue;
        land.fine = n % 2 === 1;
        crown(land, x, y + offset * (12 + scatter(seed + 1) * 24), 6, 4 + scatter(seed + 2) * 7, phone);
        land.fine = true;
        if (scatter(seed + 3) < .55) crown(land, x + 7, y + offset * (35 + scatter(seed + 4) * 52), 6, 6 + scatter(seed + 5) * 8, phone);
        land.fine = false;
        if (n % 3 === 0) land.face([[x, y, 10], [x + 3, y, 10], [x + 3, y, 13], [x, y, 13]], 0xffcc85, lamp);
      }
    }
  }
  for (const { kind, p } of data.park) {
    if (kind === 'island') land.prism(p, -1, 6, 0x64855a, 0xa8b663);
    else if (kind === 'pier') land.prism(p, 2, 6, 0xbfa982, 0xf6e6c9);
    else if (kind === 'building') land.prism(p, 6, 14, 0xc99f82, 0xebe0d3, facade);
    else land.face(p.map(v => [...v, 6.4]), kind === 'lawn' ? 0xb1c778 : kind === 'parking' ? 0x737979 : 0xc69a73);
  }
  for (const road of [...data.roads, ...data.streets]) {
    if (road === data.roads[0] || road === data.roads[14]) continue;
    for (let i = 1; i < road.length; i++) {
      if (road[i][1] > 700 && road[i][1] < 2200) land.strip(road[i - 1], road[i], 13, 18, 0x737b80);
    }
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
  for (const [i, [a, b]] of data.paths.entries()) {
    land.strip(a, b, 4, 7, 0xdec9a7);
    if (i % 6 === 0) land.strip(a, [a[0] + 2, a[1]], 2, 10, 0xffc977, 2, lamp);
    if (b[0] > 800 && b[1] > 365) continue;
    if (i % (phone ? 5 : 2) === 0 && b[0] > 120 && Math.abs(b[0] + b[1] * .295 - 592) > 25)
      crown(land, b[0] - 6, b[1] - 8, 6, 4 + scatter(i) * 5, phone);
  }
  for (let row = 0; row < (low ? 3 : 7); row++) {
    const d = row * 112 + 22;
    land.strip([1100 + d, 465 - d], [3190 + d, 2680 - d], 16, 8, 0x737b80);
  }
  for (let i = 0; i < 20; i++) {
    const x = 1204 + i * 104, n = 566 + i * 110;
    land.strip([x, n], [x + 960, n - 960], 9, 8, 0x96978a);
    land.strip([x + 108, n - 54], [x + 111, n - 54], 3, 17, 0xffcc85, 4, lamp);
  }
  const hill = (i: number) => {
    const a = i * .033;
    return [1090 + 4050 * Math.cos(a), 315 + 4050 * Math.sin(a),
      190 + 49 * Math.cos(12 * a) + 44 * Math.sin(6 * a) + scatter(i) * 35];
  };
  for (let i = -48; i < 45; i++) {
    const a = hill(i), b = hill(i + 1);
    land.face([[a[0], a[1], -90], a, b, [b[0], b[1], -90]], 0x63838a);
  }
  // Low distant ridges behind the western edge of the terrain tile.
  for (let n = -4200; n < 6500; n += 115) {
    const ridge = (y: number) => [-3900, y, Math.min(1, (6550 - y) / 2100)
      * (185 + 47 * Math.cos(y / 420) + 26 * Math.sin(y / 166) + scatter(y) * 35)];
    land.face([[-3900, n, -20], ridge(n), ridge(n + 115), [-3900, n + 115, -20]], 0x62868b);
  }
  return land.geometry();
}

export const bridgeLength = Math.hypot(445, 1510);
const at = (s: number, side = 0) => [611 + (1510 * side - 445 * s) / bridgeLength, -65 + (1510 * s + 445 * side) / bridgeLength];
export { at as bridgePoint };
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

function bridge() {
  const deck = new Batch();
  const length = bridgeLength;
  deck.strip(at(0), at(length), 32, 21, 0x6b7280, 4);
  deck.strip(at(0), at(length), 1.4, 21.3, 0xffdc94);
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
    deck.strip(at(0, side * 16), at(length, side * 16), 2, 22, 0xffba67, 3, lamp);
    for (const s of stations) {
      deck.strip(at(s - 2, side * 11), at(s + 2, side * 11), 5, 17, 0xced0c8, 18);
    }
  }
  const dongjak = (t: number) => [-1019.9 + 230.5 * t, -445.3 + 929.5 * t];
  deck.strip(dongjak(0), dongjak(1), 41, 24, 0x618baa, 7);
  for (let i = 0; i < 14; i++) {
    const a = dongjak(i / 13), b = dongjak((i + 1) / 13);
    deck.strip(a, dongjak((i + .11) / 13), 27, 20, 0xb8bab8, 21);
    if (i === 13) break;
    const arch = (t: number, offset: number) => [...dongjak((i + t) / 13), 24 + 50 * t * (1 - t) + offset];
    for (let j = 0; j < 6; j++) {
      const u = j / 6, v = (j + 1) / 6;
      deck.face([arch(u, 0), arch(v, 0), arch(v, 3), arch(u, 3)], 0x5097cc, lamp);
    }
    deck.strip(a, b, 3, 26, 0xffc589, 3, lamp);
  }
  return deck.geometry();
}

function islands() {
  const batch = new Batch();
  batch.strip([268, 270], [276, 210], 7, 5, 0xf4e2bf, 2);
  batch.strip([290, 272], [350, 266], 7, 5, 0xf4e2bf, 2);
  for (const [i, ring] of data.islands.entries()) {
    batch.prism(ring, -1, 5, 0x516372, 0xede5d7);
    const cx = ring.reduce((sum, p) => sum + p[0], 0) / ring.length;
    const cy = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
    const floor = (r: number) => ring.map(([x, y]) => [cx + (x - cx) * r, cy + (y - cy) * r]);
    for (let j = 0; j < [3, 4, 2][i]; j++) {
      const top = 12 + j * 7;
      batch.prism(floor(.72 + j * .04), top - 7, top, [0x50aecb, 0xab8ccc, 0x5bc6be][i], 0xe2eced, glazing);
      batch.prism(floor(.78 + j * .04), top, top + 1.3, 0xf2e8cc);
    }
  }
  return batch.geometry();
}

export function createDiorama(phone: boolean, low = false, prepareWindow = false) {
  function scalable(build: typeof banks) {
    const base = build(phone, low);
    if (!phone || !prepareWindow) return base;
    const detail = build(false, false);
    const combined = mergeGeometries([base, detail])!;
    combined.userData.motionCount = base.userData.motionCount;
    combined.userData.roomCount = base.getIndex()!.count;
    combined.setDrawRange(0, combined.userData.roomCount);
    return combined;
  }
  const river = new Batch();
  river.face(shoreline.flat().map(p => [...p, 0]), 0x4d93aa, water);
  return {
    'Han water': river.geometry(),
    'Riverbanks': scalable(banks),
    'Seoul skyline': scalable(skyline),
    'Banpo and Jamsu': bridge(),
    'Sebitseom': islands(),
  };
}

export function setDioramaMotion(batches: ReturnType<typeof createDiorama>, moving: boolean, windowView = false) {
  for (const geometry of [batches.Riverbanks, batches['Seoul skyline']]) {
    const { roomCount, motionCount } = geometry.userData;
    if (windowView) geometry.setDrawRange(roomCount ?? 0, Infinity);
    else geometry.setDrawRange(0, moving ? motionCount : roomCount ?? Infinity);
  }
}
