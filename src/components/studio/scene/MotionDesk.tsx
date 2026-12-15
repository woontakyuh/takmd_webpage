import { useEffect, useMemo } from 'react';
import { CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, SRGBColorSpace, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bulbOffset, lampAngle, lampPosition } from './BankersLamp';
import { useRenderTier } from './Device';
import { ROOM, type Point } from './config';
import { DESKER as D } from './motionDeskLayout';
import { join, useDisposeGeometry } from './SeatingGeometry';
import { useInteriorMaterial } from './InteriorMaterials';

const oak = new Color('#dcb998');
const pedal = { x: .65, z: D.depth / 2 + .016, tilt: -Math.PI / 4 };

export function motionDeskGeometry(height: number = ROOM.desk.height) {
  if (height < D.minHeight || height > D.maxHeight) throw new RangeError('DSDDM1808 height outside travel');
  const underside = height - D.thickness;
  const steel: BufferGeometry[] = [], trim: BufferGeometry[] = [];
  const box = (size: Point, center: Point, r = .002) =>
    new RoundedBoxGeometry(...size, 1, r).translate(...center);
  const top = box([D.width, D.thickness, D.depth], [0, height - D.thickness / 2, 0], .003);
  const { position, uv, normal } = top.attributes;
  for (let i = 0; i < position.count; i++) {
    const side = Math.abs(normal.getX(i)) > .5;
    const face = Math.abs(normal.getY(i)) > .5;
    const u = side ? position.getZ(i) : position.getX(i);
    const v = face ? position.getZ(i) : position.getY(i) - height;
    uv.setXY(i, .5 + u / D.width, .5 + v / D.width);
  }
  const lower = .049, upper = underside - .066;
  const travel = (height - D.minHeight) / 2;
  for (const side of [-1, 1]) {
    const x = side * D.legX;
    const foot = box([D.footWidth, .038, D.footDepth], [x, .03, 0], .005);
    const p = foot.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      if (Math.abs(z) > D.footDepth / 2 - .02) {
        p.setZ(i, z - Math.sign(z) * (p.getY(i) - .011) * .65);
      }
    }
    foot.computeVertexNormals();
    steel.push(foot);
    for (const end of [-1, 1]) {
      trim.push(new CylinderGeometry(.023, .022, .011, 20).translate(x, .0055, end * .305));
    }
    const limits = [lower, lower + .393, lower + .428 + travel, upper];
    for (let i = 0; i < 3; i++) {
      const section = .078 - .009 * i;
      const a = limits[i], b = limits[i + 1];
      steel.push(box([section, b - a, section], [x, (a + b) / 2, 0], .003));
      if (i < 2) {
        const sleeve = box([section + .001, .0025, section + .001], [x, b, 0], .001);
        sleeve.setAttribute('color', new Float32BufferAttribute(new Float32Array(sleeve.attributes.position.count * 3).fill(.42), 3));
        steel.push(sleeve);
      }
    }
    steel.push(box([.08, .066, .226], [x, underside - .033, -.045], .006),
      box([.099, .012, .663], [x, underside - .006, 0]),
      box([.016, .036, .634], [x + side * .04, underside - .022, 0]));
    for (const end of [-1, 1]) {
      steel.push(box([.562, .046, .035], [side * .464, underside - .03, end * .055]));
    }
  }
  for (const z of [-.055, .055]) steel.push(box([.45, .039, .029], [0, underside - .03, z]));
  trim.push(box([.33, .034, .08], [0, underside - .018, 0], .006));
  steel.push(box([.80, .004, .224], [0, underside - .138, -.261]),
    box([.80, .119, .004], [0, underside - .078, -.151]),
    box([.80, .074, .004], [0, underside - .101, -.371]));
  for (const side of [-1, 1]) {
    steel.push(box([.035, .136, .005], [side * .375, underside - .068, -.18]),
      box([.035, .006, .09], [side * .375, underside - .003, -.213]));
  }
  trim.push(box([.082, .014, .078], [pedal.x, underside - .007, .37], .004),
    new RoundedBoxGeometry(.094, .045, .014, 2, .006).rotateX(pedal.tilt)
      .translate(pedal.x, underside - .018, pedal.z));
  return { top, frame: join(steel), trim: join(trim) };
}

function panelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#26282a';
  ctx.fillRect(0, 0, 512, 224);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2fcff';
  ctx.font = '600 72px Menlo, monospace';
  ctx.fillText((ROOM.desk.height * 100).toFixed(1), 256, 78);
  ctx.fillStyle = '#c6c7c6';
  ctx.font = '500 24px Arial';
  ctx.fillText('D E S K E R', 256, 115);
  ctx.fillStyle = '#9dd8d6';
  ctx.fillRect(38, 129, 436, 4);
  ctx.font = 'bold 40px Arial';
  for (const [i, icon] of ['◷', '↕', '★'].entries()) {
    ctx.fillStyle = '#3a3c3e';
    ctx.fillRect(64 + i * 130, 145, 124, 72);
    ctx.fillStyle = '#c6c7c6';
    ctx.fillText(icon, 126 + i * 130, 195);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function lampPool() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.width / D.width;
  const x = canvas.width / 2 + (lampPosition[0] + Math.sin(lampAngle) * bulbOffset) * scale;
  const y = canvas.height / 2 - (lampPosition[2] - D.centerZ + Math.cos(lampAngle) * bulbOffset) * scale;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, .52 * scale);
  glow.addColorStop(0, 'white');
  glow.addColorStop(.4, '#666');
  glow.addColorStop(.72, '#191919');
  glow.addColorStop(1, 'black');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return new CanvasTexture(canvas);
}

export function MotionDesk({ night }: { night: boolean }) {
  const low = useRenderTier() === 'low';
  const pool = useMemo(() => low ? lampPool() : null, [low]);
  useEffect(() => () => pool?.dispose(), [pool]);
  const geometry = useMemo(motionDeskGeometry, []);
  useDisposeGeometry(geometry);
  const panel = useMemo(panelTexture, []);
  useEffect(() => () => panel.dispose(), [panel]);
  const grain = useInteriorMaterial('oak');
  const color = new Color('#95785e');
  color.setRGB(color.r / oak.r, color.g / oak.g, color.b / oak.b);
  const normalScale = new Vector2(.035, .035);
  return <group name="DESKER DSDDM1808 · 1800 × 800" position={[0, D.floor, D.centerZ]}>
    <mesh name="28 mm continuous laminate" geometry={geometry.top} castShadow receiveShadow>
      <meshStandardMaterial key={pool?.uuid ?? 'lit'} map={grain.map} color={color}
        emissiveMap={pool} emissive="#88512a" emissiveIntensity={pool && night ? 1 : 0}
        normalMap={grain.normalMap} normalScale={normalScale} roughness={.59} />
    </mesh>
    <mesh name="Powder-coated telescoping columns, twin motors and T-feet" geometry={geometry.frame} castShadow receiveShadow>
      <meshStandardMaterial color="#333334" roughness={.57} metalness={.15} vertexColors />
    </mesh>
    <mesh name="Glides, column bushings and controller" geometry={geometry.trim} castShadow receiveShadow>
      <meshStandardMaterial color="#272829" roughness={.65} />
    </mesh>
    <mesh name="Height display · 75.5 cm" rotation={[pedal.tilt, 0, 0]}
      position={[pedal.x, ROOM.desk.height - D.thickness - .0128, pedal.z + .0052]}>
      <planeGeometry args={[.084, .037]} />
      <meshBasicMaterial map={panel} toneMapped={false} />
    </mesh>
  </group>;
}
