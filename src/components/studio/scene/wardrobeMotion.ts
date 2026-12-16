import { MathUtils } from 'three';

// The gi shoulders span 550 mm. Leave 23 mm between the sleeve and the back panel.
export const railDepth = 2.976;
export function garmentPose(progress: number) {
  // Lift the hook clear of the rail, pull through the opening, then turn the shoulders.
  const pull = MathUtils.smootherstep(progress, .10, .79);
  return {
    y: .054 * (MathUtils.smoothstep(progress, 0, .18) - MathUtils.smoothstep(progress, .42, .75)),
    z: 2.30 - railDepth + (railDepth - 2.45) * pull,
    yaw: -Math.PI / 2 * MathUtils.smootherstep(progress, .52, 1),
  };
}
