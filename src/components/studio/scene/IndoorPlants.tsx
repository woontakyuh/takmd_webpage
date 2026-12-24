import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, LatheGeometry,
  Matrix3, Matrix4, Quaternion, Vector2, Vector3, type InstancedMesh,
} from 'three';
import { join, useDisposeGeometry } from './SeatingGeometry';
import { useRenderTier } from './Device';
import { planters } from './interiorTone';

type Leaf = { matrix: Matrix4; color: Color };
const up = new Vector3(0, 1, 0);

function paint(piece: BufferGeometry, hex: string) {
  const color = new Color(hex);
  const rgb = new Float32BufferAttribute(new Float32Array(piece.attributes.position.count * 3), 3);
  for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, color.r, color.g, color.b);
  return piece.setAttribute('color', rgb);
}

function blade(fig: boolean, low: boolean) {
  const rows = low ? (fig ? 9 : 3) : (fig ? 21 : 4);
  const columns = low
    ? (fig ? [-1, -.04, 0, .04, 1] : [-1, 1])
    : (fig ? [-1, -.77, -.43, -.023, 0, .023, .43, .77, 1] : [-1, 0, 1]);
  const positions = [], colors = [], indices = [];
  for (let row = 0; row <= rows; row++) {
    const t = row / rows;
    const span = Math.sin(Math.PI * t);
    const width = fig ? Math.pow(span, .44) * (.87 - .18 * Math.sin(6.28 * t - .6)) : Math.pow(span, .72);
    for (const x of columns) {
      const edge = Math.abs(x);
      const vein = fig && (x === 0 || (row % 3 === 0 && edge < .8));
      const light = vein ? (x === 0 ? 1.68 : 1.18) : .77 + .32 * t + .12 * edge;
      colors.push(light, light, vein ? light * .8 : light);
      const y = (fig ? .23 : .085) * span - .16 * Math.pow(t, 3) +
        edge * width * (.07 + (fig ? .062 * Math.sin(21 * t + x * 1.8) : .015));
      positions.push(width * x, y, t + (fig ? edge * .075 * span : 0));
      if (row > 0 && x !== -1) {
        const i = positions.length / 3 - 1, j = i - columns.length;
        if (!low || row < rows) indices.push(j - 1, i - 1, i);
        if (!low || row > 1) indices.push(j - 1, i, j);
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setIndex(indices);
  shape.setAttribute('position', new Float32BufferAttribute(positions, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  return shape;
}

function bakeLeaves(shape: BufferGeometry, items: Leaf[]) {
  const { position, normal, color } = shape.attributes;
  const count = items.length * position.count;
  const positions = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const normals = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const colors = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const indices: number[] = [];
  const v = new Vector3(), transform = new Matrix3();
  const index = shape.getIndex()!;
  let offset = 0;
  for (const leaf of items) {
    transform.getNormalMatrix(leaf.matrix);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(leaf.matrix);
      positions.setXYZ(offset + i, v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).applyNormalMatrix(transform);
      normals.setXYZ(offset + i, v.x, v.y, v.z);
      colors.setXYZ(offset + i, color.getX(i) * leaf.color.r, color.getY(i) * leaf.color.g, color.getZ(i) * leaf.color.b);
    }
    for (let i = 0; i < index.count; i++) indices.push(offset + index.getX(i));
    offset += position.count;
  }
  return new BufferGeometry().setIndex(indices).setAttribute('position', positions)
    .setAttribute('normal', normals).setAttribute('color', colors);
}

export function botanicalModel(low = false, withFig = true) {
  let seed = 788;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const solids: BufferGeometry[] = [];
  const olive: Leaf[] = [], fig: Leaf[] = [];
  function canopyPoint(point: Vector3) {
    const { center, spread } = canopy;
    return point.clone().lerp(center, 1 - spread).setY(point.y);
  }
  function branch(a: Vector3, b: Vector3, start: number, end: number, color = '#68523d') {
    a = canopyPoint(a);
    b = canopyPoint(b);
    const axis = b.clone().sub(a);
    const piece = new CylinderGeometry(end, start, axis.length(), start > .015 ? 9 : 5);
    piece.applyQuaternion(new Quaternion().setFromUnitVectors(up, axis.normalize()));
    piece.translate(...a.clone().lerp(b, .5).toArray());
    solids.push(paint(piece, color));
  }
  function pot(x: number, z: number, radius: number, height: number) {
    const outline = [[0,0],[.71,0],[.72,.04],[.78,.055],[.98,.84],[1,.94],[1,.99],[.97,1],[.9,1],[.9,.88]];
    const profile = outline.map(([w,h]) => new Vector2(w * radius, h * height));
    solids.push(paint(new LatheGeometry(profile, 36).translate(x, .0185, z), '#c6bba6'));
    solids.push(paint(new CylinderGeometry(.918 * radius, .91 * radius, .012, 36)
      .translate(x, .0185 + .907 * height, z), '#413328'));
    return new Vector3(x, .0185 + .9 * height, z);
  }
  function leaf(list: Leaf[], base: Vector3, angle: number, pitch: number, length: number, width: number) {
    const twist = (random() - .5) * (list === fig ? .74 : 1.65);
    const rot = new Quaternion().setFromEuler(new Euler(-pitch, angle, twist, 'YXZ'));
    const matrix = new Matrix4().compose(base, rot, new Vector3(width, length, length));
    matrix.scale(new Vector3().setScalar(canopy.spread));
    matrix.setPosition(canopyPoint(base));
    const color = list === fig ? new Color('#355338').lerp(new Color('#75994f'), random() * .8)
      : new Color('#3e542f').lerp(new Color('#96a373'), random() ** 1.7);
    list.push({matrix, color});
  }
  const tree = pot(...planters.olive);
  const canopy = { center: tree, spread: .46 };
  const trunk = [tree, tree.clone().add(new Vector3(-.047, .31, .079)),
    tree.clone().add(new Vector3(.048, .62, .085)), tree.clone().add(new Vector3(.018, 1.01, .09)),
    tree.clone().add(new Vector3(.056, 1.36, .11))];
  const curve = new CatmullRomCurve3(trunk);
  for (let i = 0; i < 20; i++) branch(curve.getPoint(i/20), curve.getPoint((i+1)/20), .03 - .0012*i, .0288 - .0012*i);
  function offset(base: Vector3, a: number, r: number, rise: number) {
    return base.clone().add(new Vector3(Math.sin(a)*r, rise, Math.cos(a)*r));
  }
  for (let i = 0; i < 14; i++) {
    const level = 1.25 + i * .18;
    const a = 2.4 * i;
    const start = curve.getPoint(level / 4);
    const fork = offset(start, a, .11 + random()*.095, .16 + random()*.09);
    branch(start, fork, .012, .006);
    for (let j = -1; j <= 1; j++) {
      const direction = a + j * .91;
      const tip = offset(fork, direction, .10 + random()*.09, .11 + random()*.19);
      branch(fork, tip, .006, .0028);
      for (let k = 0; k < 4; k++) {
        const p = fork.clone().lerp(tip, .26 + .24*k);
        const yaw = direction + (k % 2 ? 1 : -1) * (.4 + random());
        const end = offset(p, yaw, .08 + random()*.069, .045 + random()*.166);
        branch(p, end, .0028, .0008, '#706537');
        for (let m = 0; m < 6; m++) {
          const base = p.clone().lerp(end, .08 + .18*m);
          for (const sign of [-1,1]) leaf(olive, base, yaw + sign * (.65 + random()*.84),
            random() * 1.12 - .18 + .06*m, .062 + random()*.059, .009 + random()*.007);
        }
      }
    }
  }
  if (withFig) {
    const root = pot(...planters.fig);
    canopy.center = root;
    canopy.spread = .59;
    for (const [a, height, count] of [[.25,.94,11], [3.72,.69,8]]) {
      const fork = offset(root, a, .088, .34);
      const crown = offset(fork, a + .5, .054, height - .34);
      branch(root, fork, .019, .014);
      branch(fork, crown, .014, .006);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1), yaw = i*2.4 + a;
        const p = fork.clone().lerp(crown, t);
        const q = offset(p, yaw, .075, .039);
        branch(p, q, .006, .003, '#596336');
        leaf(fig, q, yaw, -.37 + t * 1.43 + .12 * random(), .24 + random()*.081, .094 + random()*.042);
      }
    }
  }
  function foliage(items: Leaf[]) {
    const shape = blade(items === fig, low);
    return low ? bakeLeaves(shape, items) : shape;
  }
  return { geometry: { solids: join(solids), olive: foliage(olive), fig: withFig ? foliage(fig) : new BufferGeometry() }, olive, fig };
}

function Leaves({ items, shape }: { items: Leaf[]; shape: BufferGeometry }) {
  const low = useRenderTier() === 'low';
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach(({matrix, color}, index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  const material = <meshStandardMaterial vertexColors side={DoubleSide} roughness={.71} />;
  return low ? <mesh geometry={shape} receiveShadow>{material}</mesh>
    : <instancedMesh ref={ref} args={[shape, undefined, items.length]} castShadow receiveShadow>{material}</instancedMesh>;
}

export default function IndoorPlants() {
  const low = useRenderTier() === 'low';
  const { geometry, olive } = useMemo(() => botanicalModel(low, false), [low]);
  useDisposeGeometry(geometry);
  return <group name="Olive tree in library end bay">
    <mesh geometry={geometry.solids} castShadow={!low} receiveShadow><meshStandardMaterial vertexColors roughness={.89} /></mesh>
    <Leaves items={olive} shape={geometry.olive} />
  </group>;
}
