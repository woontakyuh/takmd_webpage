import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tiles } from './banpo-diorama.json';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector4, type BufferGeometry } from 'three';
import { riverStructures, riverFacades, riverTile } from './BanpoDioramaGeometry';
import { createBanpoTraffic } from './BanpoTraffic';

function vertices(batch: BufferGeometry) {
  const count = batch.getAttribute('position').count;
  batch.dispose();
  return count;
}

test('incremental bridge and facade batches retain all vertices', () => {
  const parts = Array.from({ length: 6 }, (_, i) => vertices(riverFacades(i, 6)));
  assert.equal(
    parts.reduce((a, b) => a + b, 0),
    vertices(riverFacades()),
  );
  assert.ok(Math.max(...parts) < 30000);
  assert.equal(vertices(riverStructures('crossings')) + vertices(riverStructures('banpo')), vertices(riverStructures()));
});

test('motion keeps every vehicle and restores the full car body at rest', () => {
  const traffic = createBanpoTraffic({ time: { value: 0 }, night: { value: 0 }, mapScale: { value: 1 }, aperture: { value: new Vector4() } });
  const { geometry, count } = traffic.mesh;
  const full = { ...geometry.drawRange };
  traffic.simplify(true);
  assert.equal(geometry.drawRange.count, 30);
  assert.equal(geometry.drawRange.start, full.count);
  assert.equal(traffic.mesh.count, count);
  traffic.simplify(false);
  assert.deepEqual(geometry.drawRange, full);
  traffic.dispose();
});

test('motion and trim ranges cover every triangle once in the same tile buffer', () => {
  let coarse = 0, full = 0;
  for (let i = 0; i < tiles.count; i++) {
    const url = new URL('../../../../public/models/han-river/map/' + tiles.revision + '-' + i + '.bin', import.meta.url);
    const bytes = gunzipSync(readFileSync(url));
    const tile = riverTile(bytes, true);
    const { ranges, trimStart } = tile.userData;
    let end = 0;
    for (const range of ranges) {
      assert.equal(range.first, end);
      end = range.end;
      assert.equal(end % 3, 0);
    }
    assert.equal(end, vertices(riverTile(bytes)));
    assert.equal(end, vertices(tile));
    full += end;
    coarse += trimStart === undefined ? end : ranges[trimStart].first;
  }
  assert.ok(coarse > 0 && coarse < full);
});
