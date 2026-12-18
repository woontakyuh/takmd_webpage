// © OpenStreetMap contributors, ODbL 1.0. See public/models/han-river/map/README.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import city from '../public/models/han-river/geography.json';
import infill from '../public/models/han-river/urban-fabric.json';
import park from '../public/models/han-river/park.json';
import streets from '../public/models/han-river/local-streets.json';
import south from '../public/models/han-river/south-bank.json';
import landmarks from '../public/models/han-river/building-identities.json';
import { BANPO_FACADE_SOURCES } from '../src/components/studio/scene/BanpoFacadeSources';
import { crossings } from '../src/components/studio/scene/HanCrossings';
import { riverOrigin } from '../src/components/studio/scene/riverProjection';

type Point = number[];
type Path = Point[];
type Feature<T = Path[][]> = { geometry: { coordinates: T }; properties: Record<string, string> };
const input = resolve(process.argv[2]);
const out = resolve('public/models/han-river/map');
mkdirSync(out, { recursive: true });
const read = <T = Path[][]>(key: string): Feature<T>[] => readFileSync(resolve(input, 'map', key + '.ndjson'), 'utf8').trim().split('\n').map(row => JSON.parse(row));
const [lat, lon] = city.origin, degree = 111320, width = degree * Math.cos(lat * Math.PI / 180);
const [ox, oy, eye] = riverOrigin;
const xy = ([x, y]: Point) => [Math.round((x - lon) * width), Math.round((y - lat) * degree)];
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const round = (p: Point) => p.map(Math.round);

function simplify(path: Path, tolerance: number): Path {
  if (path.length < 3) return path;
  const a = path[0], b = path[path.length - 1];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let best = tolerance, pivot = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const [x, y] = path[i];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    if (d > best) { best = d; pivot = i; }
  }
  return pivot ? [...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1), ...simplify(path.slice(pivot), tolerance)] : [a, b];
}

const tiles = new Map<string, Buffer>();
for (let x = 3490; x <= 3495; x++) for (let y = 1584; y <= 1589; y++) {
  tiles.set(x + '/' + y, await sharp(resolve(input, x + '-' + y + '.png')).removeAlpha().raw().toBuffer());
}
function height(x: number, y: number) {
  const u = (180 + lon + x / width) / 360 * 4096;
  const v = (1 - Math.asinh(Math.tan((lat + y / degree) * Math.PI / 180)) / Math.PI) * 2048;
  const tile = tiles.get(Math.floor(u) + '/' + Math.floor(v));
  if (!tile) throw Error('DEM coverage ' + u + '/' + v);
  const i = (Math.floor(v % 1 * 256) * 256 + Math.floor(u % 1 * 256)) * 3;
  return Math.max(6, tile[i] * 256 + tile[i + 1] - 32773);
}

const ridges = [[3200, 9200], [9200, 20000]].map(([min, max]) =>
  Array.from({ length: 720 }, (_, i) => {
    const angle = i * Math.PI / 360;
    let best = -Infinity, range = 0, peak = 0;
    for (let r = min; r <= max; r += 32) {
      const z = height(ox + r * Math.sin(angle), oy + r * Math.cos(angle));
      const slope = (z - eye) / r;
      if (slope > best) { best = slope; range = r; peak = z; }
    }
    return [Math.round(range / 10), peak];
  }));

const outer: Record<number, Path> = JSON.parse(readFileSync(new URL('./fixtures/han-outer.json', import.meta.url), 'utf8'));
const way = (id: number) => outer[id].map(xy);
const beyond = read('water')[0].geometry.coordinates[0][0].map(xy);
const middle = way(469332612);
const start = middle.findIndex(p => distance(p, beyond[0]) < 2);
const end = middle.findIndex(p => distance(p, beyond[2]) < 2);
if (end <= start || start < 0) throw Error('OSM river seam mismatch');
const east = 17700, west = -17100;
const main = city.banks.map(r => r.map(round));
const southBank = [...beyond.slice(2, beyond.findIndex(p => p[0] > east)).reverse(),
  ...middle.slice(end + 1).filter(p => p[0] > 4000), ...main[0].filter(p => p[1] < 3200),
  ...middle.filter(p => p[0] < -3590), ...way(1339883002), ...way(1339883014), ...way(475427619).filter(p => p[0] >= west)];
