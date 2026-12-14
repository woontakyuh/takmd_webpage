// © OpenStreetMap contributors, ODbL 1.0. Source receipts in public/models/han-river/SOURCE.md.
import { writeFileSync } from 'node:fs';
import city from '../public/models/han-river/geography.json';
import infill from '../public/models/han-river/urban-fabric.json';
import park from '../public/models/han-river/park.json';
import streets from '../public/models/han-river/local-streets.json';
import south from '../public/models/han-river/south-bank.json';

const quantize = (points: readonly number[][]) => points.map(([x, y]) => [Math.round(x), Math.round(y)]);
const buildings = [...city.buildings, ...infill, ...south.buildings.filter(b => b.p[0][0] < 0)].filter(({ p }) => {
  const [east, north] = p[0];
  return east < 1400 && east > -2500 && north < 3900;
}).map(({ p, h, z }) => [Math.round(z), Math.round(h), ...quantize(p).flat()]);

const data = {
  buildings,
  terrain: city.terrain.map(row => row.map(Math.round)),
  banks: city.banks.map(quantize),
  islands: city.islands.map(({ p }) => quantize(p)),
  roads: city.roads.map(quantize),
  streets: streets.features.filter(f => f.widthM >= 5 && Math.abs(f.p[0][0]) < 1800 && f.p[0][1] < 2400).map(f => quantize(f.p)),
  park: park.features.filter(f => f.area && f.kind !== 'ground').map(f => ({ kind: f.kind, p: quantize(f.p) })),
  paths: park.features.filter(f => !f.area && f.p.length > 1 && f.p.some(([e, n]) =>
    e > -500 && e < 1300 && n > -320 && n < 700)).map(f => quantize(f.p)),
};
writeFileSync(new URL('../src/components/studio/scene/banpo-diorama.json', import.meta.url), JSON.stringify(data) + '\n');
