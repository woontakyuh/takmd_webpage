import { RoundedBox } from '@react-three/drei';
import { useMemo } from 'react';
import { Quaternion, Vector3 } from 'three';
import { Cable } from './Cable';
import { M4_MAC_MINI } from './MacMini';
import type { Point } from './config';
import { PALETTE, ROOM } from './config';
import { Block, Rod } from './Primitives';
import { MONITOR_SCREEN } from './monitorReading';
import { DESKER } from './motionDeskLayout';

const MONITOR_TILT = MONITOR_SCREEN.tilt;
// Rear housing ends 42.5 mm behind the LCD origin. The plate is 14 mm thick.
const plateDepth = .0425 + .007;
const pivot = MONITOR_SCREEN.mount[1] + plateDepth * Math.sin(MONITOR_TILT);
const plateZ = -plateDepth * Math.cos(MONITOR_TILT);
const clamp = -.318, elbow = -.164;
const back = DESKER.centerZ - DESKER.depth / 2 + ROOM.monitor.position[2] - ROOM.desk.position[2] + .011668;
const miniX = ROOM.macMini.position[0] + ROOM.monitor.position[0] - ROOM.desk.position[0];
const MINI_REAR_Y = ROOM.macMini.position[1] + 0.026 - ROOM.monitor.position[1];
const MINI_REAR_Z = ROOM.macMini.position[2] + ROOM.monitor.position[2] - ROOM.desk.position[2] - M4_MAC_MINI.front - .00165;

export const MONITOR_ARM = {
  deskEdgeContact: [clamp, 0, back],
  basePivot: [clamp, .146, back],
  elbowPivot: [elbow, .213, back + .102],
  vesaPivot: [0, pivot, plateZ - .036],
  vesaPlate: [0, pivot, plateZ],
  miniDisplayPort: [miniX - 0.0015, MINI_REAR_Y, MINI_REAR_Z],
  miniPowerPort: [miniX + 0.044, MINI_REAR_Y, MINI_REAR_Z],
  monitorDisplayPort: [-0.092, pivot + .0003, -0.043],
  monitorPowerPort: [0.092, pivot - .0017, -0.043],
  underDeskOutlet: [-.262, -.122, back + .104],
  miniPowerOutlet: [-.202, -.122, back + .104],
} as const satisfies Readonly<Record<string, Point>>;

const ARM_JOINTS: readonly Point[] = [
  MONITOR_ARM.basePivot,
  MONITOR_ARM.elbowPivot,
  MONITOR_ARM.vesaPivot,
];

const ARM_CABLE_ROUTE: readonly Point[] = [
  [clamp, .146, back - .033],
  ...[0.2, 0.5, 0.8].map(progress => rearCablePoint(MONITOR_ARM.basePivot, MONITOR_ARM.elbowPivot, progress)),
  [elbow, .213, back + .069],
  ...[0.2, 0.5, 0.8].map(progress => rearCablePoint(MONITOR_ARM.elbowPivot, MONITOR_ARM.vesaPivot, progress)),
];

