import { type ReactNode, useRef } from 'react';
import { Vector3, type Group } from 'three';
import { useArrangement } from '../arrangement';
import { useSceneAction } from './useSceneAction';
import { useSceneInspection } from './SceneInspection';
import { ROOM } from './config';

// 18° true north, between the island pavilions and the Banpo crossing.
// In this room the rear normal is 328° and the side normal is 58°.
export const riverSeat = {
  yaw: Math.PI - (50 * Math.PI) / 180,
  fov: 25,
  phoneFov: 29,
  drop: 0.035,
  downLimit: -0.05,
} as const;
type SeatName = 'sofa' | 'eames';

export function OfficeSeat({ seat, children }: { seat: SeatName; children: ReactNode }) {
  const { inspection, setInspection } = useSceneInspection();
  const { editing } = useArrangement();
  const group = useRef<Group>(null);
  const sofa = seat === 'sofa';
  const origin = (sofa ? ROOM.sofa : ROOM.lounge).position;
  const { handlers } = useSceneAction({
    disabled: !!inspection || editing,
    onActivate: () => {
      if (!group.current) return;
      const eye = group.current.localToWorld(new Vector3(...origin));
      eye.y += sofa ? 1.05 : 1;
      // Keep the listening vertex. A shorter pivot lets the view yaw in
      // place, even when the gaze passes through the glass.
      const yaw = sofa ? 0 : riverSeat.yaw;
      setInspection({
        id: 'seat-' + seat,
        seat,
        position: eye.toArray(),
        target: [eye.x + Math.sin(yaw), eye.y - (sofa ? 0.025 : riverSeat.drop), eye.z + Math.cos(yaw)],
      });
    },
  });
  return (
    <group
      ref={group}
      name={'Sit ' + seat}
      userData={{ batchRoot: true }}
      {...(!editing && !inspection ? handlers : {})}
    >
      {children}
    </group>
  );
}

// A reversible swivel of the existing chair and footrest, with the footrest
// pulled in 19 cm to clear the corner glazing. No new furniture or textures.
export function windowChair() {
  const [x, y, z] = ROOM.lounge.position;
  return {
    yaw: riverSeat.yaw,
    footrest: [x + 0.81 * Math.sin(riverSeat.yaw), y, z + 0.81 * Math.cos(riverSeat.yaw)] as const,
  };
}
