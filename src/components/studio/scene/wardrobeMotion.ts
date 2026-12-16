import { MathUtils } from 'three';
import { garmentFront, railDepth } from './officePlan';

export function garmentPose(progress: number) {
  // Lift the hook clear of the rail, pull through the opening, then turn the shoulders.
  const pull = MathUtils.smootherstep(progress, .18, .79);
  return {
    y: .054 * (MathUtils.smoothstep(progress, 0, .18) - MathUtils.smoothstep(progress, .42, .75)),
    z: (garmentFront - railDepth) * (1 - pull),
    yaw: -Math.PI / 2 * MathUtils.smootherstep(progress, .52, 1),
  };
}
