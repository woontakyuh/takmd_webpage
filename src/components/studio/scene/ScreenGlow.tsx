import { useThree } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useMemo } from 'react';
import { AdditiveBlending, Vector2, Vector3 } from 'three';
import type { Texture } from 'three';
import type { Point } from './config';
import { deskPad, ROOM } from './config';
import { whenMotionIdle } from './motionIdle';
import type { RoomZones } from '../lightingPresets';

export const ScreenSpill = createContext(0);

export function spillStrength(daylight: number, { shelf, lamps, downlights }: RoomZones) {
  const room = .55 * downlights + .16 * shelf + .08 * (lamps[0] + lamps[1]);
  return .08 + .92 * (1 - daylight * .94) * (1 - room);
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// One additive pass for the award, the thin bezel halo and the two pools
// on the work surface. Its centre contributes nothing over the text.
const fragmentShader = `
  uniform float strength, falloff, radius;
  uniform vec2 size, halfSize;
  uniform vec3 tint;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * size;
    float light;
    if (falloff == 0.0) {
      light = 1.0 - smoothstep(0.0, 0.5, length(vUv - 0.5));
    } else {
      vec2 q = abs(p) - halfSize + radius;
      float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
      float d = edge * falloff;
      light = exp(-max(d, 0.0)) * smoothstep(-0.48, 0.48, d);
    }
    gl_FragColor = vec4(tint, strength * light);
  }
`;

type GlowProps = {
  name: string; position: Point; width: number; height: number;
  tint: Vector3; strength: number; spread: number;
  radius?: number; margin?: number; rotation?: Point;
};

export function GlowPlane({ name, position, width, height, tint, strength, spread,
  radius = 0, margin = spread * 4, rotation }: GlowProps) {
  const w = width + 2 * margin, h = height + 2 * margin;
  const uniforms = useMemo(() => ({
    size: { value: new Vector2(w, h) }, halfSize: { value: new Vector2(width / 2, height / 2) },
    radius: { value: radius }, strength: { value: strength }, tint: { value: tint },
    falloff: { value: spread ? 1 / spread : 0 },
  }), [w, h, width, height, radius, strength, tint, spread]);
  return <mesh name={name} position={position} rotation={rotation} raycast={() => undefined}>
    <planeGeometry args={[w, h]} />
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
      transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
  </mesh>;
}

// Downsample the painted source once, without uploading another texture.
// Desaturate the spill so a colourful photograph doesn't tint the whole bezel.
function sampleTint(texture: Texture) {
  const image = texture.image as CanvasImageSource | undefined;
  const tint = new Vector3(.95, .97, 1);
  if (!image || !('width' in image) || !image.width) return tint;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 8;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return tint;
  ctx.drawImage(image, 0, 0, 8, 8);
  const pixels = ctx.getImageData(0, 0, 8, 8).data;
  const mean = new Vector3();
  for (let i = 0; i < pixels.length; i += 4) {
    mean.x += pixels[i]; mean.y += pixels[i + 1]; mean.z += pixels[i + 2];
  }
  const peak = Math.max(mean.x, mean.y, mean.z);
  return peak ? tint.lerp(mean.divideScalar(peak), .65) : tint;
}

// The TV preview can finish just before pointerdown and commit its edge
// colours during the orbit. Keep the last uniform until readback is idle.
function useScreenTint(texture: Texture, revision?: object) {
  const tint = useMemo(() => new Vector3(.95, .97, 1), []);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => whenMotionIdle(() => {
    tint.copy(sampleTint(texture));
    invalidate();
  }), [texture, revision, tint, invalidate]);
  return tint;
}

export function DisplayGlow({ texture, position, width, height, revision }: {
  texture: Texture; position: Point; width: number; height: number; revision?: object;
}) {
  const tint = useScreenTint(texture, revision);
  const power = useContext(ScreenSpill);
  return <GlowPlane name="Display glow" position={position} width={width} height={height}
    tint={tint} strength={power * .19} spread={height * .031} radius={height * .012} />;
}

export function MonitorSpill({ texture }: { texture: Texture }) {
  const tint = useScreenTint(texture);
  const power = useContext(ScreenSpill);
  const back = ROOM.monitor.position[2] - ROOM.desk.position[2];
  return <>
    <GlowPlane name="Screen spill on desktop" position={[0, deskPad.thickness + .0007, .31]}
      rotation={[-Math.PI/2, 0, 0]} width={1.08} height={.76} spread={0} tint={tint} strength={power * .09} />
    <GlowPlane name="Screen spill on keys" position={[0, deskPad.thickness + .047, back + deskPad.keyboardZ]}
      rotation={[-Math.PI/2 + .055, 0, -.055]} width={.39} height={.17} spread={0} tint={tint} strength={power * .055} />
  </>;
}

export const litPanel = {
  color: '#000000', emissive: '#ffffff', emissiveIntensity: .985, userData: { displayPanel: true },
} as const;
