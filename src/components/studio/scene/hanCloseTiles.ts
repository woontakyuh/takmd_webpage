import { Box3, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Vector3 } from 'three';
import { bridgeLength, bridgePoint, expressways } from './BanpoDioramaGeometry';
import { JAMSU, jamsuHeight } from './BanpoJamsu';
import { riverOrigin } from './riverProjection';
import { banks, buildings, park, sebit } from './banpo-diorama.json';

// Coordinates in the map files are [east, north]. Elevation is the final
// component here and becomes world Y when the interleaved buffer is packed.
type Point = readonly number[];
const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const altitude = (p: Point, h: number) => [p[0], p[1], h];
const distance = (p: Point) => length(p, riverOrigin);
const stride = 9;
const concrete = 0,
  apartment = 1,
  office = 2,
  pavilion = 3,
  light = 4,
  lane = 5,
  railing = 6,
  spray = 7;

class Tile {
  private sectors = new Map<number, { values: number[]; bounds: Box3 }>();
  private point = new Vector3();
  quad(a: Point, b: Point, c: Point, d: Point, rgb: number, kind = concrete, u = 1, v = 1, start = 0) {
    const key = Math.floor((Math.atan2(a[0] - riverOrigin[0], a[1] - riverOrigin[1]) * 36) / Math.PI);
    let bucket = this.sectors.get(key);
    if (!bucket) {
      bucket = { values: [], bounds: new Box3() };
      this.sectors.set(key, bucket);
    }
    const { values, bounds } = bucket;
    const write = (p: Point, s: number, t: number) => {
      values.push(p[0], p[2], p[1], s, t, rgb >> 16, (rgb >> 8) & 255, rgb & 255, kind);
      bounds.expandByPoint(this.point.set(p[0], p[2], p[1]));
    };
    write(a, start, 0);
    write(b, start + u, 0);
    write(c, start + u, v);
    write(a, start, 0);
    write(c, start + u, v);
    write(d, start, v);
  }

  wall(a: Point, b: Point, h0: number, h1: number, color: number, kind = concrete, u = 1, v = 1, start = 0) {
    this.quad(altitude(a, h0), altitude(b, h0), altitude(b, h1), altitude(a, h1), color, kind, u, v, start);
  }

  finish() {
    const ranges = [...this.sectors].sort(([a], [b]) => a - b).map(([, range]) => range);
    const data = new Float32Array(ranges.reduce((n, r) => n + r.values.length, 0));
    const geometry = new BufferGeometry();
    let offset = 0;
    geometry.userData.ranges = ranges.map(({ values, bounds }) => {
      const first = offset / stride;
      data.set(values, offset);
      offset += values.length;
      return { first, end: offset / stride, bounds };
    });
    const buffer = new InterleavedBuffer(data, stride);
    geometry.setAttribute('position', new InterleavedBufferAttribute(buffer, 3, 0));
    geometry.setAttribute('uv', new InterleavedBufferAttribute(buffer, 2, 3));
    geometry.setAttribute('paint', new InterleavedBufferAttribute(buffer, 4, 5));
    return geometry;
  }
}

function islands(tile: Tile) {
  for (const [index, outline] of sebit.entries()) {
    const center = [0, 1].map((k) => outline.reduce((sum, point) => sum + point[k], 0) / outline.length);
    const levels = [3, 4, 2][index];
    const hue = [0x54c5f4, 0xb799ff, 0x65ebd7][index];
    let along = 0;
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length];
      const span = length(a, b);
      if (!span) continue;
      const ring = (p: Point, scale: number) => [
        center[0] + scale * (p[0] - center[0]),
        center[1] + scale * (p[1] - center[1]),
      ];
      // Match the deck and each stepped floor of the existing three pavilions.
      // Cumulative length keeps the curtain wall rhythm across polygon seams.
      tile.wall(a, b, 3.8, 4.5, 0xffd8a6, light, span / 6, 1, along / 6);
      tile.wall(a, b, 5, 6.3, 0xc6d8dc, railing, span / 2.5, 1, along / 2.5);
      for (let floor = 0; floor < levels; floor++) {
        const top = 12 + floor * 7;
        const r = 0.72 + 0.04 * floor,
          scale = r / 2.6;
        tile.wall(ring(a, r), ring(b, r), top - (floor ? 5.7 : 7), top, hue, pavilion, span * scale, 1, along * scale);
        tile.wall(ring(a, r + 0.06), ring(b, r + 0.06), top, top + 0.62, hue, light, span / 10, 1, along / 10);
        const edge = r + 0.06,
          roof = top + (floor === levels - 1 ? 0.74 : 1.34);
        tile.quad(
          altitude(ring(a, edge), roof),
          altitude(ring(b, edge), roof),
          altitude(ring(b, edge - 0.025), roof),
          altitude(ring(a, edge - 0.025), roof),
          hue,
          light,
          span / 10,
          1,
          along / 10,
        );
      }
      along += span;
    }
  }
}

