import { startTransition, type ReactNode, useRef } from 'react';
import { Vector3, type Group } from 'three';
import { useArrangement } from '../arrangement';
import { useSceneAction } from './useSceneAction';
import { type SceneInspection, useSceneInspection } from './SceneInspection';
import { ROOM } from './config';
import { createSwivel, eyeSetback } from './eamesSwivel';
import { plan } from './officePlan';

export function OfficeSeat({ children, seat = 'sofa' }: { children: ReactNode; seat?: SceneInspection['seat'] }) {
  const chair = seat !== 'sofa';
  const { inspection, setInspection } = useSceneInspection();
  const { editing } = useArrangement();
  const group = useRef<Group>(null);
  const { handlers } = useSceneAction({
    disabled: !!inspection || editing,
    onActivate: () => {
      if (!group.current) return;
      // Local +Z is the front edge of either cushion, including after a layout change.
      const eye = chair ? new Vector3(0, 1, -eyeSetback) : new Vector3(...ROOM.sofa.position);
      if (!chair) eye.y += plan.main.seat + .645;
      const target = eye.clone().add(new Vector3(0, -.025, 1));
      group.current.localToWorld(eye);
      group.current.localToWorld(target);
      startTransition(() => setInspection({
        id: 'seat-' + seat, seat, swivel: chair ? createSwivel() : undefined, position: eye.toArray(), target: target.toArray(),
      }));
    },
  });
  return <group ref={group} name={chair ? 'Guest armchair' : 'Sit sofa'}
    // From the instrument inspection camera the swivel back is directly
    // between the lens and the amplifier, even at the widest phone framing.
    visible={!chair || inspection?.id !== 'music-corner'}
    position={chair ? plan.guest.center : [0, 0, 0]} rotation-y={chair ? plan.guest.yaw : 0}
    userData={{ batchRoot: true }}
    {...(!editing && !inspection ? handlers : {})}>{children}</group>;
}
