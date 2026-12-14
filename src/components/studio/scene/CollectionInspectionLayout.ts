import { Matrix4, Vector3 } from 'three';
import type { Box3, Camera } from 'three';
import { focusFov } from './config';
import type { Point } from './config';

export type CollectionCopyPlacement = 'left' | 'bottom' | 'right' | 'upper-right';
type Viewport = { readonly width: number; readonly height: number };
type ScreenBounds = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
type CopyLayout = {
  readonly placement: CollectionCopyPlacement;
  readonly copyWidth: number;
  readonly copyHeight: number;
  readonly gap: number;
};

export function collectionCopyWidth({ width, height }: Viewport) {
  return width < 760 || width < height ? Math.min(420, width - 32) : Math.min(360, width * .28);
}

// Rotate the world box into camera axes before fitting tilted plaques and folded leaves.
export function frontPose(bounds: Box3, front: Vector3, viewport: Viewport, frameWidth: number, frameHeight: number) {
  const fov = focusFov(null, viewport.width < 760, viewport.width, viewport.height);
  const center = bounds.getCenter(new Vector3());
  const orientation = new Matrix4().lookAt(front, new Vector3(), new Vector3(0, 1, 0));
  const size = bounds.clone().applyMatrix4(orientation.transpose()).getSize(new Vector3());
  const focalLength = viewport.height / (2 * Math.tan(fov * Math.PI / 360));
  const distance = size.z / 2 + focalLength * Math.max(size.x / frameWidth, size.y / frameHeight);
  return { target: center.toArray(), position: center.addScaledVector(front, distance).toArray() };
}

export function fitCollectionItem(bounds: Box3, preferred: CollectionCopyPlacement, viewport: Viewport,
  naturalCopyHeight: number, obstacle?: Box3, front = new Vector3(0, 0, -1)): CopyLayout & { readonly offsetY: number; readonly position: Point; readonly target: Point } {
  const { width, height } = viewport;
  const stacked = width < 760 || width < height || preferred === 'bottom';
  const placement = stacked ? 'bottom' : preferred;
  const copyWidth = collectionCopyWidth(viewport);
  const gap = width < 760 ? 16 : 24;
  const availableHeight = Math.max(160, height - 144);
  const copyHeight = Math.min(naturalCopyHeight, Math.max(96, availableHeight * (stacked ? .45 : .7)));
  const frameWidth = width - 48 - (stacked ? 0 : 2 * (copyWidth + gap));
  const offsetY = stacked ? (copyHeight + gap) / 2 : 0;
  let frameHeight = stacked ? availableHeight - 2 * offsetY : availableHeight * .88;
  if (placement === 'upper-right' && obstacle) {
    const centerY = (bounds.max.y + bounds.min.y) / 2;
    const rise = (obstacle.max.y - centerY) / (bounds.max.y - bounds.min.y);
    if (rise > 0) frameHeight = Math.min(frameHeight, (height / 2 - 16 - gap - copyHeight) / rise);
  }
  return { placement, copyWidth, copyHeight, gap, offsetY, ...frontPose(bounds, front, viewport, frameWidth, Math.max(48, frameHeight)) };
}

export function projectCollectionBounds(bounds: Box3, camera: Camera, { width, height }: Viewport): ScreenBounds {
  const point = new Vector3();
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        point.set(x, y, z).project(camera);
        const screenX = (point.x + 1) * width / 2;
        const screenY = (1 - point.y) * height / 2;
        left = Math.min(left, screenX); right = Math.max(right, screenX);
        top = Math.min(top, screenY); bottom = Math.max(bottom, screenY);
      }
    }
  }
  return { left, right, top, bottom };
}

export function positionCollectionCopy(object: ScreenBounds, layout: CopyLayout, viewport: Viewport, obstacle?: ScreenBounds) {
  const { placement, copyWidth, copyHeight, gap } = layout;
  const centerY = (object.top + object.bottom - copyHeight) / 2;
  let left: number, top: number;
  switch (placement) {
    case 'left': left = object.left - gap - copyWidth; top = centerY; break;
    case 'right': left = object.right + gap; top = centerY; break;
    case 'upper-right': left = object.right + gap; top = (obstacle?.top ?? object.top) - gap - copyHeight; break;
    case 'bottom': left = (object.left + object.right - copyWidth) / 2; top = object.bottom + gap; break;
    default: return placement satisfies never;
  }
  return {
    left: Math.max(16, Math.min(viewport.width - copyWidth - 16, left)),
    top: Math.max(16, Math.min(viewport.height - copyHeight - 72, top)),
  };
}
