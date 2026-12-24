import { createInterface } from 'node:readline';
import { createWriteStream } from 'node:fs';
import { resolve } from 'node:path';

const out = Object.fromEntries(['buildings', 'water', 'islands', 'roads', 'streets', 'bridges', 'peaks', 'trees'].map(key =>
  [key, createWriteStream(resolve(process.argv[2], key + '.ndjson'))]));

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.includes('"properties"')) continue;
  const { geometry, properties } = JSON.parse(line.replace(/,$/, ''));
  if (!geometry) continue;
  const { type, coordinates } = geometry;
  const { name, highway, place, building, water } = properties;
  if (type === 'Point' && properties.natural === 'tree') out.trees.write(line.replace(/,$/, '') + '\n');
  if (type === 'Point' && properties.natural === 'peak' && name) out.peaks.write(line.replace(/,$/, '') + '\n');
  if (type === 'MultiPolygon') {
    if (properties.man_made === 'bridge' && name) out.bridges.write(line.replace(/,$/, '') + '\n');
    const [x, y] = coordinates[0][0][0];
    if (building && x > 126.915 && x < 127.115 && y > 37.481 && y < 37.571) {
      out.buildings.write(line.replace(/,$/, '') + '\n');
    }
    if (water === 'river' && name === '한강' && x > 127.08 && x < 127.095) out.water.write(line.replace(/,$/, '') + '\n');
    if (['island', 'islet'].includes(place) && ['노들섬', '밤섬', '선유도'].includes(name) && x < 127) {
      out.islands.write(line.replace(/,$/, '') + '\n');
    }
  }
  if (type === 'LineString' && ['primary', 'secondary', 'tertiary', 'residential'].includes(highway)) {
    const [x, y] = coordinates[0];
    if (x > 126.955 && x < 127.065 && y > 37.49 && y < 37.542) {
      out.streets.write(line.replace(/,$/, '') + '\n');
    }
  }
  if (type === 'LineString' && highway === 'trunk' && ['강변북로', '올림픽대로'].includes(name)) {
    out.roads.write(line.replace(/,$/, '') + '\n');
  }
}
for (const file of Object.values(out)) file.end();