const northBank = [...way(414371705).filter(p => p[0] >= west && p[0] < -3380), ...main[1], ...middle.slice(1, start),
  ...beyond.slice(beyond.findLastIndex(p => p[0] > east) + 1).reverse()];
const banks = [southBank, northBank].map(r => {
  const a = r.findIndex(p => Math.abs(p[0]) < 3000), b = r.findLastIndex(p => Math.abs(p[0]) < 3000);
  return [...simplify(r.slice(0, a + 1), 9).slice(0, -1), ...r.slice(a, b), ...simplify(r.slice(b), 9)];
});
const islands = read('islands').flatMap(f => f.geometry.coordinates.map(([r]) => simplify(r.map(xy), 8).slice(0, -1)));
const roads = read<Path>('roads');
function motorway(name: string, startX: number) {
  const lines = roads.filter(r => r.properties.name === name).map(r => r.geometry.coordinates.map(xy))
    .filter(line => line[0][0] < line.at(-1)![0]);
  const result = [...lines.find(line => Math.abs(line[0][0] - startX) < 5)!];
  while (result.at(-1)![0] < 11200) {
    const next = lines.filter(r => distance(r[0], result.at(-1)!) < 3).sort((a, b) => b.at(-1)![0] - a.at(-1)![0])[0];
    if (!next) break;
    result.push(...next.slice(1));
  }
  if (result.at(-1)![0] < 8500) throw Error(name + ' truncated at ' + result.at(-1));
  return simplify(result, 3);
}
const highways = [motorway('올림픽대로', -7959), motorway('강변북로', -8904)];
const center = (p: Path) => [0, 1].map(i => Math.round(p.reduce((sum, q) => sum + q[i], 0) / p.length));
const buildingRows: { row: number[]; score: number; key: string; named: boolean }[] = [];
const seen = new Set<string>();
const detailed = new Set(BANPO_FACADE_SOURCES.map(f => f.osmId));
function building(path: Path, h: number, z: number, style: number, named = false) {
  const [x, y] = center(path);
  const range = distance([x, y], riverOrigin.slice());
  if (range > 11400 || range < 130 || y < -2100 || (y < -500 && x < -1200)) return;
  const footprint = simplify([...path, path[0]], named ? .3 : range < 2000 ? 1.6 : 3).slice(0, -1);
  const area = Math.abs(footprint.reduce((sum, [a,b], i) => {
    const [c,d] = footprint[(i + 1) % footprint.length];
    return sum + a * d - b * c;
  }, 0)) / 2;
  if (footprint.length < 3 || area < 65 || area > 18000) return;
  const key = Math.round(x / 12) + '/' + Math.round(y / 12);
  if (seen.has(key)) return;
  seen.add(key);
  const base = Math.round(z || Math.max(7, height(x, y) - 5));
  const score = (h + 8) ** 1.35 * Math.sqrt(area) / (range + 240) ** 1.25;
  buildingRows.push({ row: [style, base, Math.round(h * 10), ...footprint.flat()], score, named,
    key: Math.floor(x / 135) + '/' + Math.floor(y / 135) });
}
for (const b of landmarks.buildings) building(b.p.map(round), b.heightM, b.z, b.blockNumber ? 2 : 3, true);
for (const b of [...city.buildings, ...infill, ...south.buildings]) {
  const named = detailed.has(b.id);
  building(b.p.map(round), b.h, b.z, named ? 2 : b.h >= 38 ? 1 : 0, named);
}
// Preserve the positions and dominant axes of lower, untagged blocks on the far bank.
const blocks = new Map<string, number[]>();
function block(path: Path) {
  const [x, y] = center(path);
  if (y < 420 || y > 4900 || Math.abs(x) > 4900 || distance([x,y], riverOrigin.slice()) < 1400) return;
  const key = Math.round(x / 55) + '/' + Math.round(y / 55);
  const area = Math.abs(path.reduce((sum, [u,v], i) => {
    const [a,b] = path[(i+1) % path.length];
    return sum + u*b - v*a;
  }, 0)) / 2;
  if (area < 95 || area > 3900 || area <= (blocks.get(key)?.[0] ?? 0)) return;
  let length = 0, angle = 0;
  for (let i = 0; i < path.length; i++) {
    const [a,b] = path[i], [u,v] = path[(i+1)%path.length];
    const d = Math.hypot(a-u,b-v);
    if (d > length) { length = d; angle = Math.atan2(b-v,a-u); }
  }
  const width = Math.max(1,Math.min(7, Math.round(area / length / 5)));
  const shape = (Math.round(angle / Math.PI * 8 + 8) % 8) + 8 * width + 64 * Math.min(12, Math.round(length / 6));
  blocks.set(key, [area, shape, Math.round(height(x,y)/4), Math.round(x/5), Math.round(y/5)]);
}
for (const { properties: p, geometry } of read('buildings')) {
  const h = parseFloat(p.height) || parseFloat(p['building:levels']) * 3.05;
  if (!h) {
    block(geometry.coordinates[0][0].slice(0, -1).map(xy));
    continue;
  }
  if (h <= 5 || h > 600) continue;
  const home = ['apartments', 'residential'].includes(p.building);
  building(geometry.coordinates[0][0].slice(0, -1).map(xy), h, 0, home ? 1 : h > 85 ? 3 : 0);
}
buildingRows.sort((a,b) => Number(b.named) - Number(a.named) || b.score - a.score);
const cells = new Set<string>(), buildings: Path = [], extras: Path = [];
for (const { row, key, named } of buildingRows) {
  if (named || (!cells.has(key) && buildings.length < 740)) { buildings.push(row); cells.add(key); }
  else if (extras.length < 3250) extras.push(row);
}
const paths = park.features.filter(f => !f.area && f.p.length > 1 && f.p.some(([e, n]) =>
    e > -500 && e < 1300 && n > -320 && n < 700));
