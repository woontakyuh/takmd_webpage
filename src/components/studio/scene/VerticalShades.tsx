import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry, Color, DoubleSide, Float32BufferAttribute, MathUtils, Object3D, PlaneGeometry,
  type BufferGeometry, type InstancedMesh,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ShadePosition } from '../types';
import { useRenderTier } from './Device';
import { bladeCount, bladeWidth, bottom, head, height, placement, runs, shadeStops, travel } from './verticalLayout';

// A shallow crown, folded side edges and a sewn weight pocket catch the light.
// Keep the fabric and bottom hem together in the same draw.
function cloth(face: boolean, low: boolean) {
  // The opaque low-tier seam needs one quad, not a translucent ripple.
  const columns = low ? (face ? 1 : 4) : (face ? 12 : 8);
  const rows = low ? [0, height] : [0, .005, .036, .038, .041, .32, height - .043, height - .038, height - .005, height];
  const g = new PlaneGeometry(1, 1, columns, rows.length - 1);
  const v = g.attributes.position;
  const rgb = new Float32BufferAttribute(new Float32Array(v.count * 3), 3);
  for (let i = 0; i < v.count; i++) {
    const u = i % (columns + 1) / columns;
    const h = rows[rows.length - 1 - Math.floor(i / (columns + 1))];
    const edge = Math.abs(u - .5) * 2;
    const hem = h === .038 || h === height - .038;
    const lobe = Math.sin(Math.PI * u);
    const z = face ? .010 * lobe : .0024 * lobe + .0014 * (u - .5);
    const depth = z + (hem ? .0007 : 0);
    const tone = low ? (face ? .92 : 1 - .31 * edge ** 4) : (1 - .46 * edge ** 6) * (hem ? .76 : h < .038 ? .93 : 1)
      * (h > height - .042 ? .80 : 1) * (face ? .6 + .4 * lobe : 1);
    v.setXYZ(i, (u - .5) * (face ? 1 : bladeWidth), h - height / 2, depth);
    rgb.setXYZ(i, tone, tone, tone);
  }
  g.setAttribute('color', rgb);
  g.computeVertexNormals();
  return g;
}

function railGeometry() {
  const parts: BufferGeometry[] = [];
  for (const row of runs) {
    const { x, z, yaw } = placement(row, (row.count - 1) / 2, 1);
    for (const [width, h, y, offset, color] of [
      [.094, .016, head + .014, .006, '#e2ded5'],
      [.029, .003, head + .005, 0, '#544f46'],
      [.006, .005, head + .004, .048, '#c2bdb3'],
    ] as const) {
      const box = new BoxGeometry(row.step * row.count, h, width).rotateY(yaw);
      const tint = new Color(color);
      const colors = new Float32Array(box.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      box.setAttribute('color', new Float32BufferAttribute(colors, 3));
      parts.push(box.translate(x + Math.sin(yaw) * offset, y, z + Math.cos(yaw) * offset));
    }
  }
  const result = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return result;
}

export function VerticalShades({ position, night, reducedMotion }: {
  position: ShadePosition; night: boolean; reducedMotion: boolean;
}) {
  const lift = shadeStops[position];
  const vanes = useRef<InstancedMesh>(null);
  const veil = useRef<InstancedMesh>(null);
  const low = useRenderTier() === 'low';
  const invalidate = useThree(state => state.invalidate);
  const current = useRef<number>(lift);
  const geometry = useMemo(() => ({ vanes: cloth(false, low), face: cloth(true, low), rail: railGeometry() }), [low]);
  useEffect(() => () => Object.values(geometry).forEach(g => g.dispose()), [geometry]);

  useLayoutEffect(() => {
    const blades = vanes.current!;
    const fabric = veil.current!;
    const transform = new Object3D();
    const from = current.current;
    const duration = reducedMotion ? 0 : Math.abs(lift - from) * 1580;
    const start = performance.now();
    let request = 0;
    function advance(now: number) {
      const t = duration ? Math.min(1, (now - start) / duration) : 1;
      current.current = MathUtils.lerp(from, lift, MathUtils.smootherstep(t, 0, 1));
      const { pack, degrees } = travel(current.current);
      const angle = MathUtils.degToRad(degrees);
      let i = 0;
      for (const row of runs) {
        for (let j = 0; j < row.count; j++, i++) {
          const { x, z, yaw } = placement(row, j, pack);
          // Beyond the final mullion the hem falls back toward the glass
          // behind the guitar amplifier. Keep the head fixed in the track.
          const fall = row.rear ? 0 : .055 * MathUtils.smoothstep(z, 2.12, 2.48);
          transform.position.set(x + fall / 2, bottom + height / 2, z);
          transform.rotation.set(0, yaw + row.direction * angle, 0);
          transform.scale.set(1, 1, 1);
          transform.updateMatrix();
          transform.matrix.elements[4] += fall / height;
          blades.setMatrixAt(i, transform.matrix);
          // A scalloped face spans the carriers. On software renderers use
          // narrow opaque pleats at the joints and leave the gaps clear.
          const depth = .004 + bladeWidth / 2 * Math.sin(angle);
          const width = row.step * pack;
          transform.position.set(x + fall / 2 + Math.sin(yaw) * depth, bottom + height / 2, z + Math.cos(yaw) * depth);
          transform.rotation.set(0, yaw, 0);
          transform.scale.set(low ? Math.min(.014, width) : width, 1, pack);
          transform.updateMatrix();
          transform.matrix.elements[4] += fall / height;
          fabric.setMatrixAt(i, transform.matrix);
        }
      }
      for (const mesh of [blades, fabric]) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;
      }
      blades.userData.angle = degrees;
      blades.userData.pack = pack;
      blades.userData.animating = t < 1;
      invalidate();
      if (t < 1) request = requestAnimationFrame(advance);
    }
    advance(start);
    return () => cancelAnimationFrame(request);
  }, [lift, low, reducedMotion, invalidate]);

  return <group name="Vertical window treatment">
    <mesh name="Recessed shade tracks" geometry={geometry.rail}>
      <meshStandardMaterial vertexColors roughness={.53} metalness={.18} />
    </mesh>
    <instancedMesh ref={vanes} name="Vertical vanes" args={[geometry.vanes, undefined, bladeCount]}>
      <meshStandardMaterial vertexColors side={DoubleSide} color="#eeeae2" roughness={.93} />
    </instancedMesh>
    <instancedMesh ref={veil} name="Pleated sheer face" args={[geometry.face, undefined, bladeCount]} renderOrder={1}>
      <meshStandardMaterial vertexColors color="#fcfaf4" side={DoubleSide} roughness={1}
        transparent={!low} opacity={low ? 1 : night ? .14 : .38} depthWrite={low} forceSinglePass />
    </instancedMesh>
  </group>;
}
