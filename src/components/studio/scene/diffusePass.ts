import { screenOutput } from './interiorTone';
import { Color, MeshLambertMaterial, MeshStandardMaterial } from 'three';
import type { Material, Mesh } from 'three';

const averageBounce = new Color(1.018, .995, .951).multiplyScalar(1 - .21 / 2);

export function diffusePass() {
  const cache = new Map<MeshStandardMaterial, MeshLambertMaterial>();
  const originals = new Map<Mesh, Material | Material[]>();
  function convert(source: Material) {
    // The guitar's Sienna finish, maple inlays and fret markers are compiled into its PBR shader.
    if (!(source instanceof MeshStandardMaterial) || source.userData.keepPhysicalFinish) return source;
    let target = cache.get(source);
    if (!target) {
      target = new MeshLambertMaterial({
        color: source.color, emissive: source.emissive, map: source.map,
        alphaMap: source.alphaMap, emissiveMap: source.emissiveMap, vertexColors: source.vertexColors,
        side: source.side, transparent: source.transparent, depthWrite: source.depthWrite,
        depthTest: source.depthTest, alphaTest: source.alphaTest, toneMapped: source.toneMapped,
        polygonOffset: source.polygonOffset, polygonOffsetFactor: source.polygonOffsetFactor,
        polygonOffsetUnits: source.polygonOffsetUnits,
      });
      target.aoMap = source.aoMap;
      if (source.emissiveMap) {
        target.onBeforeCompile = shader => screenOutput(shader, source.userData.displayPanel === true);
      }
      cache.set(source, target);
      source.addEventListener('dispose', function release() {
        source.removeEventListener('dispose', release);
        cache.get(source)?.dispose();
        cache.delete(source);
      });
    }
    target.color.copy(source.color).multiply(averageBounce).multiplyScalar(1 - .44 * source.metalness);
    target.emissive.copy(source.emissive);
    target.emissiveIntensity = source.emissiveIntensity;
    target.visible = source.visible;
    target.opacity = source.opacity;
    if (source.map !== target.map || source.emissiveMap !== target.emissiveMap) {
      target.map = source.map;
      target.emissiveMap = source.emissiveMap;
      target.needsUpdate = true;
    }
    return target;
  }
  return {
    apply(mesh: Mesh) {
      originals.set(mesh, mesh.material);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material);
    },
    restore() {
      for (const [mesh, original] of originals) mesh.material = original;
      originals.clear();
    },
    dispose() {
      for (const material of cache.values()) material.dispose();
      cache.clear();
    },
  };
}
