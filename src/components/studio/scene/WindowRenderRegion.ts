import { Box3, Matrix4, PerspectiveCamera, Vector3, Vector4 } from 'three';

const ray = new Vector3();

export function looksTowardRear(camera: PerspectiveCamera) {
  camera.updateMatrixWorld();
  for (let x = -1; x <= 1; x += 2) for (let y = -1; y <= 1; y += 2) {
    ray.set(x, y, -1).applyMatrix4(camera.projectionMatrixInverse).transformDirection(camera.matrixWorld);
    if (ray.z < 0) return true;
  }
  return false;
}

export type WindowRenderRegion = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export function createWindowRegionProjector(bounds: Box3) {
  const corners = [bounds.min.x, bounds.max.x].flatMap(x =>
    [bounds.min.y, bounds.max.y].flatMap(y => [bounds.min.z, bounds.max.z].map(z => new Vector3(x, y, z))));
  const point = new Vector3();
  return (camera: PerspectiveCamera, width: number, height: number): WindowRenderRegion => {
    let left = width, right = 0, top = height, bottom = 0;
    for (const corner of corners) {
      if (point.copy(corner).applyMatrix4(camera.matrixWorldInverse).z >= -camera.near) {
        return { x: 0, y: 0, width, height };
      }
      point.copy(corner).project(camera);
      const x = (point.x + 1) * width / 2;
      const y = (1 - point.y) * height / 2;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    const tile = 64;
    const x = Math.max(0, Math.min(width - 1, Math.floor((left - 2) / tile) * tile));
    const y = Math.max(0, Math.min(height - 1, Math.floor((top - 2) / tile) * tile));
    return { x, y, width: Math.max(1, Math.min(width, Math.ceil((right + 2) / tile) * tile) - x),
      height: Math.max(1, Math.min(height, Math.ceil((bottom + 2) / tile) * tile) - y) };
  };
}

export function cropExteriorCamera(camera: PerspectiveCamera, region: WindowRenderRegion, width: number, height: number) {
  const view = camera.view?.enabled ? { ...camera.view } : {
    fullWidth: width, fullHeight: height, offsetX: 0, offsetY: 0, width, height,
  };
  camera.setViewOffset(view.fullWidth, view.fullHeight,
    view.offsetX + region.x / width * view.width,
    view.offsetY + region.y / height * view.height,
    region.width / width * view.width, region.height / height * view.height);
}

export function createGlassProjector(bounds: Box3) {
  const { min, max } = bounds;
  const corners = [
    new Vector4(min.x, min.y, min.z, 1), new Vector4(max.x, min.y, max.z, 1),
    new Vector4(max.x, max.y, max.z, 1), new Vector4(min.x, max.y, min.z, 1),
  ];
  const view = corners.map(point => point.clone());
  const cut = new Vector4();
  return (matrix: Matrix4, width: number, height: number, region: Vector4) => {
    for (let i = 0; i < 4; i++) view[i].copy(corners[i]).applyMatrix4(matrix);
    let left = width, top = height, right = 0, bottom = 0;
    function include(point: Vector4) {
      const x = (1 + point.x / point.w) * width / 2;
      const y = (1 + point.y / point.w) * height / 2;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    for (let i = 0; i < 4; i++) {
      const a = view[i], b = view[(i + 1) % 4];
      const da = a.z + a.w, db = b.z + b.w;
      if (da >= 0) include(a);
      if ((da < 0) !== (db < 0)) include(cut.lerpVectors(a, b, da / (da - db)));
    }
    if (left >= right || top >= bottom) return false;
    const x = Math.max(0, Math.floor(left) - 2), y = Math.max(0, Math.floor(top) - 2);
    region.set(x, y, Math.min(width, Math.ceil(right) + 2) - x, Math.min(height, Math.ceil(bottom) + 2) - y);
    return true;
  };
}
