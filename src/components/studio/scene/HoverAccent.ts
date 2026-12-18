import { Color, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import type { Material, Object3D } from 'three';

export const readingObject = new WeakMap<HTMLCanvasElement, Object3D>();

type Finish = MeshBasicMaterial | MeshLambertMaterial | MeshStandardMaterial;
type Saved = { material: Finish; color: Color; emissive: Color; intensity: number; opacity: number };

// Called after the low-tier diffuse pass, restored before it unwinds. No material
// replacement, shader variants or persistent changes to animated device surfaces.
export function createAccentPass() {
  const tint = new Color();
  const saved: Saved[] = [];
  const materials = new Set<Material>();
  let count = 0;
  function collect(object: Object3D) {
    if (!(object instanceof Mesh)) return;
    if (Array.isArray(object.material)) object.material.forEach(m => materials.add(m));
    else materials.add(object.material);
  }
  function apply(root: Object3D, reading = false) {
    root.traverseVisible(collect);
    // A finish shared outside the target must never light up a neighbour.
    function exclude(node: Object3D) {
      if (node === root || !node.visible) return;
      if (node instanceof Mesh) {
        if (Array.isArray(node.material)) node.material.forEach(m => materials.delete(m));
        else materials.delete(node.material);
      }
      node.children.forEach(exclude);
    }
    let scene = root;
    while (scene.parent) scene = scene.parent;
    exclude(scene);
    for (const m of materials) {
      if (!m.visible || !m.colorWrite || !(m instanceof MeshStandardMaterial || m instanceof MeshLambertMaterial || m instanceof MeshBasicMaterial)) continue;
      const record = saved[count++] ??= { material: m, color: new Color(), emissive: new Color(), intensity: 0, opacity: 0 };
      record.material = m;
      record.color.copy(m.color);
      record.opacity = m.opacity;
      if (m instanceof MeshBasicMaterial) {
        if (m.transparent && m.opacity < .2) m.opacity += .045;
        else m.color.multiplyScalar(1.12).addScalar(.015);
      } else {
        record.emissive.copy(m.emissive);
        record.intensity = m.emissiveIntensity;
        if (m.map && !m.emissiveMap && m.emissive.getHex() === 0) m.color.multiplyScalar(reading ? 1.57 : 1.13);
        else {
          m.emissive.multiplyScalar(m.emissiveIntensity).add(tint.copy(m.color).multiplyScalar(reading ? .063 : .045)).addScalar(.012);
          m.emissiveIntensity = 1;
        }
      }
    }
    materials.clear();
  }
  function restore() {
    while (count) {
      const record = saved[--count], m = record.material;
      m.color.copy(record.color);
      m.opacity = record.opacity;
      if (!(m instanceof MeshBasicMaterial)) {
        m.emissive.copy(record.emissive);
        m.emissiveIntensity = record.intensity;
      }
    }
  }
  return { apply, restore };
}