const features = park.features.filter(f => f.area && f.kind !== 'ground');
const parkRows = paths.map(f => [-1, Math.round(f.widthM * 10), f.kind === 'cycle' ? 1 : 0, ...simplify(f.p.map(round), 1).flat()]);
const streetRows = streets.features.filter(f => f.widthM >= 5 && f.p[0][1] < 3350)
  .map(f => [-2, Math.round(f.widthM), 0, ...simplify(f.p.map(round), 3).flat()]);
const lengths = (p: Path) => p.reduce((s, a, i) => s + (i ? distance(p[i-1], a) : 0), 0);
const arterial = read<Path>('streets').flatMap(({ properties: t, geometry }) => {
  if (t.tunnel || t.bridge || t.highway === 'residential') return [];
  const path = simplify(geometry.coordinates.map(xy), 5);
  const [x, y] = center(path);
  if (lengths(path) < 34 || (x < 3000 && y > 750 && x < y - 120)) return [];
  return [[-2, t.highway === 'primary' ? 23 : t.highway === 'secondary' ? 15 : 9, 0, ...path.flat()]];
});
streetRows.push(...arterial);
// Filter the rounded coordinates that will actually render. Never snap or redistribute a tree.
const linePoints = (row: Point) => Array.from({ length: (row.length - 3) / 2 }, (_, i) => row.slice(3 + i * 2, 5 + i * 2));
const roadsides: [Path, number][] = streetRows.map(row => [linePoints(row), row[1] / 2]);
const footpaths: [Path, number][] = parkRows.map(row => [linePoints(row), row[1] / 20]);
const exclusions: [Path, number][] = [
  ...highways.map((p): [Path, number] => [p, 12]),
  ...crossings.map(({ from, to }): [Path, number] => [[from, to], 25]),
  [[[611,-65],[584,38],[226,975],[196,1099],[166,1445]], 26],
];
function clearance([x,y]: Point, paths: [Path, number][]) {
  let gap = Infinity;
  for (const [path, radius] of paths) {
    for (let i = 1; i < path.length; i++) {
      const [a,b] = path[i-1], [u,v] = path[i];
      const dx = u-a, dy = v-b;
      const t = Math.max(0, Math.min(1, ((x-a)*dx+(y-b)*dy) / (dx*dx+dy*dy || 1)));
      gap = Math.min(gap, Math.hypot(x-a-dx*t, y-b-dy*t) - radius);
    }
  }
  return gap;
}
function inside([x,y]: Point, ring: Path) {
  let hit = false;
  for (let i = 0; i < ring.length; i++) {
    const [a,b] = ring[i], [u,v] = ring[(i+1) % ring.length];
    if ((b > y) !== (v > y) && x < a + (y-b)*(u-a)/(v-b)) hit = !hit;
  }
  return hit;
}
const water = [...banks[0], ...banks[1]];
const footprints = [...buildings, ...extras].map(linePoints);
const trees: Path = [];
for (const { geometry } of read<Point>('trees')) {
  const p = xy(geometry.coordinates);
  if (distance(p, [ox,oy]) > 5000 || p[1] < -1000 || inside(p, water)) continue;
  const gap = clearance(p, roadsides);
  const walk = clearance(p, footpaths);
  if (gap < 2 || walk < 1 || (gap > 5 && walk > 7) || clearance(p, exclusions) < 1 || footprints.some(r => inside(p,r))) continue;
  trees.push([...p, gap <= 5 ? 10 : 7]);
}
const blocksByRow = [...blocks.values()].sort((a,b) => b[0] - a[0]).slice(0, 2550)
  .map(([,shape,z,x,y]) => [-4, shape, z, x, y]);
