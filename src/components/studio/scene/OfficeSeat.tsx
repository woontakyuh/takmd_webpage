import { useThree } from '@react-three/fiber';
import { startTransition, type ReactNode, useRef } from 'react';
import { MathUtils, Vector3, type Group } from 'three';
import { useArrangement } from '../arrangement';
import { useSceneAction } from './useSceneAction';
import { useSceneInspection } from './SceneInspection';
import { ROOM } from './config';

// 18° true north, between the island pavilions and the Banpo crossing.
// In this room the rear normal is 328° and the side normal is 58°.
const riverSeat = {
  yaw: Math.PI - (50 * Math.PI) / 180,
  // Lean right on the cushion without moving either piece of furniture.
  lean: 0.21,
} as const;
export function riverSeatView(aspect: number) {
  const { yaw, lean } = riverSeat;
  // The near upright ends at 39° from the rear normal. Keep the left
  // viewing ray beyond it, without cropping the pavilions in portrait.
  const halfWidth = Math.min(Math.atan(aspect * Math.tan(MathUtils.degToRad(14.5))), MathUtils.degToRad(16));
  const turn = Math.max(0, halfWidth - MathUtils.degToRad(10.5));
  const fov = Math.max(18, 2 * MathUtils.radToDeg(Math.atan(Math.tan(halfWidth) / aspect)));
  // Wide screens trim the bottom of the frame. Keep the floating decks
  // above the lower edge with lens shift, leaving the optical axis level.
  const drop = Math.max(0.035, 0.229 - Math.tan(MathUtils.degToRad(fov / 2)));
  return {
    x: ROOM.lounge.position[0] - lean * Math.cos(yaw),
    z: ROOM.lounge.position[2] + lean * Math.sin(yaw),
    yaw: yaw - turn,
    fov,
    drop,
  };
}

type SeatName = 'sofa' | 'eames';

export function OfficeSeat({ seat, children }: { seat: SeatName; children: ReactNode }) {
  const { inspection, setInspection } = useSceneInspection();
  const { editing } = useArrangement();
  const size = useThree(state => state.size);
  const group = useRef<Group>(null);
  const sofa = seat === 'sofa';
  const origin = (sofa ? ROOM.sofa : ROOM.lounge).position;
  const { handlers } = useSceneAction({
    disabled: !!inspection || editing,
    onActivate: () => {
      if (!group.current) return;
      const view = riverSeatView(size.width / size.height);
      const eye = group.current.localToWorld(sofa ? new Vector3(...origin) : new Vector3(view.x, origin[1], view.z));
      eye.y += sofa ? 1.05 : 1;
      // Keep the listening vertex. A shorter pivot lets the view yaw in
      // place, even when the gaze passes through the glass.
      const yaw = sofa ? 0 : view.yaw;
      // The inspection context reaches the whole office. Let React yield
      // between subtrees while preparing the first seated frame.
      startTransition(() => setInspection({
        id: 'seat-' + seat,
        seat,
        position: eye.toArray(),
        target: [eye.x + Math.sin(yaw), eye.y - (sofa ? 0.025 : view.drop), eye.z + Math.cos(yaw)],
      }));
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
