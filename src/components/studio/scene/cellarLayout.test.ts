import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bottleStyle,
  chilled,
  dimensions,
  isPinned,
  profile,
  riserHeight,
  slot,
  spiritLevels,
  spirits,
  trayCenter,
  trayWidth,
  wineLevels,
} from './cellarLayout';
import { clearWidth } from './cellarWidth';
import { cellarInfo } from './cellarInfo';
import { bottleMotion } from './cellarMotion';
import { makeRack } from './cellarPrint';
import {
  Box3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  Raycaster,
  Vector3,
} from 'three';
import { onLibrary } from './officePlan';
import { cellarX } from './shelfLayout';
import { cellarPose } from './vitrineMotion';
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

test('spirits show stated ages only, while wine and sparkling retain explicit vintage information', () => {
  const whisky = { name: 'Example', category: 'Whisky', style: 'Blended', country: 'Japan' };
  for (const vintage of [undefined, '', 'NV', '2012', 'Bottled 2021']) {
    assert.equal(bottleStyle({ ...whisky, vintage }), 'Blended · Whisky');
  }
  for (const vintage of ['16 years', '6–8 years']) {
    assert.equal(bottleStyle({ ...whisky, vintage }), 'Blended · Whisky · ' + vintage);
  }
  const wine = { ...whisky, category: 'Wine', style: 'Red' };
  assert.equal(bottleStyle(wine), 'Red · Wine');
  assert.equal(bottleStyle({ ...wine, vintage: 'NV' }), 'Red · Wine · NV');
  assert.equal(bottleStyle({ ...wine, vintage: '2021' }), 'Red · Wine · 2021');
  assert.equal(bottleStyle({ ...wine, name: 'Example 2021', vintage: '2021' }), 'Red · Wine');
  const sparkling = { ...wine, category: 'Sparkling', style: 'Sparkling', vintage: 'NV' };
  assert.equal(bottleStyle(sparkling), 'Sparkling · NV');
  const sake = { ...wine, category: 'Sake', style: 'Junmai Daiginjo', vintage: 'NV' };
  assert.equal(bottleStyle(sake), 'Junmai Daiginjo · Sake');
  for (const bottle of [...spirits, ...chilled]) {
    const nv = ['Wine', 'Sparkling'].includes(bottle.category) && bottle.vintage === 'NV';
    assert.equal(bottleStyle(bottle).split(' · ').includes('NV'), nv, bottle.name);
  }
});

test('three tiers clear the tray, shelf edges and other bottles, including during selection', () => {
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
      assert.ok(box.min.x > -clearWidth / 2 && box.max.x < clearWidth / 2 && box.min.z > -0.161 && box.max.z < 0.19);
      // Wine slides past the open door by design. Upright bottles stay on their shelf.
      box.max.z += travel;
      if (cold) {
        assert.ok(box.min.y > 0.261 && box.max.y < 0.792);
        assert.equal(y, wineLevels[i < 7 ? 0 : i < 13 ? 1 : 2]);
        if (i && y === slot(i - 1, true)[1]) assert.ok(x > slot(i - 1, true)[0]);
      } else {
        const base = y - (z <= 0 ? riserHeight : 0);
        const level = spiritLevels.findIndex((h) => Math.abs(base - h) < 1e-6);
        assert.ok(level >= 0 && level < 3);
        assert.ok(box.max.z < 0.194 && box.max.y < spiritLevels[level + 1] - 0.03 - 0.02);
        assert.ok(Math.abs(box.min.y - y) < 1e-6);
        if (!level) assert.ok(box.min.x > trayCenter[0] + trayWidth / 2);
      }
      return box;
    });
    for (const [i, box] of bounds.entries()) {
      for (let j = 0; j < i; j++) {
        const other = bounds[j];
        if (!box.intersectsBox(other)) continue;
        // The staggered ranks can overlap in an axis-aligned projection.
        // Bound round shoulders by the maximum measured cylinder instead.
        assert.ok(!cold);
        for (const k of [i, j])
          assert.ok(
            ['round', 'porcelain', 'facets'].includes(profile(list[k]).section),
            list[i].name + ' vs ' + list[j].name,
          );
        const [a, , az] = slot(i, false),
          [b, , bz] = slot(j, false);
        const dz = az < bz ? bz - az - rack.spans[i].travel : az - bz - rack.spans[j].travel;
        assert.ok(Math.hypot(a - b, Math.max(0, dz)) > dimensions(list[i])[0] + dimensions(list[j])[0]);
      }
    }
    rack.geometry.dispose();
  }
});

