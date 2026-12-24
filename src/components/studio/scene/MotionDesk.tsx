import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import type { Mesh } from 'three';
import { useRenderTier } from './Device';
import { useArrangement } from '../arrangement';
import { useSceneAction } from './useSceneAction';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, LinearFilter, Color, CylinderGeometry, Float32BufferAttribute, SRGBColorSpace, Vector2 } from 'three';
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ROOM, type Point } from './config';
import { DESKER as D, advanceLift, deskLift, deskTravel, toggleLift } from './motionDeskLayout';
import { join, useDisposeGeometry } from './SeatingGeometry';
import { useInteriorMaterial } from './InteriorMaterials';

const oak = new Color('#dcb998');
const pedal = { x: .65, z: D.depth / 2 + .016, tilt: -Math.PI / 4 };

export function motionDeskGeometry(height: number = ROOM.desk.height) {
  if (height < D.minHeight || height > D.maxHeight) throw new RangeError('DSDDM1808 height outside travel');
  const underside = height - D.thickness;
  const base: BufferGeometry[] = [], middle: BufferGeometry[] = [], steel: BufferGeometry[] = [], trim: BufferGeometry[] = [];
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
    base.push(foot);
    for (const end of [-1, 1]) {
      base.push(new CylinderGeometry(.023, .022, .011, 20).translate(x, .0055, end * .305));
    }
    const limits = [lower, lower + .393, lower + .428 + travel, upper];
    for (let i = 0; i < 3; i++) {
      const section = .078 - .009 * i;
      const stage = [base, middle, steel][i];
      const b = limits[i + 1], a = i ? Math.max(lower, b - .393) : lower;
      stage.push(box([section, b - a, section], [x, (a + b) / 2, 0], .003));
      if (i < 2) {
        const sleeve = box([section + .001, .0025, section + .001], [x, b, 0], .001);
        sleeve.setAttribute('color', new Float32BufferAttribute(new Float32Array(sleeve.attributes.position.count * 3).fill(.42), 3));
        stage.push(sleeve);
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
  return { top, base: join(base), middle: join(middle), frame: join(steel), trim: join(trim) };
}

function panelTexture(low: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(.5,.5);
  ctx.fillStyle = '#26282a';
  ctx.fillRect(0, 0, 512, 224);
  ctx.textAlign = 'center';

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
  const print = (number: string) => {
    ctx.fillStyle = '#26282a';
    ctx.fillRect(0,0,512,89);
    ctx.fillStyle = '#f2fcff';
    ctx.font = '600 72px Menlo, monospace';
    ctx.fillText(number,256,78);
  };
  if (low) {
    // One texture upload. Step through centimetres with UVs on slow GPUs.
    const atlas = document.createElement('canvas');
    const steps = Math.round(deskTravel*100);
    const n = Math.ceil(Math.sqrt(steps+1));
    atlas.width = n*128;
    atlas.height = n*56;
    const target = atlas.getContext('2d')!;
    for (let i=0;i<=steps;i++) {
      print(String(ROOM.desk.height*100+i));
      target.drawImage(canvas,(i%n)*128,Math.floor(i/n)*56,128,56);
    }
    const map = new CanvasTexture(atlas);
    map.colorSpace = SRGBColorSpace;
    map.generateMipmaps = false;
    map.minFilter = LinearFilter;
    map.repeat.set(1/n,1/n);
    return { map, update(offset: number) {
      const i = Math.round(offset*100);
      map.offset.set((i%n)/n,1-(Math.floor(i/n)+1)/n);
    } };
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  let displayed = '';
  return { map, update(offset: number) {
    const number = ((ROOM.desk.height+offset)*100).toFixed(1);
    if (number === displayed) return;
    displayed = number;
    print(number);
    map.needsUpdate = true;
  } };
}

export function MotionDesk() {
  const geometry = useMemo(motionDeskGeometry, []);
  useDisposeGeometry(geometry);
  const low = useRenderTier() === 'low';
  const panel = useMemo(()=>panelTexture(low), [low]);
  useEffect(() => () => panel.map.dispose(), [panel]);
  const base = useRef<Mesh>(null), middle = useRef<Mesh>(null);
  const { scene, invalidate, gl } = useThree();
  const lift = deskLift(scene);
  const { editing } = useArrangement();
  const [hovered, setHovered] = useState(false);
  const { handlers } = useSceneAction({
    onHoverChange: setHovered,
    disabled: editing,
    onActivate: () => {
      toggleLift(lift,performance.now());
      gl.domElement.dispatchEvent(new Event('office:motion'));
      invalidate();
    },
  });
  useFrame(() => {
    if (lift.moving) {
      advanceLift(lift,performance.now());
      invalidate();
    }
    base.current!.position.y = -lift.offset;
    middle.current!.position.y = -lift.offset / 2;
    panel.update(lift.offset);
  }, -2);
  const grain = useInteriorMaterial('oak');
  const color = new Color('#95785e');
  color.setRGB(color.r / oak.r, color.g / oak.g, color.b / oak.b);
  const normalScale = new Vector2(.035, .035);
  return <group name="DESKER DSDDM1808 · 1800 × 800" position={[0, D.floor, D.centerZ]}>
    <mesh name="28 mm continuous laminate" geometry={geometry.top} castShadow receiveShadow>
      <meshStandardMaterial map={grain.map} color={color}
        normalMap={grain.normalMap} normalScale={normalScale} roughness={.59} />
    </mesh>
    <mesh ref={base} name="Fixed feet and lower sleeves" geometry={geometry.base} castShadow receiveShadow>
      <meshStandardMaterial color="#333334" roughness={.57} metalness={.15} vertexColors />
    </mesh>
    <mesh ref={middle} name="Telescoping middle sleeves" geometry={geometry.middle} castShadow receiveShadow>
      <meshStandardMaterial color="#333334" roughness={.57} metalness={.15} vertexColors />
    </mesh>
    <mesh name="Powder-coated telescoping columns, twin motors and T-feet" geometry={geometry.frame} castShadow receiveShadow>
      <meshStandardMaterial color="#333334" roughness={.57} metalness={.15} />
    </mesh>
    <mesh name="Glides, column bushings and controller" geometry={geometry.trim} castShadow receiveShadow>
      <meshStandardMaterial color="#272829" roughness={.65} />
    </mesh>
    <mesh {...handlers} name="DESKER height display" rotation={[pedal.tilt, 0, 0]}
      position={[pedal.x, ROOM.desk.height - D.thickness - .0128, pedal.z + .0052]}>
      <planeGeometry args={[.084, .037]} />
      <meshBasicMaterial map={panel.map} toneMapped={false} />
      {hovered && <Html center position={[0,.07,0]} style={{pointerEvents:"none",whiteSpace:"nowrap",padding:"6px 10px",borderRadius:6,background:"#202529",color:"white"}}>Desk height · Sit / Stand</Html>}
    </mesh>
  </group>;
}
