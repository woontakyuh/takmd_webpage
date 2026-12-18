import { startTransition, type ReactNode, useRef } from 'react';
import { Vector3, type Group } from 'three';
import { useArrangement } from '../arrangement';
import { useSceneAction } from './useSceneAction';
import { useSceneInspection } from './SceneInspection';
import { ROOM } from './config';
import { plan } from './officePlan';

export function OfficeSeat({ children }: { children: ReactNode }) {
  const { inspection, setInspection } = useSceneInspection();
  const { editing } = useArrangement();
  const group = useRef<Group>(null);
  const { handlers } = useSceneAction({
    disabled: !!inspection || editing,
    onActivate: () => {
      if (!group.current) return;
      const eye = new Vector3(...ROOM.sofa.position);
      eye.y += plan.main.seat + .645;
      const target = eye.clone().add(new Vector3(0, -.025, 1));
      group.current.localToWorld(eye);
      group.current.localToWorld(target);
      startTransition(() => setInspection({
        id: 'seat-sofa', seat: 'sofa', position: eye.toArray(), target: target.toArray(),
      }));
    },
  });
  return <group ref={group} name="Sit sofa" userData={{ batchRoot: true }}
    {...(!editing && !inspection ? handlers : {})}>{children}</group>;
}
