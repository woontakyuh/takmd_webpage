import { MathUtils, Matrix4, Quaternion, Vector3, type Camera } from 'three';
import { dimensions, profile, slot, type Bottle } from './cellarLayout';

export type BottleTurn = { angle: number; manual: boolean };
export type BottleMotion = ReturnType<typeof bottleMotion>;

export function inspectionLayout(width: number, height: number) {
  const stacked = height >= width;
  return stacked ? { x: 0.5, y: 0.26, height: 0.38 } : { x: 0.67, y: 0.47, height: 0.69 };
}

const up = new Vector3(0, 1, 0);
const wineToUpright = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 1).normalize(), Math.PI);

// Move a single span of the indexed rack in the vertex shader. Everything
// stays in shelf space, including the inverse of the wine cradle rotation.
export function bottleMotion(list: Bottle[], cold: boolean) {
  const id = { value: -1 },
    dim = { value: 0 },
    matrix = { value: new Matrix4() };
  const screenUp = new Vector3();
  const inverse = new Matrix4(),
    pivot = new Matrix4();
  const centre = new Vector3(),
    out = new Vector3(),
    goal = new Vector3(),
    eye = new Vector3();
  const facing = new Quaternion(),
    yaw = new Quaternion(),
    rotation = new Quaternion();
  let current = -1,
    progress = 0,
    elapsed = 0;

  function step(
    selected: number,
    dt: number,
    reduced: boolean,
    turn: BottleTurn,
    camera: Camera,
    world: Matrix4,
    width: number,
    height: number,
  ) {
    if (current === -1 || reduced) current = selected;
    if (current === -1) {
      id.value = -1;
      progress = dim.value = elapsed = 0;
      matrix.value.identity();
      return false;
    }
    const presenting = current === selected;
    progress = reduced ? 1 : MathUtils.clamp(progress + dt * (presenting ? 1 / 0.73 : -1 / 0.59), 0, 1);
    if (!progress) {
      current = id.value = -1;
      dim.value = elapsed = 0;
      matrix.value.identity();
      return selected >= 0;
    }
    const bottle = list[current];
    id.value = profile(bottle).index;
    const [r, h] = dimensions(bottle);
    const [x, y, z] = slot(current, cold);
    centre.set(x, y + (cold ? 0 : h / 2), z + (cold ? h / 2 : 0));
    // First clear the shelf lip along the cradle axis. Only then lift and turn.
    out.copy(centre);
    out.z += (cold ? h + 0.035 : 0.25 - z) * MathUtils.smootherstep(progress, 0, 0.4);
    const t = MathUtils.smootherstep(progress, 0.32, 1);
    dim.value = MathUtils.smoothstep(progress, 0.18, 0.88);
    inverse.copy(world).invert();
    const frame = inspectionLayout(width, height);
    const projection = camera.projectionMatrix.elements;
    const depth = (h * projection[5]) / (2 * frame.height) + r * 0.7;
    goal
      .set(
        ((2 * frame.x - 1 + projection[8]) * depth) / projection[0],
        ((1 - 2 * frame.y + projection[9]) * depth) / projection[5],
        -depth,
      )
      .applyMatrix4(camera.matrixWorld)
      .applyMatrix4(inverse);
    eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse);
    screenUp.setFromMatrixColumn(camera.matrixWorld, 1).transformDirection(inverse);
    facing.setFromRotationMatrix(pivot.lookAt(eye, goal, screenUp));
    if (presenting && progress === 1 && !turn.manual && !reduced) {
      elapsed += dt;
      turn.angle = 0.32 * Math.sin(elapsed * 0.62);
    }
    yaw.setFromAxisAngle(up, turn.angle % (2 * Math.PI));
    facing.multiply(yaw);
    if (cold) facing.multiply(wineToUpright);
    rotation.identity().slerp(facing, t);
    out.lerp(goal, t);
    out.y += 0.045 * Math.sin(t * Math.PI);
    matrix.value
      .makeRotationFromQuaternion(rotation)
      .setPosition(out)
      .multiply(pivot.makeTranslation(-centre.x, -centre.y, -centre.z));
    return !reduced && (!presenting || progress < 1 || !turn.manual);
  }
  return { id, dim, matrix, step };
}
