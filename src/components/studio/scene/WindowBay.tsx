import { ROOM } from './config';
import { useSceneInspection } from './SceneInspection';
import { useSceneAction } from './useSceneAction';
import { Block } from './Primitives';

export function WindowBay({ rear = false, night }: {
  rear?: boolean; night: boolean;
}) {
  const { leftX, farZ, window: { bottom, top, width } } = ROOM.architecture;
  const span = rear ? -2 * leftX : width;
  const { rearBays, sideBays } = ROOM.architecture.window;
  const modules = rear ? rearBays : sideBays;
  const { inspection, setInspection } = useSceneInspection();
  const view = useSceneAction({
    disabled: !!inspection,
    onActivate: () => setInspection(rear
      ? { id: 'window', position: [-.69, 1.6185, -farZ + .54], target: [-.69, 1.59, -farZ + .08] }
      : { id: 'window', position: [-leftX - .42, 1.6185, 0], target: [-leftX - .06, 1.5962, 0] }),
  });
  const frame = '#302c29';
  return <group position={rear ? [0, 0, -farZ] : [-leftX, 0, 0]} rotation={[0, rear ? 0 : -Math.PI / 2, 0]}>
    <mesh name={rear ? 'Desk window glass' : 'Window glass'} position={[0, (top + bottom) / 2, 0]} {...view.handlers}>
      <planeGeometry args={[span, top - bottom]} />
      <meshBasicMaterial color={night ? '#6f86a7' : '#eff6ff'} transparent opacity={night ? .045 : .075} depthWrite={false} />
    </mesh>
    {Array.from({ length: modules + 1 }, (_, i) =>
      <Block radius={0} key={i} size={[.042, top, .088]} position={[(i / modules - .5) * span, top / 2, .035]} color={frame} />)}
    <Block radius={0} size={[span, .065, .11]} position={[0, .05, .046]} color={frame} />
    <Block radius={0} size={[span, .135, .18]} position={[0, top, .085]} color={frame} />
  </group>;
}