function banpo(tile: Tile) {
  const at = (s: number, w: number, h: number) => altitude(bridgePoint(s, w), h);
  // Two jets per six-metre bay, with four chord segments along the arc.
  for (const side of [-1, 1]) {
    const arc = (x: number, t: number) => at(x, side * (16.25 + 39 * t), 19 + 9 * t - 27.8 * t * t);
    for (let i = 0; i < 95; i++) {
      const s = 420 + i * 6;
      for (let k = 0; k < 4; k++) {
        const a = k / 4,
          b = (k + 1) / 4;
        tile.quad(arc(s, a), arc(s + 6, a), arc(s + 6, b), arc(s, b), 0xffffff, spray, 1, 1, 4 * i + k);
      }
    }
  }
  for (let s = 0; s < bridgeLength; s += 15) {
    const end = Math.min(bridgeLength, s + 15);
    for (const side of [-1, 1]) {
      for (const laneEdge of [4, 11.8]) {
        const w = side * laneEdge;
        tile.quad(
          at(s, w - 0.16, 21.16),
          at(end, w - 0.16, 21.16),
          at(end, w + 0.16, 21.16),
          at(s, w + 0.16, 21.16),
          0xfff6da,
          lane,
          (end - s) / 12,
          1,
          s / 12,
        );
      }
      const fascia = side * 16.06;
      tile.quad(at(s, fascia, 17.1), at(end, fascia, 17.1), at(end, fascia, 18.1), at(s, fascia, 18.1), 0x445967);
      tile.quad(
        at(s, fascia, 22),
        at(end, fascia, 22),
        at(end, fascia, 23.15),
        at(s, fascia, 23.15),
        0xb0c3ca,
        railing,
        (end - s) / 3,
      );
      if ((s - 15) % 30 === 0) {
        // Cantilever caps over the existing 30 m pier stations.
        tile.wall(bridgePoint(s - 3, side * 14.2), bridgePoint(s + 3, side * 14.2), 14.3, 17.25, 0xc9c8ba);
        tile.wall(bridgePoint(s - 2, side * 13.62), bridgePoint(s + 2, side * 13.62), 13.95, 14.5, 0xffddac, light);
      }
    }
  }
}

function jamsu(tile: Tile) {
  const at = (s: number, w: number, h: number) => altitude(bridgePoint(s + JAMSU.southStation, w), jamsuHeight(s) + h);
  for (let s = 0; s < JAMSU.length; s += 5) {
    const end = Math.min(s + 5, JAMSU.length);
    for (const side of [-1, 1]) {
      const edge = side * (JAMSU.width / 2 + 0.08);
      tile.quad(at(s, edge, -1), at(end, edge, -1), at(end, edge, -0.32), at(s, edge, -0.32), 0x6c7779);
      tile.quad(at(s, edge, 1.15), at(end, edge, 1.15), at(end, edge, 1.48), at(s, edge, 1.48), 0xffce89, light);
      const path = side * (JAMSU.width / 2 - 0.25);
      tile.quad(
        at(s, path, 0.13),
        at(end, path, 0.13),
        at(end, path - side * 2, 0.13),
        at(s, path - side * 2, 0.13),
        JAMSU.cycle,
      );
      if (!(s % 15))
        tile.wall(
          bridgePoint(s + JAMSU.southStation, edge),
          bridgePoint(s + JAMSU.southStation + 0.52, edge),
          jamsuHeight(s) + 0.9,
          jamsuHeight(s) + 2.16,
          0xffdda0,
          light,
        );
    }
  }
}

