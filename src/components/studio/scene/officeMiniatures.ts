import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute,
  Quaternion, Shape, SphereGeometry, Vector3,
} from 'three';
import type { Camera } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import packed from './office-miniatures.json';

const distances = { spine: 1.65, coat: 1.8, pig: 1.3, scope: 1.3, mouse: .85, guitar: 1.9 };
export type Miniature = keyof typeof distances;
type Point = readonly [number, number, number];

export function nearMiniature(camera: Camera, center: Vector3, item: Miniature) {
  if (camera.position.distanceToSquared(center) > distances[item] ** 2) return false;
  center.project(camera);
  return Math.abs(center.x) <= 1 && Math.abs(center.y) <= 1 && Math.abs(center.z) <= 1;
}

function specimen(name: keyof typeof packed, height: number) {
  const { vertices, faces } = packed[name];
  const bytes = Uint8Array.from(atob(vertices), c => c.charCodeAt(0));
  const index = Uint8Array.from(atob(faces), c => c.charCodeAt(0));
  const xyz = [], colors = [], tint = new Color();
  const size = name === 'spine' ? [height * .658, height, height * .611]
    : name === 'pig' ? [.33, .1975, .36] : [.282, .9, .524];
  for (let i = 0; i < bytes.length; i += 5) {
    xyz.push((bytes[i] / 255 - .5) * size[0], bytes[i + 1] / 255 * size[1], (bytes[i + 2] / 255 - .5) * size[2]);
    const rgb = bytes[i + 3] + 256 * bytes[i + 4];
    tint.setRGB((rgb >> 11) / 31, ((rgb >> 5) & 63) / 63, (rgb & 31) / 31).convertSRGBToLinear();
    if (name === 'pig' && tint.r < .4) tint.setHex(0xf4c6c8);
    colors.push(tint.r, tint.g, tint.b);
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  mesh.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const facesDecoded = [];
  let last = 0;
  for (let i = 0; i < index.length; i++) {
    const low = index[i];
    const delta = low < 128 ? low : (low & 127) | (index[++i] << 7);
    last += (delta >>> 1) ^ -(delta & 1);
    facesDecoded.push(last);
  }
  mesh.setIndex(facesDecoded);
  mesh.computeVertexNormals();
  if (name === 'coat') mesh.translate(.0126, -.877, -.001);
  if (name === 'pig') mesh.rotateY(Math.PI / 2);
  return mesh;
}

export function miniatureGeometry(item: Miniature, spineHeight: number) {
  if (item === 'spine') return specimen(item, spineHeight);
  const pieces: BufferGeometry[] = [];
  function add(source: BufferGeometry, hex?: number) {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.deleteAttribute('uv');
    if (hex !== undefined) {
      const color = new Color(hex);
      const rgb = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
      geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    }
    pieces.push(geometry);
  }
  const oval = (p: Point, r: Point, color: number) => add(new SphereGeometry(1, 14, 9).scale(...r).translate(...p), color);
  const box = (p: Point, size: Point, color: number) => add(new BoxGeometry(...size).translate(...p), color);
  function rod(a: Point, b: Point, radius: number, color: number, end = radius) {
    const delta = new Vector3(...b).sub(new Vector3(...a));
    const body = new CylinderGeometry(end, radius, delta.length(), 10);
    body.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize()));
    add(body.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
  }
  const silver = 0xcad0cf, black = 0x252526;
  if (item === 'coat') {
    add(specimen(item, spineHeight));
    rod([0, -.104, 0], [0, -.011, 0], .004, black);
    for (let i = 0; i < 9; i++) {
      const hook = (t: number): Point => [0, -.01 + .032 * Math.sin(t * Math.PI / 8), -.026 + .026 * Math.cos(t * Math.PI / 8)];
      rod(hook(i), hook(i + 1), .0035, black);
    }
  } else if (item === 'pig') {
    add(specimen(item, spineHeight));
    for (const z of [-.041, .041]) oval([.149, .114, z], [.006, .006, .006], 0x493430);
    oval([.174, .079, 0], [.009, .018, .027], 0xeb9b94);
    for (const z of [-.009, .009]) oval([.182, .079, z], [.002, .004, .003], 0x955756);
  } else if (item === 'mouse') {
    oval([0, .008, 0], [.043, .008, .064], 0x383a3b);
    oval([.004, .025, .004], [.039, .025, .06], 0xaab0b7);
    oval([-.028, .014, .008], [.016, .011, .039], 0x858e95);
    box([.005, .038, -.031], [.011, .006, .026], black);
    rod([.001, .04, -.03], [.009, .04, -.03], .008, silver);
    rod([-.027, .028, -.024], [-.027, .028, -.009], .005, silver);
    oval([.005, .05, -.003], [.001, .001, .002], 0x41ec41);
  } else if (item === 'scope') {
    for (const x of [-.052, .052]) {
      rod([x, .026, -.094], [x, .026, x < 0 ? .173 : .184], x < 0 ? .0034 : .0022, silver);
      rod([x, .026, -.145], [x, .026, -.075], .009, 0x989da2, .006);
      rod([x, .026, -.113], [x, .026, -.09], .012, silver);
      rod([x, .026, -.169], [x, .026, -.142], x < 0 ? .009 : .019, x < 0 ? silver : black, .008);
    }
    rod([.047, .026, -.105], [.011, .033, -.116], .005, silver);
    rod([-.091, .027, -.095], [-.013, .027, -.095], .004, silver);
    for (const x of [-.074, -.03]) {
      rod([x, .021, -.095], [x, .037, -.095], .006, 0x8a9396);
      rod([x, .037, -.095], [x, .055, -.105], .002, 0x414b52);
    }
  } else {
    const body = new Shape();
    body.moveTo(-.006, .126);
    body.bezierCurveTo(-.18, .105, -.19, .25, -.135, .327);
    body.bezierCurveTo(-.09, .401, -.153, .435, -.111, .538);
    body.bezierCurveTo(-.064, .606, -.079, .404, .021, .446);
    body.bezierCurveTo(.085, .49, .079, .51, .111, .482);
    body.bezierCurveTo(.149, .438, .085, .39, .139, .302);
    body.bezierCurveTo(.21, .168, .111, .115, -.006, .126);
    const plate = new ExtrudeGeometry(body, { depth: .041, bevelSize: .006, bevelThickness: .006, bevelSegments: 2, curveSegments: 8 });
    add(plate.translate(0, 0, -.024), 0x752b1a);
    oval([0, .28, .024], [.139, .14, .006], 0xbe5832);
    oval([.018, .315, .03], [.082, .116, .005], 0xf1e7d4);
    box([0, .734, .008], [.049, .599, .025], 0xd7a460);
    for (let i = 0; i < 21; i++) box([0, .99 - .79 * (1 - .944 ** i), .022], [.05, .002, .003], silver);
    oval([.012, 1.049, .008], [.042, .063, .014], 0xdca666);
    for (let i = 0; i < 6; i++) oval([-.027, 1.008 + i * .016, .009], [.009, .006, .008], silver);
    box([0, .24, .039], [.068, .022, .008], 0x73777a);
    for (let i = 0; i < 3; i++) {
      box([0, .28 + .054 * i, .038], [.072, .014, .006], 0xfffcf7);
      oval([.073, .245 + i * .027, .039], [.011, .011, .006], 0xeee6cf);
    }
    for (const side of [-1, 1]) {
      rod([side * .112, .018, -.09], [side * .052, .43, -.055], .008, black);
      rod([side * .112, .018, -.09], [side * .18, .018, .11], .009, black);
      rod([side * .09, .125, -.08], [side * .09, .125, .045], .012, black);
    }
  }
  const geometry = mergeGeometries(pieces);
  if (item === 'scope') geometry.rotateX(.05).translate(0, .0126, 0);
  return geometry;
}