const rows = [...blocksByRow, ...parkRows, ...streetRows, ...extras];
const groups = [parkRows, ...[streetRows, extras, blocksByRow].flatMap(list => {
  const ordered = list.sort((a,b) => a[3] - b[3]);
  const sets: Path[] = [];
  // Equal-sized longitude bands avoid a tiny final request and upload.
  const size = Math.ceil(ordered.length / Math.ceil(ordered.length / 900));
  for (let i = 0; i < ordered.length; i += size) sets.push(ordered.slice(i, i + size));
  return sets.sort((a,b) => Math.abs(a[0][3] - ox) - Math.abs(b[0][3] - ox));
})];
function pack(list: Path) {
  const bytes: number[] = [];
  function put(n: number) {
    let v = (n << 1) ^ (n >> 31);
    while (v >= 128) { bytes.push((v & 127) | 128); v >>>= 7; }
    bytes.push(v);
  }
  let x = 0, y = 0;
  for (const row of list) {
    put(row.length); put(row[0]); put(row[1]); put(row[2]);
    for (let j = 3; j < row.length; j += 2) {
      put(row[j] - x); put(row[j + 1] - y); x = row[j]; y = row[j + 1];
    }
  }
  return gzipSync(new Uint8Array(bytes), { level: 9 });
}
const chunks = groups.map(pack);
const revision = createHash('sha256').update(Buffer.concat(chunks)).digest('hex').slice(0, 10);
chunks.forEach((bytes, i) => writeFileSync(resolve(out, revision + '-' + i + '.bin'), bytes));
const data = {
  buildings: buildings.map(row => row.map((v, i) => i < 5 ? v : v - row[i - 2])),
  terrain: city.terrain.filter((_, i) => i % 2 === 0).map(row => row.filter((_, i) => i % 2 === 0).map(Math.round)),
  ridges, banks, highways, islands, trees,
  sebit: city.islands.map(({ p }) => p.map(round)),
  park: features.map(f => ({ kind: f.kind, p: f.p.map(round) })),
  paths: paths.filter(f => f.widthM >= 4).map(f => [round(f.p[0]), round(f.p.at(-1)!)]),
  tiles: { revision, count: chunks.length },
};
const json = JSON.stringify(data) + '\n';
writeFileSync(resolve(out, 'base.json'), json);
writeFileSync(new URL('../src/components/studio/scene/banpo-diorama.json', import.meta.url), json);
console.log({ banks: banks.map(p => p.length), highways: highways.map(p => [p[0], p.at(-1), p.length]),
  buildings: buildings.length, detailed: extras.length, streets: streetRows.length, paths: paths.length,
  trees: trees.length, blocks: blocksByRow.length, rows: rows.length, base: gzipSync(json).length, bytes: Buffer.concat(chunks).length, tiles: data.tiles });