function bank(tile: Tile, side: number) {
  // Follow the source paths. No displaced copies of the traffic or planted rows.
  const road = expressways[side];
  const edge = road.map(([x, y, h], i) => {
    const a = road[Math.max(i - 1, 0)],
      b = road[Math.min(i + 1, road.length - 1)];
    const d = Math.max(0.1, length(a, b));
    return (w: number, up: number) => [x + (w * (b[1] - a[1])) / d, y - (w * (b[0] - a[0])) / d, h + up];
  });
  for (let i = 1; i < road.length; i++) {
    if (distance(road[i]) > 3300) continue;
    const a = edge[i - 1],
      b = edge[i],
      run = length(road[i - 1], road[i]);
    for (const sign of [-1, 1]) {
      const w = sign * 8.95;
      tile.quad(a(w, 0), b(w, 0), b(w, 1.24), a(w, 1.24), 0xc3c2b7, railing, run / 3);
      tile.quad(a(w, 0.18), b(w, 0.18), b(w - sign * 0.47, 0.18), a(w - sign * 0.47, 0.18), 0xe3dbc0);
      tile.quad(
        a(sign * 4.3, 0.14),
        b(sign * 4.3, 0.14),
        b(sign * 4.7, 0.14),
        a(sign * 4.7, 0.14),
        0xeee7d9,
        lane,
        run / 13,
      );
    }
  }
  const line = banks[side];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      sign = side ? 1 : -1;
    if (distance(a) > 2500 || (!side && a[0] > 740 && a[0] < 1600)) continue;
    const edge = (p: Point, d: number, h: number) => [p[0], p[1] + sign * d, h];
    tile.quad(
      edge(a, 2.8, 7),
      edge(b, 2.8, 7),
      edge(b, 2.8, 8.45),
      edge(a, 2.8, 8.45),
      0xc8c4ae,
      railing,
      length(a, b) / 3.2,
    );
    tile.quad(
      edge(a, 13.75, 7.74),
      edge(b, 13.75, 7.74),
      edge(b, 14.25, 7.74),
      edge(a, 14.25, 7.74),
      0xffe0ad,
      lane,
      length(a, b) / 7,
    );
  }
  if (side) return;
  for (const { kind, p } of park) {
    if (kind !== 'building' && kind !== 'pier') continue;
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length],
        span = length(a, b);
      if (kind === 'pier') tile.wall(a, b, 6, 7.2, 0xdad4c6, railing, span / 3);
      else if (span > 2) tile.wall(a, b, 7.2, 13.6, 0xc0bcb4, office, Math.max(1, Math.round(span / 2.6)), 2);
    }
  }
}

// The base map carries OSM building rings as signed deltas after the first
// vertex. Divide each actual face into bays, with its own roof and floor line.
function facades(tile: Tile, part: number, total: number) {
  for (let id = part; id < buildings.length; id += total) {
    const row = buildings[id],
      [style, base, dm, x, y] = row;
    const reach = distance([x, y]);
    if (reach > 4300 || dm < 180) continue;
    const roof = base + dm / 10;
    const ring = [[x, y]];
    for (let j = 5; j < row.length; j += 2) {
      const prev = ring[ring.length - 1];
      ring.push([prev[0] + row[j], prev[1] + row[j + 1]]);
    }
    const winding = Math.sign(
      ring.reduce((area, p, i) => {
        const q = ring[(i + 1) % ring.length];
        return area + p[0] * q[1] - q[0] * p[1];
      }, 0),
    );
    const home = style === 1 || style === 2;
    const floors = Math.max(1, Math.round((roof - base) / (home ? 3.05 : 3.7)));
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length],
        span = length(a, b);
      if (span < 3.8) continue;
      const dx = b[0] - a[0],
        dy = b[1] - a[1];
      const front = winding * (dx * (riverOrigin[1] - a[1]) - dy * (riverOrigin[0] - a[0]));
      if (front > 0) continue;
      const bays = Math.max(1, Math.round(span / (home ? 3.85 : 2.48)));
      const colors = home ? [0xd6d6ce, 0xdad2bf, 0xc8ccca, 0xeae4d9] : [0x92a3ad, 0xa0b4be, 0x829eab, 0xa8a9a6];
      tile.wall(
        a,
        b,
        Math.max(base, 5),
        roof,
        colors[id % 4],
        home ? apartment : office,
        bays,
        floors,
        (id * 13) % 293,
      );
      if (reach > 1650 || span < 12) continue;
      const project = (p: Point, f: number) => [p[0] + (winding * dy * f) / span, p[1] - (winding * dx * f) / span];
      for (let floor = 4; floor < floors; floor += 4) {
        const h = base + (floor * (roof - base)) / floors;
        const c = project(a, 0.55),
          d = project(b, 0.55);
        tile.quad(altitude(a, h), altitude(b, h), altitude(d, h), altitude(c, h), 0xeaebdf);
        tile.wall(c, d, h - 0.38, h, 0x667985);
      }
    }
  }
}

const facadeParts = 4;
export const closeTiles = [
  { name: 'Sebitseom', build: islands },
  { name: 'Banpo', build: banpo },
  { name: 'Jamsu', build: jamsu },
  { name: 'South bank', build: (tile: Tile) => bank(tile, 0) },
  { name: 'North bank', build: (tile: Tile) => bank(tile, 1) },
  ...Array.from({ length: facadeParts }, (_, i) => ({
    name: 'Seoul facades ' + (i + 1),
    build: (tile: Tile) => facades(tile, i, facadeParts),
  })),
];

export function closeTile(index: number) {
  const tile = new Tile();
  closeTiles[index].build(tile);
  return tile.finish();
}
