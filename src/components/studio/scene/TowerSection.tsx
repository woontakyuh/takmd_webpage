import { useLayoutEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, ShaderMaterial } from 'three';
import { ROOM } from './config';
import { outsideShell } from './riverProjection';

const { leftX, farZ, height, window: { rearBays, sideBays } } = ROOM.architecture;
const half = -leftX;

// Each box belongs to one instanced facade. Narrow bands mark the slab edges,
// glazed infill and vertical framing share the office's four/five bay grid.
function tower() {
  const matrices: Matrix4[] = [], finishes: number[] = [];
  function box(kind: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    matrices.push(new Matrix4().makeScale(w, h, d).setPosition(x, y, z));
    finishes.push(kind);
  }
  for (const floor of [-3, -2, -1, 1, 2, 3]) {
    const base = floor * height;
    const slab = base + (floor < 0 ? height : .22);
    box(1, 0, slab - .11, 0, half * 2 + .18, .22, farZ * 2 + .18);
    box(2, 0, slab - .025, 0, half * 2 + .2, .045, farZ * 2 + .2);
    box(0, -half + .47, base + height / 2, farZ - .95, .94, height, 1.9);
    for (const side of [false, true]) {
      const bays = side ? sideBays : rearBays;
      const span = 2 * (side ? farZ : half);
      const run = (kind: number, u: number, y: number, w: number, h: number, d: number) =>
        side ? box(kind, half, base + y, u, d, h, w) : box(kind, u, base + y, -farZ, w, h, d);
      run(0, 0, .24, span, .48, .09);
      run(2, 0, .48, span, .038, .12);
      run(0, 0, height - .32, span, .2, .09);
      for (let j = 0; j <= bays; j++) {
        const u = span * (j / bays - .5);
        run(3, u, height / 2, .055, height, .14);
        if (j < bays) {
          const lit = (j + floor * 2 + (side ? 2 : 0)) % 4 === 0;
          run(lit ? 5 : 4, u + span / bays / 2, 1.63, span / bays, 2.3, .045);
        }
      }
    }
    box(0, -half, base + height / 2, 0, .1, height, farZ * 2);
    box(0, 0, base + height / 2, farZ, half * 2, height, .1);
  }
  const geometry = new BoxGeometry();
  geometry.setAttribute('finish', new InstancedBufferAttribute(new Float32Array(finishes), 1));
  const material = new ShaderMaterial({
    transparent: true, toneMapped: false,
    uniforms: { night: { value: 0 } },
    vertexShader: `
      attribute float finish;
      varying vec3 world, local, axis;
      varying float kind;
      void main() {
        world = (instanceMatrix * vec4(position, 1.)).xyz;
        local = position + .5;
        axis = normal;
        kind = finish;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform float night;
      varying vec3 world, local, axis;
      varying float kind;
      void main() {
        vec3 ray = world - cameraPosition;
        // Section the storeys above the office along the sight line to its
        // open ceiling. A fixed notch would cover the room on the next orbit.
        if (world.y > 3.18 && ray.y < 0.) {
          vec2 hit = cameraPosition.xz + ray.xz * ((3.18 - cameraPosition.y) / ray.y);
          if (abs(hit.x) < 2.87 && abs(hit.y) < 3.47) discard;
        }
        float level = max(-world.y, world.y - 3.2);
        float alpha = 1. - smoothstep(2.4, 9.5, level);
        if (alpha < .01) discard;
        float aspect = .72 + .27 * axis.x + .18 * axis.y;
        vec3 metal = mix(vec3(.34,.38,.40),vec3(.15,.17,.21),night);
        vec3 color = metal * aspect * (kind < .5 ? .62 : kind < 1.5 ? 1. : kind < 2.5 ? 1.8 : .82);
        if (kind > 3.5) {
          float u = abs(axis.x) > .5 ? local.z : local.x;
          float v = local.y;
          float col = abs(axis.x) > .5 ? world.z : world.x;
          float bay = floor(col / (abs(axis.x) > .5 ? ${2 * farZ / sideBays} : ${2 * half / rearBays}) + (abs(axis.x) > .5 ? .5 : 0.));
          float blind = fract(sin(bay * 15. + floor(world.y/3.2)*4.) * 132.7);
          float glint = .15 * cos(dot(world, vec3(.8,.42,.57))) + .06 * sin(u * 5.);
          vec3 glass = mix(vec3(.25,.37,.45),vec3(.065,.095,.15),night);
          color = glass * (aspect + .42 * v + glint);
          // Reflections on the two perpendicular runs and recessed ceiling slots.
          float skyline = step(v, .18 + .19 * fract(sin(floor(col * 2.7)) * 71.));
          color *= (.88 + .24 * blind) * (1. - .18 * skyline);
          float light = step(abs(u - .5),.39) * step(abs(v - .81),.012);
          float lit = step(4.5, kind) * night;
          color = mix(color, vec3(.88,.64,.39) * (.44 + .24*v),lit);
          color += vec3(1.,.83,.61) * (.11 + .53 * lit) * light;
          color *= .69 + .31 * smoothstep(.0,.13,v);
          if (blind > .58 && v > 1.45 - blind) color = mix(color,vec3(.54,.53,.49) * (1.-.63*night+.31*lit),.52);
          color *= .75 + .25 * smoothstep(0.,.07,min(u,1.-u));
        }
        gl_FragColor = vec4(color, alpha);
      }`,
  });
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.name = 'Tower section';
  mesh.raycast = () => undefined;
  mesh.visible = false;
  return mesh;
}

export function TowerSection({ night }: { night: boolean }) {
  const mesh = useMemo(tower, []);
  useLayoutEffect(() => () => {
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }, [mesh]);
  useFrame(({ camera }) => {
    mesh.visible = outsideShell(camera.position);
    mesh.material.uniforms.night.value = night ? 1 : 0;
  }, .5);
  return <primitive object={mesh} />;
}
