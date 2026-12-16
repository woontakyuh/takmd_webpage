import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector4, type BufferGeometry } from 'three';
import { riverStructures, riverFacades } from './BanpoDioramaGeometry';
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
  const traffic = createBanpoTraffic({ time: { value: 0 }, night: { value: 0 }, aperture: { value: new Vector4() } });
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