export function MonitorArm() {
  const [clampX, clampY, clampZ] = MONITOR_ARM.deskEdgeContact;
  return (
    <group>
      <DeskEdgeClamp position={MONITOR_ARM.deskEdgeContact} />
      <Pivot position={MONITOR_ARM.basePivot} />
      <ArmLink from={MONITOR_ARM.basePivot} to={MONITOR_ARM.elbowPivot} />
      <ArmLink from={MONITOR_ARM.elbowPivot} to={MONITOR_ARM.vesaPivot} />
      {ARM_JOINTS.slice(1).map(point => <Pivot key={point.join('-')} position={point} />)}
      <VesaPlate />
      <Block size={[0.016, 0.009, 0.003]} position={[...MONITOR_ARM.monitorPowerPort]}
        color={PALETTE.ink} radius={0.001} roughness={0.72} />
      <Block size={[0.014, 0.007, 0.003]} position={[...MONITOR_ARM.monitorDisplayPort]}
        color={PALETTE.ink} radius={0.001} roughness={0.72} />
      <Cable points={[
        MONITOR_ARM.miniDisplayPort,
        [miniX - .004, MINI_REAR_Y, back - .007],
        [miniX - .035, .016, back - .034],
        [miniX - .12, .014, back - .034],
        [.18, .014, back - .032],
        [clamp + .09, .014, back - .032],
        [clamp - .004, .023, back - .034],
        ...ARM_CABLE_ROUTE.map(([x, y, z]): Point => [x - 0.0055, y, z]),
        [-0.018, pivot - .012, -0.106],
        [-0.034, pivot + .007, -0.113],
        [-0.065, pivot + .007, -0.09],
        [-0.092, pivot + .0003, -0.074],
        MONITOR_ARM.monitorDisplayPort,
      ]} radius={0.0024} segments={96} />
      <Cable points={[
        MONITOR_ARM.monitorPowerPort,
        [0.092, pivot - .0017, -0.075],
        [0.04, pivot - .002, -0.103],
        [0.006, pivot - .008, -0.103],
        ...ARM_CABLE_ROUTE.toReversed().map(([x, y, z]): Point => [x + 0.0055, y, z]),
        [clamp + .004, 0.018, back - .051],
        [clamp + .004, -.053, back - .051],
        [-.27, -.063, back + .017],
        [-.262, -.083, back + .087],
        MONITOR_ARM.underDeskOutlet,
      ]} radius={0.0025} segments={96} />
      <Cable points={[
        MONITOR_ARM.miniPowerPort,
        [miniX + .045, MINI_REAR_Y, back - .022],
        [miniX + .043, -.041, back - .045],
        [.29, -.063, back - .048],
        [-.09, -.064, back - .038],
        [-.178, -.065, back + .024],
        [-.202, -.083, back + .087],
        MONITOR_ARM.miniPowerOutlet,
      ]} radius={0.0025} segments={72} />
      <Block size={[0.18, 0.04, 0.18]} position={[-.232, -.142, back + .119]} color={PALETTE.ink}
        radius={0.008} roughness={0.72} />
      <CableGuide position={[clampX, clampY - 0.002, clampZ - 0.026]} />
    </group>
  );
}

function DeskEdgeClamp({ position }: { readonly position: Point }) {
  const [x, edgeY, z] = position;
  const thickness = DESKER.thickness;
  return (
    <group>
      <Block size={[0.116, 0.012, 0.076]} position={[x, edgeY + 0.006, z + 0.018]}
        color={PALETTE.ink} radius={0.004} roughness={0.4} metalness={0.78} />
      <Block size={[0.072, 0.009, 0.052]} position={[x, edgeY - thickness - .0045, z + 0.018]}
        color={PALETTE.ink} radius={0.003} roughness={0.42} metalness={0.76} />
      <Block size={[0.038, thickness + .012, 0.018]} position={[x, edgeY + .006 - thickness / 2, z - 0.025]}
        color={PALETTE.steel} radius={0.003} roughness={0.44} metalness={0.72} />
      <Rod from={[x, edgeY - thickness - .005, z + 0.018]} to={[x, edgeY - thickness - .031, z + 0.018]} radius={0.006}
        color={PALETTE.graphite} metalness={0.74} />
      <Block size={[0.054, 0.137, 0.055]} position={[x, .0805, z]}
        color={PALETTE.ink} radius={0.008} roughness={0.38} metalness={0.78} />
      <Block size={[0.062, 0.012, 0.062]} position={[x, .140, z]}
        color={PALETTE.steel} radius={0.004} roughness={0.42} metalness={0.72} />
    </group>
  );
}

