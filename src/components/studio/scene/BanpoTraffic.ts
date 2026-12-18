import { riverProjection, glassOpening } from './riverProjection';
import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, FloatType,
  InstancedBufferAttribute, InstancedMesh, Matrix4, RGBAFormat, ShaderMaterial,
} from 'three';
import type { Vector4 } from 'three';
import { crossings } from './HanCrossings';
import { crossingHeight, banpoSpine, bridgePoint, expressways } from './BanpoDioramaGeometry';
import { JAMSU, jamsuHeight } from './BanpoJamsu';

const samples = 1024;
const routes = [
  { name: 'Banpo', points: banpoSpine.map(([, x, y]) => [x, y, 21]), lanes: [2.25, 9.45], speed: 18, spacing: 37 },
  { name: 'Jamsu', points: Array.from({ length: JAMSU.length / 15 + 1 }, (_, i) =>
    [...bridgePoint(JAMSU.southStation + i * 15), jamsuHeight(i * 15)]), lanes: [2.8], speed: 10, spacing: 30 },
  { name: 'Olympic-daero', points: expressways[0], lanes: [2.25], speed: 23, spacing: 53 },
  { name: 'Gangbyeonbuk-ro', points: expressways[1], lanes: [2.25], speed: 21, spacing: 53 },
  ...crossings.filter(r => !r.kind.startsWith('rail') && !['Dangsan', 'Magok'].includes(r.name))
    .map(({ name, from, to, kind }) => ({
      name, points: [from, to].map(p => [...p, crossingHeight(name)]),
      lanes: kind === 'twin' ? [6, 17] : [kind === 'truss' || name === 'Dongjak' ? 11 : 6],
      speed: 18, spacing: Math.abs(from[0]) > 5200 ? 125 : 47,
    })),
];

