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
function behindPanel(x: number, y: number, depth: number): Point {
  const c = Math.cos(MONITOR_TILT), s = Math.sin(MONITOR_TILT);
  return [x, MONITOR_SCREEN.mount[1] + y*c + depth*s, y*s - depth*c];
}
const pivot = behindPanel(0, 0, plateDepth)[1];
// Fold both links behind the work surface. The rear-facing neck seats
// the horizontal tilt hinge directly behind the 14 mm VESA plate.
const hingeDepth = plateDepth + .007 + .018 + .029;
const clampWidth = .116;
const clamp = -(M4_MAC_MINI.size[0] / 2 + .03 + clampWidth / 2);
// Fold sideways along the back of the display to clear the aisle.
const elbow = -.275;
const baseHeight = .146;
const elbowHeight = (baseHeight + pivot) / 2;
const back = DESKER.centerZ - DESKER.depth / 2 + ROOM.monitor.position[2] - ROOM.desk.position[2] + .011668;
const miniX = ROOM.macMini.position[0] + ROOM.monitor.position[0] - ROOM.desk.position[0];
const MINI_REAR_Y = ROOM.macMini.position[1] + 0.026 - ROOM.monitor.position[1];
const MINI_REAR_Z = ROOM.macMini.position[2] + ROOM.monitor.position[2] - ROOM.desk.position[2] - M4_MAC_MINI.front - .00165;

export const MONITOR_ARM = {
  deskEdgeContact: [clamp, 0, back],
  basePivot: [clamp, baseHeight, back],
  elbowPivot: [elbow, elbowHeight, back - .072],
  vesaPivot: behindPanel(0, 0, hingeDepth),
  vesaPlate: behindPanel(0, 0, plateDepth),
  miniDisplayPort: [miniX - 0.0015, MINI_REAR_Y, MINI_REAR_Z],
  miniPowerPort: [miniX + 0.044, MINI_REAR_Y, MINI_REAR_Z],
  monitorDisplayPort: behindPanel(-.092, -.016, .044),
  monitorPowerPort: behindPanel(.092, -.016, .044),
  underDeskOutlet: [-.105, -.122, back + .104],
  miniPowerOutlet: [-.045, -.122, back + .104],
} as const satisfies Readonly<Record<string, Point>>;

const ARM_CABLE_ROUTE: readonly Point[] = [
  [clamp, baseHeight, back - .033],
  ...[0.2, 0.5, 0.8].map(progress => rearCablePoint(MONITOR_ARM.basePivot, MONITOR_ARM.elbowPivot, progress)),
  [elbow, elbowHeight, MONITOR_ARM.elbowPivot[2] - .034],
  ...[0.2, 0.5, 0.8].map(progress => rearCablePoint(MONITOR_ARM.elbowPivot, MONITOR_ARM.vesaPivot, progress)),
];

export function MonitorArm() {
  const [clampX, clampY, clampZ] = MONITOR_ARM.deskEdgeContact;
  return (
    <group name="Monitor arm assembly">
      <group name="Folded monitor arm">
        <DeskEdgeClamp position={MONITOR_ARM.deskEdgeContact} />
        <Pivot position={MONITOR_ARM.basePivot} />
        <ArmLink from={MONITOR_ARM.basePivot} to={MONITOR_ARM.elbowPivot} />
        <ArmLink from={MONITOR_ARM.elbowPivot} to={MONITOR_ARM.vesaPivot} />
        <Pivot position={MONITOR_ARM.elbowPivot} />
        <Pivot position={MONITOR_ARM.vesaPivot} tilt />
        <VesaPlate />
      </group>
      <Block size={[0.016, 0.009, 0.003]} rotation={[MONITOR_TILT, 0, 0]} position={[...MONITOR_ARM.monitorPowerPort]}
        color={PALETTE.ink} radius={0.001} roughness={0.72} />
      <Block size={[0.014, 0.007, 0.003]} rotation={[MONITOR_TILT, 0, 0]} position={[...MONITOR_ARM.monitorDisplayPort]}
        color={PALETTE.ink} radius={0.001} roughness={0.72} />
      <Cable points={[
        MONITOR_ARM.miniDisplayPort,
        [miniX - .004, MINI_REAR_Y, back - .007],
        [miniX - .024, .018, back - .033],
        [clamp + .044, .018, back - .036],
        [clamp - .004, .036, back - .037],
        ...ARM_CABLE_ROUTE.map(([x, y, z]): Point => [x - 0.0055, y, z]),
        [-.032, pivot - .009, -.151],
        [-.048, pivot - .005, -.121],
        behindPanel(-.092, -.016, .082),
        behindPanel(-.092, -.016, .0455),
      ]} radius={0.0024} segments={96} />
      <Cable points={[
        behindPanel(.092, -.016, .0455),
        behindPanel(.092, -.016, .082),
        [.051, pivot - .002, -.121],
        [.007, pivot - .009, -.146],
        ...ARM_CABLE_ROUTE.toReversed().map(([x, y, z]): Point => [x + 0.0055, y, z]),
        [clamp + .004, 0.018, back - .051],
        [clamp + .004, -.053, back - .051],
        [clamp + .045, -.061, back - .025],
        [-.105, -.065, back + .017],
        [-.105, -.083, back + .087],
        MONITOR_ARM.underDeskOutlet,
      ]} radius={0.0025} segments={96} />
      <Cable points={[
        MONITOR_ARM.miniPowerPort,
        [miniX + .045, MINI_REAR_Y, back - .022],
        [miniX + .043, -.041, back - .045],
        [.026, -.063, back - .04],
        [-.034, -.065, back + .024],
        [-.045, -.083, back + .087],
        MONITOR_ARM.miniPowerOutlet,
      ]} radius={0.0025} segments={72} />
      <Block size={[0.18, 0.04, 0.18]} position={[-.075, -.142, back + .119]} color={PALETTE.ink}
        radius={0.008} roughness={0.72} />
      <CableGuide position={[clampX, clampY - 0.002, clampZ - 0.026]} />
    </group>
  );
}

function DeskEdgeClamp({ position }: { readonly position: Point }) {
  const [x, edgeY, z] = position;
  const thickness = DESKER.thickness;
  return (
    <group name="Rear edge clamp">
      <Block size={[clampWidth, 0.012, 0.082]} position={[x, edgeY + 0.006, z + 0.015]}
        color={PALETTE.ink} radius={0.004} roughness={0.4} metalness={0.78} />
      <Block size={[0.072, 0.009, 0.070]} position={[x, edgeY - thickness - .0045, z + 0.009]}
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

function Pivot({ position, tilt = false }: { readonly position: Point; readonly tilt?: boolean }) {
  return (
    <group position={[...position]} rotation={[0, tilt ? Math.PI / 2 : 0, 0]}>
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
    <group name="VESA plate" position={[x, y, z]} rotation={[MONITOR_TILT, 0, 0]}>
      <Block size={[0.122, 0.122, 0.014]} color={PALETTE.ink} radius={0.007} roughness={0.37} metalness={0.78} />
      {[-0.041, 0.041].flatMap(xOffset => [-0.041, 0.041].map(yOffset => <mesh key={`${xOffset}-${yOffset}`} position={[xOffset, yOffset, -0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.0055, 0.0055, 0.003, 16]} />
        <meshStandardMaterial color={PALETTE.steel} roughness={0.3} metalness={0.84} />
      </mesh>))}
      <Block size={[0.052, 0.052, 0.018]} position={[0, 0, -0.016]} color={PALETTE.graphite}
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
