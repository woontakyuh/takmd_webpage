import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chilled, dimensions, isPinned, profile, slot, spirits } from './cellarLayout';
import { auditCellar } from '../../../../scripts/cellar-public.mjs';
import { WHISKY_BOTTLE_INFO } from './WhiskyBottleInfo';
import pinned from '../../../../data/cellar-pinned.json';
import catalog from '../../../data/cellar-public.json';

test('pinned copy survives a refresh without suggesting ownership', () => {
  const original = WHISKY_BOTTLE_INFO['/models/whisky/glendronach-18-current.png'];
  assert.equal(pinned[0].note, original.character);
  assert.deepEqual(spirits.filter(isPinned), pinned);
  assert.equal(spirits.find(isPinned)?.status, undefined);
  auditCellar(catalog);
  for (const field of ['price', 'notionUrl', 'photo', '소진일', '시음메모']) {
    assert.throws(() => auditCellar([{ ...catalog[0], [field]: 'private' }]));
  }
  for (const note of ['가족 선물', 'PX', 'https://notion.so', '00000000-0000-0000-0000-000000000000']) {
    assert.throws(() => auditCellar([{ ...catalog[0], note }]));
  }
});

test('closed bottles fit the unchanged glass cabinet and the two recessed racks', () => {
  for (const cold of [false, true]) {
    const list = cold ? chilled : spirits;
    assert.ok(list.length <= (cold ? 20 : 18));
    const bottles = list.map((b, i) => {
      const [x, y, z] = slot(i, cold);
      const [r, h] = dimensions(b);
      const radius = r;
      if (cold) {
        assert.ok(Math.abs(x) + radius < 0.583 && z >= -0.162 && z + h < 0.19);
        assert.ok(y - radius > 0.261 && y + radius < 0.792);
      } else {
        assert.ok(Math.abs(x) + radius < 0.182 && Math.abs(z) + radius < 0.18);
        assert.ok(y >= 0.097 && h < 0.386 && y + h < 1.651);
        if (y > 1.29)
          for (const s of [-1, 1]) {
            assert.ok(Math.hypot(x - (0.087 + s * 0.042), z - s * 0.039) > radius + 0.033);
          }
      }
      return { x, y, z, radius };
    });
    bottles.forEach((b, i) => {
      for (const a of bottles.slice(0, i)) {
        assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > a.radius + b.radius);
      }
    });
  }
});

test('every displayed product has a measured silhouette and a separate print', () => {
  const bottles = [...spirits, ...chilled];
  assert.equal(new Set(bottles.map((b) => profile(b).index)).size, bottles.length);
  assert.equal(new Set(bottles.map((b) => profile(b).radii)).size, bottles.length);
  for (const b of bottles) {
    const p = profile(b);
    assert.equal(atob(p.radii).length, 65);
    assert.equal(atob(p.tones).length, 72);
    assert.ok(p.w > 0 && p.h > 0);
    if (chilled.includes(b)) assert.ok(p.h / p.w > 3.25);
  }
  assert.throws(() => profile({ ...bottles[0], name: 'Unverified' }));
});
