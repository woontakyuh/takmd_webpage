import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  chilled,
  dimensions,
  isPinned,
  profile,
  riserHeight,
  slot,
  spiritLevels,
  spirits,
  trayCenter,
} from './cellarLayout';
import { makeRack } from './cellarPrint';
import { Box3, Vector3 } from 'three';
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

test('both tiers clear the tray, shelf edges and other bottles, including during selection', () => {
  for (const cold of [false, true]) {
    const list = cold ? chilled : spirits;
    assert.ok(list.length <= (cold ? 20 : 17));
    const rack = makeRack(list, cold, false);
    const pos = rack.geometry.getAttribute('position');
    const point = new Vector3();
    const bounds = rack.spans.map(({ start, end, travel }, i) => {
      const box = new Box3();
      for (let j = start; j < end; j++) box.expandByPoint(point.fromBufferAttribute(pos, j));
      const [x, y, z] = slot(i, cold);
      assert.ok(box.min.x > -0.583 && box.max.x < 0.583 && box.min.z > -0.161 && box.max.z < 0.19);
      // Wine slides past the open door by design. Upright bottles stay on their shelf.
      box.max.z += travel;
      if (cold) {
        assert.ok(box.min.y > 0.261 && box.max.y < 0.792);
        assert.equal(x, ((i % 10) - 4.5) * 0.112);
        assert.equal(y, i < 10 ? 0.619 : 0.405);
      } else {
        const base = y - (z <= 0 ? riserHeight : 0);
        const level = spiritLevels.findIndex((h) => Math.abs(base - h) < 1e-6);
        assert.ok(level === 0 || level === 1);
        assert.ok(box.max.z < 0.194 && box.max.y < spiritLevels[level + 1] - 0.03);
        assert.ok(Math.abs(box.min.y - y) < 1e-6);
        if (!level) assert.ok(box.min.x > trayCenter[0] + 0.205 / 2);
      }
      return box;
    });
    for (const [i, box] of bounds.entries()) {
      for (let j = 0; j < i; j++) assert.ok(!box.intersectsBox(bounds[j]), list[i].name + ' / ' + list[j].name);
    }
    rack.geometry.dispose();
  }
});

test('each shelf has two staggered groups with space at both ends and between groups', () => {
  const groups = [
    [
      [11, 16, 14, 15],
      [9, 5, 10, 8],
    ],
    [
      [1, 12, 3, 4, 7],
      [6, 0, 13, 2],
    ],
  ];
  for (const [level, pair] of groups.entries()) {
    let occupied = 0;
    let edge = -0.583;
    for (const ids of pair) {
      const cells = ids.map((id) => {
        const i = spirits.findIndex((b) => profile(b).index === id);
        const [x, y, z] = slot(i, false);
        assert.equal(y, spiritLevels[level] + (z <= 0 ? riserHeight : 0));
        return { x, z, r: dimensions(spirits[i])[0] };
      });
      assert.ok(cells.some((c) => c.z <= 0) && cells.some((c) => c.z > 0));
      const start = cells[0].x - cells[0].r;
      assert.ok(start - edge > 0.045);
      edge = cells.at(-1)!.x + cells.at(-1)!.r;
      occupied += edge - start;
    }
    assert.ok(edge < 0.538);
    const empty = 1 - occupied / 1.166;
    assert.ok(empty >= 0.25 && empty <= 0.35, String(empty));
  }
});

test('every displayed product has a measured silhouette and a separate print', () => {
  const bottles = [...spirits, ...chilled];
  assert.equal(new Set(bottles.map((b) => profile(b).index)).size, bottles.length);
  assert.equal(new Set(bottles.map((b) => profile(b).radii)).size, bottles.length);
  for (const b of bottles) {
    const p = profile(b);
    assert.equal(atob(p.radii).length, 65);
    assert.ok(p.print[0] >= p.seal && p.print[0] < p.print[1] && p.print[1] <= 1);
    assert.ok(p.print[2] > 0 && p.print[2] <= 1);
    for (const tint of [p.liquid, p.foil]) assert.match(tint, /^#[a-f0-9]{6}$/);
    assert.ok(p.w > 0 && p.h > 0);
    if (chilled.includes(b)) assert.ok(p.h / p.w > 3.25);
  }
  assert.throws(() => profile({ ...bottles[0], name: 'Unverified' }));
});