function sampleRoute(points: number[][], table: Float32Array, row: number) {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    distances.push(distances[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = distances[distances.length - 1];
  let i = 1;
  for (let j = 0; j <= samples; j++) {
    const distance = length * j / samples;
    while (i < distances.length - 1 && distance > distances[i]) i++;
    const t = (distance - distances[i - 1]) / (distances[i] - distances[i - 1]);
    const index = 4 * (row * (samples + 1) + j);
    for (let k = 0; k < 3; k++) table[index + k] = points[i - 1][k] * (1 - t) + points[i][k] * t;
  }
  return length;
}

const vertexShader = `
  uniform sampler2D roads;
  ${riverProjection}
  uniform float time, density;
  attribute vec4 lane;
  varying vec3 pane, body, local;
  void main() {
    // Stable per-vehicle sampling. Signed velocities reverse both the
    // headlamps and the right-hand lane offset on the return carriageway.
    if (fract(float(gl_InstanceID) * .618034) > density) { gl_Position=vec4(2.,2.,2.,1.); return; }
    float distanceAlong = fract(lane.y + time * lane.z) * ${samples}.;
    ivec2 address = ivec2(min(floor(distanceAlong), ${samples - 1}.), lane.x);
    vec3 a = texelFetch(roads, address, 0).xyz;
    vec3 b = texelFetch(roads, address + ivec2(1, 0), 0).xyz;
    vec3 center = mix(a, b, fract(distanceAlong));
    vec2 heading = normalize(b.xy - a.xy) * sign(lane.z);
    vec3 vehicle = (instanceMatrix * vec4(position, 1.)).xyz;
    vec2 point = center.xy + heading * vehicle.z + vec2(heading.y, -heading.x) * (lane.w + vehicle.x);
    local = position;
    body = instanceColor;
    pane = riverRay(vec3(point.x, center.z + vehicle.y, point.y));
    gl_Position = riverClip(pane);
  }
`;

const fragmentShader = `
  varying vec3 pane, body, local;
  ${glassOpening}
  uniform float night;
  void main() {
    if (!crossesGlass(pane)) discard;
    vec3 paint = body * (.65 + .5 * local.y);
    if (local.y > .53 && local.y < .99) paint = vec3(.17,.24,.32);
    vec2 lens = vec2(abs(local.x) - .31, local.y - .42);
    float lamp = smoothstep(.33, .46, abs(local.z)) * (1. - smoothstep(.135,.31,length(lens)));
    vec3 beam = local.z > 0. ? vec3(1.,.99,.92) : vec3(1.,.10,.045);
    vec3 lit = mix(paint * .33, beam, lamp);
    gl_FragColor = vec4(mix(paint,lit,night),1.);
  }
`;

function vehicleBody() {
  const position: number[] = [], index: number[] = [];
  const rings = [[.50, .03, .50], [.50, .52, .50], [.46, .52, .34], [.38, 1, .22]];
  for (const [i, [w, y, d]] of rings.entries()) {
    position.push(-w, y, -d, w, y, -d, w, y, d, -w, y, d);
    if (!i) continue;
    for (let j = 0; j < 4; j++) {
      const a = 4 * (i - 1) + j, b = 4 * (i - 1) + (j + 1) % 4;
      index.push(a, b, a + 4, b, b + 4, a + 4);
    }
  }
  index.push(12, 13, 14, 12, 14, 15);
  // The fast pass keeps every moving car, including both illuminated ends,
  // but replaces the subpixel roof and window bevels with one lid.
  const full = index.length;
  index.push(...index.slice(0, 24), 4, 5, 6, 4, 6, 7);
  const geometry = new BufferGeometry();
  geometry.setDrawRange(0, full);
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

type TrafficUniforms = { time: { value: number }; night: { value: number }; aperture: { value: Vector4 } };

export function createBanpoTraffic(uniforms: TrafficUniforms) {
  const pixels = new Float32Array((samples + 1) * routes.length * 4);
  const roads = new DataTexture(pixels, samples + 1, routes.length, RGBAFormat, FloatType);
  roads.needsUpdate = true;
  const density = { value: 1 };
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, density, roads: { value: roads } }, vertexShader, fragmentShader,
    side: DoubleSide, toneMapped: false,
  });
  let seed = 737;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const lanes: number[] = [];
  const metadata = routes.map(({ name, points, speed, spacing, lanes: offsets }, id) => {
    const length = sampleRoute(points, pixels, id);
    const count = Math.floor(length / spacing);
    const first = lanes.length / 4;
    for (const direction of [-1, 1]) for (const side of offsets) {
      const velocity = speed * direction * (.83 + random() * .32) / length;
      const phase = random();
      for (let i = 0; i < count; i++) {
        const start = (phase + (i + random() * .60) / count) % 1;
        lanes.push(id, start, velocity, side);
      }
    }
    return { name, length, first, count: lanes.length / 4 - first };
  });
  const base = lanes.length / 4;
  // The additional rows are tails of the same immutable instance buffer.
  // Draw them only in a close view without recreating the visible traffic.
  for (const id of [0, 2, 3]) {
    const { length } = metadata[id];
    const { speed, spacing } = routes[id];
    const count = Math.floor(length / spacing);
    for (const sign of [-1, 1]) for (const offset of id === 0 ? [5.85, 13.05] : [6.25]) {
      const phase = random();
      for (let i = 0; i < count; i++) lanes.push(id, (phase + (i + random() * .5) / count) % 1, speed * sign / length, offset);
    }
  }
  const geometry = vehicleBody();
  geometry.setAttribute('lane', new InstancedBufferAttribute(new Float32Array(lanes), 4));
  const mesh = new InstancedMesh(geometry, material, lanes.length / 4);
  const matrix = new Matrix4(), paint = new Color();
  const colors = [0xfffdf7, 0xf6f6f3, 0x191c24, 0x27272a, 0xc0c6ce, 0xd8d9dc, 0xe33628];
  for (let i = 0; i < mesh.count; i++) {
    const size = .88 + random() * .24;
    mesh.setMatrixAt(i, matrix.makeScale(2.6 * size, 2.3 * size, 6 * size));
    mesh.setColorAt(i, paint.setHex(colors[Math.floor(random() * colors.length)]).convertLinearToSRGB());
  }
  mesh.name = 'Banpo traffic';
  mesh.userData.playbackStage = true;
  mesh.userData.routes = metadata;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  const detailed = geometry.drawRange.count;
  function simplify(active: boolean) {
    geometry.setDrawRange(active ? detailed : 0, active ? geometry.index!.count - detailed : detailed);
  }
  const fullCount = mesh.count;
  function setFlow(close: boolean, flow: number) {
    mesh.count = close ? fullCount : base;
    density.value = flow;
  }
  setFlow(false, 1);
  return { mesh, simplify, setFlow, dispose() { mesh.dispose(); geometry.dispose(); material.dispose(); roads.dispose(); } };
}
