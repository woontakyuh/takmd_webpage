import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { act, createElement as h } from 'react';
import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { Group, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three';
import { FOCUS, MOBILE_FOCUS, MONITOR, ROOM, SIDE_READER_SPACE, focusFov } from '../src/components/studio/scene/config';
import { folioReadingPanelLeft, folioReadingPose, folioReadingView } from '../src/components/studio/scene/folioFocus';
import { ACADEMIC_OFFICE } from '../src/components/studio/scene/roomEdition';
import { MONITOR_SCREEN } from '../src/components/studio/scene/monitorReading';
import { MonitorArm } from '../src/components/studio/scene/MonitorArm';
import { Block } from '../src/components/studio/scene/Primitives';
import { HALO_DIAL, haloDialFocus, haloDialPosition, haloPanelBounds } from '../src/components/studio/scene/haloDialLayout';
import { getRoomControlPanelPosition } from '../src/components/studio/roomControlPanelPosition';
import { M4_MAC_MINI } from '../src/components/studio/scene/MacMini';

const elevation = pose => {
  const delta = pose.position.map((value, index) => value - pose.target[index]);
  return Math.atan2(delta[1], Math.hypot(delta[0], delta[2])) * 180 / Math.PI;
};
const distance = pose => Math.hypot(...pose.position.map((value, index) => value - pose.target[index]));

const scene = new Scene();
let root;
beforeAll(async () => {
  // Mount the production arm and rounded housing in the real R3F reconciler, with no WebGL renderer.
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  extend(THREE);
  const noop = () => {};
  const canvas = { width: 1440, height: 900 };
  const renderer = { domElement: canvas, render: () => { throw new Error('CPU geometry test must not render'); },
    setSize: noop, setPixelRatio: noop, xr: { addEventListener: noop, removeEventListener: noop } };
  root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: renderer, scene, frameloop: 'never', dpr: 1, size: { width: 1440, height: 900, top: 0, left: 0 } });
    root.render(h('group', { position: ROOM.monitor.position, rotation: [0, ROOM.monitor.rotation, 0] },
      h(MonitorArm),
      h('group', { position: MONITOR_SCREEN.mount, rotation: [MONITOR_SCREEN.tilt, 0, 0] },
        h(Block, { size: [MONITOR.width, MONITOR.height, 0.027], radius: 0.008, color: '#202d2a' }),
        h(Block, { size: [0.3, 0.26, 0.035], position: [0, 0, -0.025], radius: 0.028, color: '#202d2a' }))));
  });
  scene.updateMatrixWorld(true);
});
afterAll(async () => {
  await act(async () => root?.unmount());
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

function deskPoint(x, y, z) {
  return new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), ROOM.desk.rotation)
    .add(new Vector3(...ROOM.desk.position));
}

function blockedTopPoints(pose) {
  const eye = new Vector3(...pose.position);
  const blocked = [];
  const sightline = (point, label) => {
    const direction = point.clone().sub(eye);
    const hits = new Raycaster(eye, direction.clone().normalize(), 0.001, direction.length()).intersectObject(scene, true);
    if (hits.length > 0) blocked.push(label);
  };
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    sightline(deskPoint(ROOM.macMini.position[0] + x * M4_MAC_MINI.size[0] / 8,
      ROOM.macMini.position[1] + M4_MAC_MINI.size[1] + 0.0001,
      ROOM.macMini.position[2] + z * M4_MAC_MINI.size[2] / 8), `mini ${x},${z}`);
  }
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) {
    if (x * x + z * z > 16) continue;
    const [dx, dy, dz] = haloDialPosition;
    const offset = z * HALO_DIAL.glassRadius / 4;
    sightline(deskPoint(dx + x * HALO_DIAL.glassRadius / 4,
      dy + HALO_DIAL.maxHeight - (HALO_DIAL.metalRadius + offset) * Math.tan(HALO_DIAL.topTilt),
      dz + offset), `dial ${x},${z}`);
  }
  return blocked;
}

