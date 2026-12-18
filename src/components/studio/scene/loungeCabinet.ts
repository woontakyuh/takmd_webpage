import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  LatheGeometry,
  Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cabinetU, brass, dark, edge, walnut, whisky, type Finish } from './loungeFinish';
import { plan } from './officePlan';

// The door has its own pivot and the case remains stationary.
function assembly() {
  const pieces: BufferGeometry[] = [];
  function put(g: BufferGeometry, x: number, y: number, z: number, finish: Finish) {
    const flat = g.index ? g.toNonIndexed() : g;
    if (flat !== g) g.dispose();
    flat.clearGroups();
    const uv = flat.attributes.uv;
    const vertices = flat.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const u = .5 + vertices.getX(i) + vertices.getZ(i) * .5;
      const v = .19 + vertices.getY(i) + vertices.getZ(i) * .37;
      uv.setXY(i, cabinetU(finish, u), v);
    }
    pieces.push(flat.translate(x, y, z));
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish, r = 0) {
    put(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), x, y, z, finish);
  }
  function post(x: number, y: number, z: number, r: number, h: number, color: Finish, top = r) {
    put(new CylinderGeometry(top, r, h, 12), x, y, z, color);
  }
  function join() {
    const g = mergeGeometries(pieces);
    pieces.forEach((p) => p.dispose());
    return g;
  }
  return { box, post, put, join };
}

// Local +Z faces the desk. Keep the door and the case as two rigid draws.
export const doorPivot = [-0.203, 0, 0.302] as const;
export function makeCabinet(door: boolean) {
  const { box, post, put, join } = assembly();
  const [w, h, d] = plan.size;
  if (door) {
    box(0, 0.34, 0.302, 0.405, 0.49, 0.021, dark, 0.004);
    for (let j = 0; j < 34; j++) box(-0.1947 + j * 0.0118, 0.34, 0.314, 0.0085, 0.485, 0.008, walnut, 0.002);
    box(0.158, 0.402, 0.328, 0.009, 0.117, 0.022, brass, 0.002);
    return join().translate(-doorPivot[0], 0, -doorPivot[2]);
  }
  for (const x of [-0.17, 0.17])
    for (const z of [-0.264, 0.264]) {
      post(x, 0.042, z, 0.012, 0.076, dark, 0.017);
      post(x, 0.006, z, 0.013, 0.012, brass);
    }
  box(0, 0.081, 0, 0.438, 0.026, 0.63, dark, 0.006);
  for (const x of [-0.214, 0.214]) box(x, 0.34, 0, 0.021, 0.505, 0.634, walnut, 0.004);

  box(0, h - 0.012, 0, w, 0.024, d, walnut, 0.009);
  box(0, 0.578, 0, 0.415, 0.017, 0.607, edge);
  box(0, 0.124, 0.259, 0.368, 0.005, 0.005, brass);
  for (const x of [-0.181, 0.181]) post(x, 0.109, 0.259, 0.003, 0.032, brass);
  put(new LatheGeometry([
    [0, 0.025],
    [0.016, 0.025],
    [0.03, 0.034],
    [0.032, 0.043],
    [0, 0.043],
  ].map(([x, y]) => new Vector2(x, y)), 32), .119, h, -.174, whisky);
  return join();
}

export function tumbler() {
  return new LatheGeometry([
    [0, 0],
    [0.024, 0],
    [0.025, 0.008],
    [0.015, 0.021],
    [0.031, 0.034],
    [0.033, 0.048],
    [0.028, 0.066],
    [0.021, 0.092],
    [0.022, 0.114],
    [0.021, 0.115],
    [0.019, 0.114],
    [0.019, 0.091],
    [0.026, 0.066],
    [0.03, 0.049],
    [0.028, 0.035],
    [0.013, 0.025],
    [0, 0.025],
  ].map(([x, y]) => new Vector2(x, y)), 32);
}
