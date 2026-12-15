import { useEffect, useMemo } from 'react';
import { BoxGeometry, Color, CylinderGeometry, Float32BufferAttribute } from 'three';
import type { BufferGeometry, Texture } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from './config';

// Millimetres, with the doors facing -Z. The top and feet share the room's Y datum.
function consoleGeometry() {
  const parts: BufferGeometry[] = [];
  const oak = new Color('#c6a37a');
  function add(piece: BufferGeometry, shade: number, vertical = false) {
    const geometry = piece.index ? piece.toNonIndexed() : piece;
    const { uv } = geometry.attributes;
    const colors = new Float32BufferAttribute(new Float32Array(uv.count * 3), 3);
    const color = oak.clone().multiplyScalar(shade);
    for (let i = 0; i < uv.count; i++) {
      colors.setXYZ(i, color.r, color.g, color.b);
      if (vertical) uv.setXY(i, uv.getY(i), uv.getX(i));
    }
    geometry.setAttribute('color', colors);
    parts.push(geometry);
  }
  function board(size: Point, center: Point, shade: number, radius = 3) {
    const part = radius ? new RoundedBoxGeometry(...size, 1, radius) : new BoxGeometry(...size);
    add(part.translate(...center), shade, size[1] > size[0]);
  }

  board([1460, 23, 450], [0, 518.5, 0], 1.08, 5);
  board([1450, 20, 442], [0, 172, 0], .89);
  board([1410, 325, 420], [0, 344.5, 8], .12, 0);
  for (const side of [-1, 1]) {
    board([20, 325, 442], [side * 715, 344.5, 0], .96);
    board([460, 317, 15], [side * 471, 344.5, -210], 1.02);
    const x = side * 280;
    add(new CylinderGeometry(17, 19, 3, 24).rotateX(-Math.PI / 2).translate(x, 346, -219), .71);
    add(new CylinderGeometry(13, 14, 1, 24).rotateX(-Math.PI / 2).translate(x, 346, -221), .085);

    board([1180, 36, 23], [0, 144, side * 148], .63);
    board([28, 36, 296], [side * 590, 144, 0], .63);
    for (const end of [-1, 1]) {
      const leg = new CylinderGeometry(26, 14, 143.5, 16);
      const vertices = leg.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        const outward = .5 - vertices.getY(i) / 143.5;
        vertices.setX(i, vertices.getX(i) + side * (590 + 38 * outward));
        vertices.setZ(i, vertices.getZ(i) + end * (148 + 19 * outward));
      }
      leg.computeVertexNormals();
      add(leg.translate(0, 90.25, 0), .78, true);
    }
  }
  for (let i = -12; i <= 12; i++) {
    board([16, 317, 15], [i * 19, 344.5, -210], .85 + .055 * Math.cos(i * 7), 0);
  }
  return mergeGeometries(parts);
}

export function StereoConsole({ wood }: { readonly wood: Texture }) {
  const geometry = useMemo(consoleGeometry, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh name="Freestanding oak stereo console" position={[0, 0, 3.061]} scale={.001}
    geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial vertexColors map={wood} roughness={.49} />
  </mesh>;
}