describe('object reading camera composition', () => {
  test('the physical monitor fixture catches the previously missed rear-housing occlusion', () => {
    let meshes = 0;
    scene.traverse(object => { if (object.isMesh) meshes += 1; });
    expect(meshes).toBeGreaterThan(30);
    // At the new rear position a 94 cm eye can see underneath the raised
    // monitor. Aim past the back of the display from above its top instead.
    const blocked = blockedTopPoints({ position: [0, 1.45, ROOM.monitor.position[2] + .22] });
    expect(blocked.some(point => point.startsWith('dial '))).toBe(true);
    expect(blocked.some(point => point.startsWith('mini '))).toBe(true);
  });
  for (const [name, pose] of [['desktop', FOCUS.projects], ['mobile', MOBILE_FOCUS.projects]]) {
    test(`Given the production monitor and arm, when viewing the Mac mini on ${name}, then its full top and Halo remain visible from the front`, () => {
      const screenNormal = new Vector3(0, -Math.sin(MONITOR_SCREEN.tilt), Math.cos(MONITOR_SCREEN.tilt))
        .applyAxisAngle(new Vector3(0, 1, 0), ROOM.monitor.rotation);
      const toEye = new Vector3(...pose.position).sub(new Vector3(...ROOM.monitor.position));
      expect(toEye.dot(screenNormal)).toBeGreaterThan(0.1);
      expect(blockedTopPoints(pose)).toEqual([]);
    });
  }
  for (const [width, height] of [[1280, 800], [815, 440], [768, 1024], [393, 852], [375, 667]]) {
    test(`Halo and Mac mini clear the monitor and the controls at ${width}×${height}`, () => {
      const dial = new Group();
      dial.rotation.y = ROOM.desk.rotation;
      dial.position.copy(deskPoint(...haloDialPosition));
      const panel = { width: 280, height: 380 };
      const pose = haloDialFocus(dial, width, height, panel.height);
      expect(blockedTopPoints(pose)).toEqual([]);
      const camera = new PerspectiveCamera(focusFov(null, width < 760, width, height), width / height, .015, 60);
      camera.position.set(...pose.position);
      camera.lookAt(...pose.target);
      camera.setViewOffset(width, height, pose.offsetX, pose.offsetY, width, height);
      camera.updateMatrixWorld(true);
      const project = point => {
        const q = dial.localToWorld(new Vector3(...point)).project(camera);
        return { x: (1 + q.x) * width / 2, y: (1 - q.y) * height / 2 };
      };
      const corners = haloPanelBounds.map(project);
      const bounds = { left: Math.min(...corners.map(p => p.x)), right: Math.max(...corners.map(p => p.x)),
        top: Math.min(...corners.map(p => p.y)), bottom: Math.max(...corners.map(p => p.y)) };
      expect(bounds.left).toBeGreaterThan(8);
      expect(bounds.right).toBeLessThan(width - 8);
      expect(bounds.top).toBeGreaterThan(8);
      expect(bounds.bottom).toBeLessThan(height - 8);
      const { left, top } = width < 760 ? { left: width - panel.width - 8, top: height - panel.height - 8 }
        : getRoomControlPanelPosition(project([0, 0, 0]), panel, { width, height }, bounds);
      expect(bounds.bottom < top || bounds.top > top + panel.height ||
        bounds.right < left || bounds.left > left + panel.width).toBe(true);
    });
  }
  test('Given the approved large folio, when entering desktop research, then its camera becomes more top-down at the same distance', () => {
    // Given / When
    const pose = FOCUS.research;
    // Then
    expect(elevation(pose)).toBeCloseTo(62, 2);
    expect(distance(pose)).toBeCloseTo(.66618256, 5);
  });
  test('Given a mobile folio reader, when entering research, then the steeper view preserves its large-paper distance', () => {
    // Given / When
    const pose = MOBILE_FOCUS.research;
    // Then
    expect(elevation(pose)).toBeCloseTo(74, 2);
    expect(distance(pose)).toBeCloseTo(.82921536, 5);
  });
  test('Given the Mac mini, when approaching projects, then its camera moves closer and shows more of its top', () => {
    // Given / When
    const pose = FOCUS.projects;
    // Then
    expect(elevation(pose)).toBeCloseTo(44, 2);
    expect(elevation(MOBILE_FOCUS.projects)).toBeCloseTo(44, 2);
    expect(distance(pose)).toBeCloseTo(.912, 6);
    expect(distance(MOBILE_FOCUS.projects)).toBeCloseTo(1.37, 6);
  });
  for (const viewport of [{ width: 1916, height: 957 }, { width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    test(`Given ${viewport.width}px research viewing, when its panel is placed, then it sits beside the actual projected folio and remains on screen`, () => {
      // Given
      const { width, height } = viewport;
      const camera = new PerspectiveCamera(focusFov('research', false, width, height), width / height, .02, 80);
      camera.position.set(...FOCUS.research.position);
      camera.lookAt(new Vector3(...FOCUS.research.target));
      camera.setViewOffset(width, height, SIDE_READER_SPACE / 2, 0, width, height);
      camera.updateMatrixWorld(true);
      const book = new Group();
      book.position.set(...ROOM.folio.position);
      book.rotation.y = ROOM.folio.rotation;
      book.scale.setScalar(.3);
      book.updateMatrixWorld(true);
      const projected = [-.515, .515].flatMap(x => [-.68, .68].map(z => book.localToWorld(new Vector3(x, .06, z)).project(camera)));
      const right = Math.max(...projected.map(point => (point.x + 1) * width / 2));
      // When
      const left = folioReadingPanelLeft(width, height);
      // Then
      expect(left).toBeCloseTo(Math.min(width - 438, right + 24), 3);
      expect(left + 420).toBeLessThanOrEqual(width - 18);
    });
  }
  test('Given a portrait phone, when the folio panel is positioned, then its existing bottom reader remains in control', () => {
    // Given / When / Then
    expect(folioReadingPanelLeft(360, 800)).toBeUndefined();
  });
  for (const [width, height, panel] of [
    [393, 852, { top: 426, left: 8, width: 377 }],
    [393, 659, { top: 330, left: 8, width: 377 }],
    [812, 375, { top: 8, left: 444, width: 360 }],
  ]) {
    test(`measured ${width}x${height} reader leaves the paper face unobstructed`, () => {
      if (!ACADEMIC_OFFICE) return;
      const view = folioReadingView(width, height, panel);
      const pose = folioReadingPose(width, height);
      const camera = new PerspectiveCamera(view.fov, width / height, .02, 80);
      camera.position.set(...pose.position);
      camera.lookAt(new Vector3(...pose.target));
      camera.setViewOffset(width, height, view.offsetX, view.offsetY, width, height);
      camera.updateMatrixWorld(true);
      const [x, y, z] = ROOM.folio.position;
      for (const dx of [-.125, .125]) for (const dz of [-.177, .177]) {
        const p = new Vector3(x + dx, y + .015, z + dz).project(camera);
        const left = (p.x + 1) * width / 2;
        const top = (1 - p.y) * height / 2;
        expect(left).toBeGreaterThan(12);
        expect(top).toBeGreaterThan(60);
        expect(left).toBeLessThan((width > height ? panel.left : width) - 12);
        expect(top).toBeLessThan((width > height ? height : panel.top) - 12);
      }
    });
  }
  for (const [width, height] of [[375, 812], [390, 844], [667, 375], [812, 375]]) {
    test(`the physical printed folio remains completely clear of the ${width}x${height} compact reader`, () => {
      const view = folioReadingView(width, height), pose = folioReadingPose(width, height);
      const camera = new PerspectiveCamera(view.fov, width / height, .02, 80);
      camera.position.set(...pose.position);
      camera.lookAt(new Vector3(...pose.target));
      camera.setViewOffset(width, height, view.offsetX, view.offsetY, width, height);
      camera.updateMatrixWorld(true);
      const book = new Group();
      book.position.set(...ROOM.folio.position);
      book.rotation.y = ACADEMIC_OFFICE ? Math.PI : ROOM.folio.rotation;
      book.scale.setScalar(ACADEMIC_OFFICE ? .25 : .3);
      book.updateMatrixWorld(true);
      const xs = ACADEMIC_OFFICE ? [-2, .5] : [-.515, .515];
      const zs = ACADEMIC_OFFICE ? [-Math.SQRT2 / 2, Math.SQRT2 / 2] : [-.68, .68];
      const corners = xs.flatMap(x => zs.map(z => book.localToWorld(new Vector3(x, .063, z)).project(camera)));
      const left = Math.min(...corners.map(point => (point.x + 1) * width / 2));
      const right = Math.max(...corners.map(point => (point.x + 1) * width / 2));
      const top = Math.min(...corners.map(point => (1 - point.y) * height / 2));
      const bottom = Math.max(...corners.map(point => (1 - point.y) * height / 2));
      if (ACADEMIC_OFFICE) {
        expect(elevation(pose)).toBeGreaterThan(89.99);
        expect(left).toBeGreaterThanOrEqual(15);
        expect(right).toBeLessThanOrEqual(width - 15);
        expect(top).toBeGreaterThanOrEqual(15);
        expect(bottom).toBeLessThanOrEqual(height - 15);
        expect(right - left).toBeGreaterThan(Math.min(width * .7, height * 1.3));
        return;
      }
      expect(left).toBeGreaterThanOrEqual(15.9);
      expect(top).toBeGreaterThanOrEqual(79.9);
      expect(right - left).toBeGreaterThan(200);
      expect(bottom - top).toBeGreaterThan(270);
      if (width > height) {
        expect(right).toBeLessThanOrEqual(folioReadingPanelLeft(width, height) - 15.9);
        expect(bottom).toBeLessThanOrEqual(height - 15.9);
      } else {
        expect(right).toBeLessThanOrEqual(width - 15.9);
        expect(bottom).toBeLessThanOrEqual(height * .52 - 19.9);
      }
    });
  }
});
