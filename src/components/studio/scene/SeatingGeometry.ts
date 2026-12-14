import { useEffect } from 'react';
import { BoxGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, CylinderGeometry, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from './config';

export const ivory = new Color(.571, .497, .376);

export function useDisposeGeometry(model: Record<string, BufferGeometry>) {
  useEffect(() => () => {
    for (const geometry of Object.values(model)) geometry.dispose();
  }, [model]);
}

function tint(part: BufferGeometry, brightness: number) {
  const colors = new Float32BufferAttribute(new Float32Array(part.attributes.position.count * 3).fill(brightness), 3);
  part.setAttribute('color', colors);
  return colors;
}

export function join(parts: BufferGeometry[]) {
  if (parts.some(part => part.attributes.color)) {
    for (const part of parts) if (!part.attributes.color) tint(part, 1);
  }
  const geometry = mergeGeometries(parts.map(part => part.index ? part.toNonIndexed() : part));
  if (!geometry) throw new Error('Incompatible seating geometry');
  return geometry;
}

export function block(size: Point, center: Point, radius = 0) {
  const geometry = radius ? new RoundedBoxGeometry(...size, 2, radius) : new BoxGeometry(...size);
  return geometry.translate(...center);
}

export function rail(path: Point[], radius: number, closed = false) {
  return new TubeGeometry(new CatmullRomCurve3(path.map(p => new Vector3(...p)), closed), path.length * 3, radius, 6, closed);
}

// Each pad has a convex crown. Pull the fabric in towards the covered buttons
// and tuck the edges under the boxing seam. The upholstered face points up.
export function cushion(width: number, depth: number, thickness: number, columns = 0, rows = 0) {
  const woven = columns === 2;
  const resolution = woven ? 10 : 6;
  const nx = (columns + 1) * resolution, nz = (rows + 1) * resolution;
  const pad = new BoxGeometry(2, 2, 2, nx, 6, nz);
  const vertices = pad.attributes.position;
  const colors = columns ? tint(pad, 1) : null;
  const buttons: Point[] = [];
  for (let i = 1; i <= columns; i++) for (let j = 1; j <= rows; j++) {
    buttons.push([i * 2 / (columns + 1) - 1, 0, j * 2 / (rows + 1) - 1]);
  }
  function crown(x: number, z: number, vertex?: number) {
    let y = thickness * (.5 - .13 * (x ** 4 + z ** 4));
    let shade = 1;
    for (const [u, , v] of buttons) {
      const dx = (x - u) * width, dz = (z - v) * depth;
      const r2 = dx * dx + dz * dz;
      const tuft = Math.exp(-r2 / .006);
      // Woven cushions gather in radiating folds. Leather is stitched in a grid.
      const crease = woven
        ? Math.exp(-r2 / .05) * Math.cos(3 * Math.atan2(dz, dx) + .4) ** 8
        : Math.exp(-Math.min(dx * dx, dz * dz) / .0006 - r2 / .05);
      y -= thickness * (.24 * tuft + .085 * crease);
      shade -= .32 * tuft + .12 * crease;
    }
    if (vertex !== undefined) colors?.setXYZ(vertex, shade, shade, shade);
    return y;
  }
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const inset = .35 * thickness * y ** 4;
    const corner = .035 * x ** 6 * z ** 6;
    vertices.setXYZ(i, x * (width * (1 - corner) - inset) / 2,
      y > 0 ? y * crown(x, z, i) : y * thickness / 2, z * (depth * (1 - corner) - inset) / 2);
  }
  pad.computeVertexNormals();
  const tufts = buttons.map(([x, , z]) => new CylinderGeometry(.009, .012, .009, 10)
    .translate(x * (width - .35 * thickness) / 2, crown(x, z) + .002, z * (depth - .35 * thickness) / 2));
  for (const button of tufts) tint(button, .6);
  return join([pad, ...tufts]);
}

export function seam(width: number, depth: number, radius = .002) {
  const x = width / 2, z = depth / 2;
  const inset = Math.min(x * .35, z * .35, .018);
  const path: Point[] = [];
  for (const sign of [-1, 1]) {
    path.push([sign * x, 0, sign * (z - 2 * inset)], [sign * x, 0, sign * (z - inset)],
      [sign * (x - inset), 0, sign * z], [sign * (x - 2 * inset), 0, sign * z],
      [-sign * (x - 2 * inset), 0, sign * z], [-sign * (x - inset), 0, sign * z],
      [-sign * x, 0, sign * (z - inset)], [-sign * x, 0, sign * (z - 2 * inset)]);
  }
  return rail(path, radius, true);
}

export function starBase(legs: number, radius: number, height: number, casters = false) {
  const chrome: BufferGeometry[] = [new CylinderGeometry(.023, .029, height - .09, 16).translate(0, (height + .09) / 2, 0)];
  const rubber: BufferGeometry[] = [];
  const foot = casters ? .09 : .032;
  for (let i = 0; i < legs; i++) {
    const yaw = 2 * Math.PI * i / legs;
    const spoke = block([.038, .024, radius], [0, 0, radius / 2], .006);
    const vertices = spoke.attributes.position;
    for (let j = 0; j < vertices.count; j++) {
      const t = Math.max(0, vertices.getZ(j) / radius);
      vertices.setX(j, vertices.getX(j) * (1.4 - .8 * t));
      vertices.setY(j, vertices.getY(j) + foot + .066 * (1 - t ** 1.8));
    }
    spoke.computeVertexNormals();
    chrome.push(spoke.rotateY(yaw));
    if (casters) {
      chrome.push(new CylinderGeometry(.012, .012, .052, 8).translate(0, .061, radius).rotateY(yaw));
      for (const x of [-.009, .009]) rubber.push(new CylinderGeometry(.027, .027, .015, 12)
        .rotateZ(Math.PI / 2).translate(x, .027, radius + .013).rotateY(yaw));
    } else {
      rubber.push(new CylinderGeometry(.013, .014, .022, 10).translate(0, .011, radius).rotateY(yaw));
    }
  }
  return { chrome, rubber };
}
