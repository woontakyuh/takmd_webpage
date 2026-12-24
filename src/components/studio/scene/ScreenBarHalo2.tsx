import { useEffect, useMemo } from 'react';
import { AdditiveBlending, CanvasTexture, Color, Object3D } from 'three';
import type { Texture } from 'three';
import { Cable } from './Cable';
import { deskPad, ROOM, MONITOR, LIGHTING, PALETTE } from './config';
import { Block } from './Primitives';
import { useRenderTier } from './Device';
import { SHADOW_SIZE } from './roomShadows';

export { ScreenBarHalo2Dial } from './ScreenBarHalo2Dial';

const HALO_2 = {
  barWidth: 0.5,
  barRadius: 0.018,
} as const;

type HaloProps = {
  readonly power: number;
  readonly temperature: number;
};

export function ScreenBarHalo2({ power, temperature }: HaloProps) {
  return <group name="BenQ ScreenBar Halo 2">
    <ScreenBarBody power={power} temperature={temperature} />
    <MonitorClamp power={power} temperature={temperature} />
    <Cable points={[
      [0.044, 0.219, -0.05], [0.078, 0.188, -0.06], [0.113, 0.092, -0.061], [0.113, 0.068, -0.052], [0.113, 0.068, -0.0425],
    ]} radius={0.0017} />
  </group>;
}

export function HaloDeskPool({ power, temperature }: HaloProps) {
  const beam = useHaloBeam();
  const color = useMemo(() => haloColor(temperature), [temperature]);
  const y = ROOM.desk.height + .0185;
  const material = (amount: number) => <meshBasicMaterial map={beam} transparent depthWrite={false}
    blending={AdditiveBlending} color={color} opacity={amount * power} toneMapped={false} />;
  return <group name="Halo desk illumination">
    <mesh position={[0, y + deskPad.thickness + .0008, .035]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => undefined}>
      <planeGeometry args={[1.01, .612]} />{material(.5)}
    </mesh>
    <group position={[0, y + deskPad.thickness + .017, deskPad.keyboardZ]} rotation={[0, -.055, 0]}>
      <mesh position={[0, .03, 0]} rotation={[-Math.PI / 2 + .055, 0, 0]} raycast={() => undefined}>
        <planeGeometry args={[.346, .145]} />{material(.36)}
      </mesh>
    </group>
  </group>;
}

export function ScreenBarLights({ power, temperature }: HaloProps) {
  const low = useRenderTier() === 'low';
  const beam = useHaloBeam();
  const rearAim = useMemo(() => new Object3D(), []);
  const color = useMemo(() => haloColor(temperature), [temperature]);
  return <group>
    <primitive object={rearAim} position={[0, -0.03, -1.02]} />
    {!low && [-0.15, 0.15].map(x => <FrontEmitter key={x} x={x} power={power} temperature={temperature} beam={beam} />)}
    <spotLight visible={!low} name="ScreenBar Halo 2 rear diffuse light" position={[0, 0.203, -0.11]} target={rearAim}
      color={color} intensity={0.65 * power} distance={1.12} decay={2} angle={1.02} penumbra={1} />
  </group>;
}

function ScreenBarBody({ power, temperature }: HaloProps) {
  const color = useMemo(() => haloColor(temperature), [temperature]);
  return <group>
    <mesh name="dark-grey aluminium cylindrical lamp head" position={[0, 0.231, 0.012]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
      <cylinderGeometry args={[HALO_2.barRadius, HALO_2.barRadius, HALO_2.barWidth, 36]} />
      <meshPhysicalMaterial color="#3D4241" roughness={0.32} metalness={0.86} clearcoat={0.06} />
    </mesh>
    <mesh name="asymmetric lower front diffuser" position={[0, 0.217, 0.034]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.0042, 0.0042, HALO_2.barWidth - 0.052, 28]} />
      <meshStandardMaterial color={LIGHTING.reflector} emissive={color} emissiveIntensity={power * 1.3} roughness={0.62} />
    </mesh>
  </group>;
}

function MonitorClamp({ power, temperature }: HaloProps) {
  const color = useMemo(() => haloColor(temperature), [temperature]);
  return <group name="central anti-slip monitor clamp and rear counterweight">
    <Block size={[0.096, 0.014, 0.035]} position={[0, MONITOR.height / 2 + .007, -0.013]} color={PALETTE.graphite}
      radius={0.003} roughness={0.38} metalness={0.72} />
    <Block size={[0.112, 0.018, 0.04]} position={[0, 0.218, -0.043]} color={PALETTE.graphite}
      radius={0.004} roughness={0.38} metalness={0.72} />
    <Block size={[0.086, 0.007, 0.025]} position={[0, 0.23, -0.038]} color={PALETTE.rubber}
      radius={0.0015} roughness={0.92} />
    <Block size={[0.098, 0.06, 0.058]} position={[0, 0.182, -0.076]} color={PALETTE.ink}
      radius={0.008} roughness={0.42} metalness={0.62} />
    <Block size={[0.066, 0.015, 0.004]} position={[0, 0.203, -0.107]} color={LIGHTING.reflector}
      radius={0.0015} roughness={0.66} material={{ emissive: color, emissiveIntensity: 0.08 * power }} />
  </group>;
}

function FrontEmitter({ x, power, temperature, beam }: {
  readonly x: number; readonly power: number; readonly temperature: number; readonly beam: Texture;
}) {
  const aim = useMemo(() => new Object3D(), []);
  const color = useMemo(() => haloColor(temperature), [temperature]);
  return <>
    <primitive object={aim} position={[x, -0.38, 0.61]} />
    <spotLight name={x < 0 ? 'ScreenBar Halo 2 asymmetric front task light' : `ScreenBar Halo 2 front segment ${x}`}
      position={[x, 0.208, 0.045]} target={aim} map={beam}
      color={color} intensity={2.6 * power} distance={1.46} decay={2} angle={0.85} penumbra={0.7}
      castShadow shadow-mapSize={[SHADOW_SIZE, SHADOW_SIZE]} shadow-camera-near={.05} shadow-camera-far={1.46}
      shadow-normalBias={.001} shadow-bias={-.00004} shadow-radius={2} />
  </>;
}

export function haloColor(temperature: number): Color {
  const amount = Math.min(1, Math.max(0, (temperature - 2700) / (6500 - 2700)));
  return new Color('#ffb057').lerp(new Color('#c9e5ff'), amount);
}

function useHaloBeam() {
  const beam = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#000';
      context.fillRect(0, 0, 256, 256);
      context.translate(128, 128);
      context.scale(1, .73);
      // Project a broad lateral lobe with a soft front/back cutoff, following BenQ's coverage diagram.
      const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 125);
      gradient.addColorStop(0, '#fff');
      gradient.addColorStop(0.4, '#dedede');
      gradient.addColorStop(0.68, '#828282');
      gradient.addColorStop(0.86, '#303030');
      gradient.addColorStop(1, '#000');
      context.fillStyle = gradient;
      context.fillRect(-128, -256, 256, 512);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => beam.dispose(), [beam]);
  return beam;
}