test('the three ranks keep the signature bottles together and leave no empty cradles', () => {
  const rows = spiritLevels.slice(0, 3).map(() => [] as number[]);
  for (const [i, b] of spirits.entries()) {
    const [, y, z] = slot(i, false);
    const floor = y - (z <= 0 ? riserHeight : 0);
    const level = spiritLevels.findIndex((h) => Math.abs(h - floor) < 1e-6);
    rows[level].push(profile(b).index);
  }
  assert.deepEqual(
    rows.map((row) => row.length),
    [5, 6, 6],
  );
  for (const id of [14, 0, 3, 5]) assert.ok(rows[1].includes(id));
  for (const row of rows) {
    const depths = row.map(
      (id) =>
        slot(
          spirits.findIndex((b) => profile(b).index === id),
          false,
        )[2],
    );
    assert.ok(depths.some((z) => z <= 0) && depths.some((z) => z > 0));
  }
  assert.deepEqual(
    wineLevels.map((y) => chilled.filter((_, i) => slot(i, true)[1] === y).length),
    [7, 6, 6],
  );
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

test('every inspector has reviewed public copy and a bottle-specific source', () => {
  const bottles = [...spirits, ...chilled];
  assert.equal(bottles.length, 36);
  for (const b of bottles) {
    const info = cellarInfo(b);
    for (const field of [
      'brand',
      'expression',
      'style',
      'origin',
      'strength',
      'volume',
      'story',
      'character',
      'source',
    ] as const)
      assert.ok(info[field], b.name + ' ' + field);
    assert.match(info.source!, /^https:\/\//);
    if (['Wine', 'Sparkling'].includes(b.category)) {
      assert.ok(info.vintage && info.grape && info.appellation && info.serving?.includes('°C'), b.name);
    } else assert.equal(info.vintage, undefined);
    assert.notEqual(info.age, 'NV');
    assert.throws(() => auditCellar([{ ...b, source: 'https://example.org/unreviewed' }]));
  }
  for (const legacy of Object.values(WHISKY_BOTTLE_INFO)) {
    if (legacy.brand === 'Bowmore') continue;
    const card = bottles.map(cellarInfo).find((x) => x.brand === legacy.brand && x.expression === legacy.expression);
    assert.deepEqual({ ...card, ...legacy }, card);
  }
  assert.equal(cellarInfo(spirits[12]).age, '12 years');
});

test('each bottle clears the shelf, stands label-forward above the sheet and returns exactly', () => {
  for (const cold of [false, true]) {
    const list = cold ? chilled : spirits;
    const motion = bottleMotion(list, cold);
    const world = new Matrix4();
    const camera = new PerspectiveCamera(58, 393 / 852, 0.015, 60);
    camera.position.set(0, 1, 1.6);
    camera.updateMatrixWorld();
    const turn = { angle: 0, manual: false };
    const step = (i: number, dt: number, reduced = false) =>
      motion.step(i, dt, reduced, turn, camera, world, 393, 852);
    for (const [i, b] of list.entries()) {
      assert.ok(step(i, 0.17));
      assert.ok(motion.matrix.value.elements[14] > 0);
      assert.equal(step(-1, 0.2), false);
      assert.ok(motion.matrix.value.equals(new Matrix4()));
      assert.equal(step(i, 0, true), false);
      assert.equal(motion.id.value, profile(b).index);
      const base = new Vector3(...slot(i, cold));
      const neck = base.clone().add(new Vector3(0, cold ? 0 : 1, cold ? 1 : 0).multiplyScalar(dimensions(b)[1]));
      const screen = (v: Vector3) => v.applyMatrix4(motion.matrix.value).project(camera);
      assert.ok(screen(base).y > -0.04 && screen(neck).y < 1 && neck.y > base.y, b.name);
      const label = new Vector3(0, cold ? 1 : 0, cold ? 0 : 1).transformDirection(motion.matrix.value);
      assert.ok(label.z > 0.9);
      step(-1, 0, true);
      assert.equal(motion.id.value, -1);
      assert.ok(motion.matrix.value.equals(new Matrix4()));
    }
  }
});

test('the Front orbit skips offscreen racks but keeps the inspection and pulled neck in view', () => {
  const world = new Matrix4().makeRotationY(Math.PI / 2).setPosition(...onLibrary([cellarX, 0, 3.08]));
  for (const cold of [false, true]) {
    const rack = makeRack(cold ? chilled : spirits, cold, true);
    const camera = new PerspectiveCamera(60, 815 / 440, 0.015, 60);
    for (const z of [2.88, 1.4, 0.85, 0.47, 0]) {
      camera.position.set(-2.188, 1.6, z);
      camera.lookAt(1.07, 1.6, -0.56);
      camera.updateMatrixWorld();
      assert.equal(rack.inView(camera, world), false);
    }
    const pose = cellarPose(cold, camera.aspect);
    camera.position.fromArray(pose.position);
    camera.lookAt(...pose.target);
    camera.updateMatrixWorld();
    assert.equal(rack.inView(camera, world), true);
    if (cold) {
      const tip = new Vector3().fromBufferAttribute(rack.geometry.getAttribute('position'), rack.spans[0].end - 1);
      const side = new OrthographicCamera(-0.005, 0.005, 0.005, -0.005, 0.01, 5);
      side.position.copy(tip).add(new Vector3(1, 0, 0));
      side.lookAt(tip);
      side.updateMatrixWorld();
      assert.equal(rack.inView(side, new Matrix4()), true);
    }
    rack.geometry.dispose();
  }
});

test('rack picks keep the nearest measured face at rest and leave the full draw intact', () => {
  for (const cold of [false, true]) {
    const rack = makeRack(cold ? chilled : spirits, cold, true);
    const mesh = new Mesh(rack.geometry, new MeshBasicMaterial());
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(0.7, 0, -1);
    mesh.updateMatrixWorld();
    const ray = new Raycaster();
    for (const i of rack.spans.keys()) {
      const [x, y] = slot(i, cold);
      ray.set(mesh.localToWorld(new Vector3(x, y + (cold ? 0 : 0.15), 1)), new Vector3(-1, 0, 0));
      const expected = ray.intersectObject(mesh, false)[0];
      assert.ok(expected);
      mesh.raycast = rack.raycast;
      assert.equal(ray.intersectObject(mesh, false)[0].faceIndex, expected.faceIndex);
      assert.deepEqual(rack.geometry.drawRange, { start: 0, count: Infinity });
      mesh.raycast = Mesh.prototype.raycast;
    }
    mesh.material.dispose();
    rack.geometry.dispose();
  }
});
