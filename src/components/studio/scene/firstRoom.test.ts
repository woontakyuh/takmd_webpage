import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement, lazy } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Raycaster, Vector3 } from 'three';
import { createFirstPart, RoomStage } from './FirstRoom';
import { ROOM } from './config';

test('furnished first draw has solid walls around the window, a desk, chair, screens and books', () => {
  const parts = (['architecture', 'desk', 'furniture', 'books'] as const).map(part => createFirstPart(part, false));
  const objects = parts.map(part => part.mesh);
  const down = (x: number, z: number, y = 3) => new Raycaster(new Vector3(x, y, z), new Vector3(0, -1, 0)).intersectObjects(objects)[0];
  const across = (z: number) => new Raycaster(new Vector3(0, 1.5, z), new Vector3(-1, 0, 0)).intersectObjects(objects);
  assert.ok(Math.abs(down(1, 0).point.y) < .01);
  assert.ok(across(-2).length);
  assert.equal(across(.1).length, 0);
  assert.ok(Math.abs(down(.7, -1.5).point.y - .77) < .01);
  assert.ok(down(ROOM.chair.position[0], ROOM.chair.position[2]).point.y > .47);
  for (const [x, z, action] of [[-.05, -1.2, 'ai'], [.46, -1.5, 'research'], [0, 3.245, 'education'], [-1.39, 3.08, 'bookshelf']] as const) {
    const hit = down(x, z, action === 'bookshelf' ? 1.2 : 3);
    const part = parts.find(candidate => candidate.mesh === hit.object);
    assert.ok(part && hit.instanceId !== undefined);
    assert.equal(part.blocks[hit.instanceId][3], action);
  }
});

test('pending detail keeps the same visible part before and after loading begins, then replaces it', () => {
  const Detail = lazy(() => new Promise<never>(() => {}));
  const pending = createElement(Detail);
  const render = (active: boolean, children: React.ReactNode) =>
    renderToStaticMarkup(createElement(RoomStage, { active, fallback: 'furnished', children }));
  assert.equal(render(false, 'detail'), 'furnished');
  assert.equal(render(true, pending), 'furnished');
  assert.equal(render(true, 'detail'), 'detail');
});
