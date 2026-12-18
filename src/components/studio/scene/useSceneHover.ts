import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Mesh, Raycaster, type Intersection, type Object3D } from 'three';

// Fiber raycasts only event targets. An opaque chair in front of the glazing
// must not produce a window highlight. Skip this extra test during all drags.
const probe = new Raycaster();
const hits: Intersection[] = [];
function covered(event: ThreeEvent<PointerEvent>, target: Object3D) {
  probe.ray.copy(event.ray);
  probe.camera = event.camera;
  probe.far = event.distance - .001;
  function blocks(node: Object3D): boolean {
    if (node === target || !node.visible || node.name === 'Banpo diorama') return false;
    if (node instanceof Mesh) {
      const m = node.material;
      if (Array.isArray(m) || (m.visible && m.colorWrite && m.opacity > .5)) {
        hits.length = 0;
        if (node.userData.staticMerge === 'merged') Mesh.prototype.raycast.call(node, probe, hits);
        else node.raycast(probe, hits);
        if (hits.length) return true;
      }
    }
    return node.children.some(blocks);
  }
  let root = target;
  while (root.parent) root = root.parent;
  return blocks(root);
}

type Hover = { target: Object3D; leave: () => void };
const current = new WeakMap<HTMLCanvasElement, Hover>();
export const hoveredObject = (canvas: HTMLCanvasElement) => current.get(canvas)?.target;

/** Use on the same object as the tap handlers. A proxy can light its visible owner. */
export function useSceneHover(disabled = false, onChange?: (hovered: boolean) => void, owner?: RefObject<Object3D | null>) {
  const canvas = useThree(state => state.gl.domElement);
  const invalidate = useThree(state => state.invalidate);
  const active = useRef<Hover | null>(null);
  const change = useRef(onChange);
  useLayoutEffect(() => { change.current = onChange; });
  useLayoutEffect(() => () => active.current?.leave(), [canvas, disabled]);

  const hover = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const target = owner?.current ?? event.eventObject;
    if (disabled || event.pointerType !== 'mouse' || event.buttons || covered(event, target)) {
      current.get(canvas)?.leave();
      return;
    }
    if (active.current?.target === target) return;
    current.get(canvas)?.leave();
    const cursor = canvas.style.cursor;
    const leave = () => {
      window.removeEventListener('blur', leave);
      window.removeEventListener('pointerdown', leave, true);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointercancel', leave);
      current.delete(canvas);
      active.current = null;
      canvas.style.cursor = cursor;
      change.current?.(false);
      invalidate();
    };
    window.addEventListener('blur', leave);
    window.addEventListener('pointerdown', leave, true);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('pointercancel', leave);
    active.current = { target, leave };
    current.set(canvas, active.current);
    canvas.style.cursor = 'pointer';
    change.current?.(true);
    invalidate();
  };
  return {
    onPointerOver: hover,
    onPointerMove: hover,
    onPointerOut: (event: ThreeEvent<PointerEvent>) => {
      if (active.current?.target === (owner?.current ?? event.eventObject)) active.current?.leave();
    },
  };
}
