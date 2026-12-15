import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, FloatType,
  InstancedBufferAttribute, InstancedMesh, Matrix4, RGBAFormat, ShaderMaterial,
} from 'three';
import type { Vector4 } from 'three';
import { bridgeLength, bridgePoint, expressways } from './BanpoDioramaGeometry';
import { JAMSU, jamsuHeight } from './BanpoJamsu';
import { ROOM } from './config';

const samples = 512;
const opening = ROOM.architecture.window;
const routes = [
  { name: 'Banpo', points: [[...bridgePoint(0), 21], [...bridgePoint(bridgeLength), 21]], lanes: [4.4, 10.4], speed: 18, spacing: 37 },
  { name: 'Jamsu', points: Array.from({ length: JAMSU.length / 15 + 1 }, (_, i) =>
    [...bridgePoint(JAMSU.southStation + i * 15), jamsuHeight(i * 15)]), lanes: [2.8], speed: 10, spacing: 41 },
  { name: 'Olympic-daero', points: expressways[0], lanes: [4], speed: 23, spacing: 32 },
  { name: 'Gangbyeonbuk-ro', points: expressways[1], lanes: [4], speed: 21, spacing: 32 },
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
    while (distance > distances[i]) i++;
    const t = (distance - distances[i - 1]) / (distances[i] - distances[i - 1]);
    const index = 4 * (row * (samples + 1) + j);
    for (let k = 0; k < 3; k++) table[index + k] = points[i - 1][k] * (1 - t) + points[i][k] * t;
  }
  return length;
}

const vertexShader = `
  uniform sampler2D roads;
  uniform vec4 aperture;
  uniform float time;
  attribute vec4 lane;
  varying vec3 pane, body, local;
  void main() {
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
    vec2 offset = point - vec2(1090., -140.);
    float depth = dot(offset, vec2(-.724, .69)) + 18. * (cameraPosition.x - 3.);
    float side = dot(offset, vec2(.69, .724)) + clamp((cameraPosition.z + 5.) * 38., -360., 360.);
    float elevation = center.z + vehicle.y - 235. - 20. * (cameraPosition.y - 2.3);
    pane = vec3(side * 1.94 + .31 * depth, elevation * 3.1 + .47 * depth, depth);
    gl_Position = projectionMatrix * viewMatrix * vec4(aperture.xyz * depth + vec3(0., pane.y, -pane.x), depth);
    gl_Position.z = gl_Position.w * .99999 - .60 * (projectionMatrix * viewMatrix * vec4(aperture.xyz, 1.)).w;
  }
`;

const fragmentShader = `
  varying vec3 pane, body, local;
  uniform vec4 aperture;
  uniform float night;
  void main() {
    if (pane.z < 225. || abs(pane.x) > aperture.w * pane.z || abs(pane.y) > ${(opening.top - opening.bottom) / 2} * pane.z) discard;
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
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

type TrafficUniforms = { time: { value: number }; night: { value: number }; aperture: { value: Vector4 } };

export function createBanpoTraffic(uniforms: TrafficUniforms) {
  const pixels = new Float32Array((samples + 1) * routes.length * 4);
  const roads = new DataTexture(pixels, samples + 1, routes.length, RGBAFormat, FloatType);
  roads.needsUpdate = true;
  const material = new ShaderMaterial({
    uniforms: { ...uniforms, roads: { value: roads } }, vertexShader, fragmentShader,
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
  const geometry = vehicleBody();
  geometry.setAttribute('lane', new InstancedBufferAttribute(new Float32Array(lanes), 4));
  const mesh = new InstancedMesh(geometry, material, lanes.length / 4);
  const matrix = new Matrix4(), paint = new Color();
  const colors = [0xfffdf7, 0xf6f6f3, 0x191c24, 0x27272a, 0xc0c6ce, 0xd8d9dc, 0xe33628];
  for (let i = 0; i < mesh.count; i++) {
    const size = .88 + random() * .24;
    mesh.setMatrixAt(i, matrix.makeScale(3.8 * size, 3.1 * size, 8.5 * size));
    mesh.setColorAt(i, paint.setHex(colors[Math.floor(random() * colors.length)]).convertLinearToSRGB());
  }
  mesh.name = 'Banpo traffic';
  mesh.userData.routes = metadata;
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return { mesh, dispose() { mesh.dispose(); geometry.dispose(); material.dispose(); roads.dispose(); } };
}