function ArmLink({ from, to }: { readonly from: Point; readonly to: Point }) {
  const { length, midpoint, quaternion } = useMemo(() => linkFrame(from, to), [from, to]);
  const pistonStart = pointAlong(from, to, 0.19, 0.019);
  const pistonEnd = pointAlong(from, to, 0.76, 0.019);
  return (
    <>
      <group position={midpoint} quaternion={quaternion}>
        <RoundedBox args={[0.066, length, 0.034]} radius={0.009} smoothness={3} bevelSegments={3} castShadow receiveShadow>
          <meshStandardMaterial color={PALETTE.ink} roughness={0.36} metalness={0.8} />
        </RoundedBox>
        <RoundedBox args={[0.037, length * 0.78, 0.008]} position={[0, 0, 0.019]} radius={0.003} smoothness={3} bevelSegments={2} castShadow receiveShadow>
          <meshStandardMaterial color={PALETTE.steel} roughness={0.34} metalness={0.78} />
        </RoundedBox>
        {[-0.22, 0.22].map(offset => <RoundedBox key={offset} args={[0.076, 0.009, 0.043]} position={[0, length * offset, 0]}
          radius={0.003} smoothness={3} bevelSegments={2} castShadow receiveShadow>
          <meshStandardMaterial color={PALETTE.graphite} roughness={0.42} metalness={0.72} />
        </RoundedBox>)}
        {[-0.18, 0.16].map(offset => <CableGuide key={offset} position={[0, length * offset, -0.026]} />)}
      </group>
      <Rod from={pistonStart} to={pistonEnd} radius={0.0062} color={PALETTE.steel} metalness={0.8} />
    </>
  );
}

function Pivot({ position }: { readonly position: Point }) {
  return (
    <group position={[...position]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.029, 0.029, 0.048, 24]} />
        <meshStandardMaterial color={PALETTE.ink} roughness={0.34} metalness={0.82} />
      </mesh>
      {[-0.025, 0.025].map(z => <mesh key={z} position={[0, 0, z]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.017, 0.017, 0.003, 20]} />
        <meshStandardMaterial color={PALETTE.steel} roughness={0.29} metalness={0.84} />
      </mesh>)}
    </group>
  );
}

function VesaPlate() {
  const [x, y, z] = MONITOR_ARM.vesaPlate;
  return (
    <group position={[x, y, z]} rotation={[MONITOR_TILT, 0, 0]}>
      <Block size={[0.122, 0.122, 0.014]} color={PALETTE.ink} radius={0.007} roughness={0.37} metalness={0.78} />
      {[-0.041, 0.041].flatMap(xOffset => [-0.041, 0.041].map(yOffset => <mesh key={`${xOffset}-${yOffset}`} position={[xOffset, yOffset, -0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.0055, 0.0055, 0.003, 16]} />
        <meshStandardMaterial color={PALETTE.steel} roughness={0.3} metalness={0.84} />
      </mesh>))}
      <Block size={[0.052, 0.052, 0.018]} position={[0, 0, -0.015]} color={PALETTE.graphite}
        radius={0.007} roughness={0.36} metalness={0.76} />
    </group>
  );
}

function CableGuide({ position }: { readonly position: Point }) {
  return <Block size={[0.073, 0.01, 0.014]} position={[...position]} color={PALETTE.steel}
    radius={0.002} roughness={0.48} metalness={0.66} />;
}

function linkFrame(from: Point, to: Point) {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const direction = end.clone().sub(start);
  return {
    length: direction.length(),
    midpoint: start.add(end).multiplyScalar(0.5),
    quaternion: new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize()),
  };
}

function rearCablePoint(from: Point, to: Point, progress: number): Point {
  const { length, midpoint, quaternion } = linkFrame(from, to);
  const point = new Vector3(0, length * (progress - 0.5), -0.026).applyQuaternion(quaternion).add(midpoint);
  return [point.x, point.y, point.z];
}

function pointAlong(from: Point, to: Point, progress: number, zOffset: number): Point {
  return [
    from[0] + (to[0] - from[0]) * progress,
    from[1] + (to[1] - from[1]) * progress,
    from[2] + (to[2] - from[2]) * progress + zOffset,
  ];
}
