import { useGLTF } from '@react-three/drei';
import { useOfficeTextures } from './officeTextures';
import './organicDecoder';
import { useEffect, useMemo } from 'react';
import { useRoomReady } from './DeferredAssets';
import { usePhone } from './Device';
import { Box3, BufferGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Raycaster, SRGBColorSpace, Vector3 } from 'three';
import type { Material, Texture } from 'three';
import { RACK_RAIL_HALF_HEIGHT } from './GarmentRack';

// The phone derivative changes only texture images, with geometry bytes checked by its build script.
const COAT_URL = '/models/garments/physician-coat-2k.glb?v=20260918-original' as const;
const COAT_URL_PHONE = '/models/garments/physician-coat-phone.glb' as const;
// The gi at about a third of its triangles (gltf-transform simplify, ratio 0.3), for phones.
const GI_URL_PHONE = '/models/garments/control-gi-phone-packed.glb?v=20260925' as const;
const GI_URL = '/models/garments/control-gi.glb?v=20260918-meshopt' as const;
export const ROOM_COAT = '/models/garments/physician-coat-room.glb';
export const ROOM_GI = '/models/garments/control-gi-room.glb';
const ASSEMBLY_HEIGHT = 0.9;
// Measured inner hook crowns in the original GLBs; their shoulder planes are YZ.
const HOOK_CONTACT = {
  [COAT_URL]: [-0.0137, 0.4852, 0.001],
  [GI_URL]: [-0.0038, 0.486, -0.002],
} as const;
const HOOK_RAIL_LIFT = {
  [COAT_URL]: 0.003961,
  [GI_URL]: 0.006728,
} as const;
const COAT_HOOK_BASE = 0.414;
const COAT_HOOK_TRANSITION = 0.025;
const COAT_HOOK_EXTRA_WIDTH = 0.3;

type GarmentUrl = typeof COAT_URL | typeof GI_URL;

type HangingGarmentProps = {
  readonly url: GarmentUrl;
  readonly emblem?: Texture;
  // The file to load when it differs from the canonical url (the phone's lighter garment).
  readonly file?: string;
};

function coatPocketEmbroidery(garment: Mesh, texture: Texture) {
  const geometry = new PlaneGeometry(0.105, 0.12, 8, 12);
  const positions = geometry.getAttribute('position');
  // Only triangles spanning the embroidery rectangle can meet these local -X rays.
  const surface = new BufferGeometry();
  const vertices = garment.geometry.getAttribute('position');
  const index = garment.geometry.index;
  const triangles: number[] = [];
  for (let i = 0; i < (index?.count ?? vertices.count); i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i+1) : i+1;
    const c = index ? index.getX(i+2) : i+2;
    const y0 = vertices.getY(a), y1 = vertices.getY(b), y2 = vertices.getY(c);
    const z0 = vertices.getZ(a), z1 = vertices.getZ(b), z2 = vertices.getZ(c);
    if (Math.max(y0,y1,y2) < -.025 || Math.min(y0,y1,y2) > .095 ||
        Math.max(z0,z1,z2) < -.1575 || Math.min(z0,z1,z2) > -.0525) continue;
    triangles.push(a,b,c);
  }
  surface.setAttribute('position', vertices);
  surface.setIndex(triangles);
  const pocket = new Mesh(surface, garment.material);
  const ray = new Raycaster();
  for (let i = 0; i < positions.count; i++) {
    const y = 0.035 + positions.getY(i);
    const z = -0.105 - positions.getX(i);
    ray.set(new Vector3(0.2, y, z), new Vector3(-1, 0, 0));
    const hit = ray.intersectObject(pocket)[0];
    // The folded pocket rises up to 1.91 mm above the linear grid between samples.
    positions.setXYZ(i, (hit?.point.x ?? 0.065) + .0026, y, z);
  }
  surface.dispose();
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({
    map: texture, transparent: true, alphaTest: 0.05,
    roughness: 1, metalness: 0, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
  const emblem = new Mesh(geometry, material);
  emblem.name = 'Chamjoeun Hospital pocket embroidery';
  emblem.receiveShadow = true;
  return emblem;
}

function widenCoatHook(source: BufferGeometry) {
  const geometry = source.clone();
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const normal = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    if (y <= COAT_HOOK_BASE) continue;
    const transition = Math.min(1, (y - COAT_HOOK_BASE) / COAT_HOOK_TRANSITION);
    const widening = 1 + COAT_HOOK_EXTRA_WIDTH * transition * transition * (3 - 2 * transition);
    const wideningDerivative = COAT_HOOK_EXTRA_WIDTH * 6 * transition * (1 - transition) / COAT_HOOK_TRANSITION;
    const z = positions.getZ(i) - HOOK_CONTACT[COAT_URL][2];
    positions.setZ(i, HOOK_CONTACT[COAT_URL][2] + z * widening);
    const correctedNormalZ = normals.getZ(i) / widening;
    normal.set(normals.getX(i), normals.getY(i) - z * wideningDerivative * correctedNormalZ, correctedNormalZ).normalize();
    normals.setXYZ(i, normal.x, normal.y, normal.z);
  }
  positions.needsUpdate = true;
  normals.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function HangingGarment({ url, file = url, emblem }: HangingGarmentProps) {
  const room = file === ROOM_COAT || file === ROOM_GI;
  const ready = useRoomReady();
  const { scene } = useGLTF(file);
  const fitted = useMemo(() => {
    const model = scene.clone(true);
    const ownedGeometries: BufferGeometry[] = [];
    const ownedMaterials: Material[] = [];
    const coatMeshes: Mesh[] = [];
    model.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      // The loader cache is shared across mounts. Fade only private materials.
      const copy = (source: Material) => {
        const material = source.clone();
        ownedMaterials.push(material);
        return material;
      };
      child.material = Array.isArray(child.material) ? child.material.map(copy) : copy(child.material);
      child.castShadow = true;
      child.receiveShadow = true;
      if (url === COAT_URL) {
        child.geometry = widenCoatHook(child.geometry);
        ownedGeometries.push(child.geometry);
        coatMeshes.push(child);
      }
    });

    const bounds = new Box3().setFromObject(model);
    const size = bounds.getSize(new Vector3());
    const scale = ASSEMBLY_HEIGHT / Math.max(size.y, 0.000_001);
    if (emblem) {
      coatMeshes.forEach(mesh => {
        const patch = coatPocketEmbroidery(mesh, emblem);
        if (room) patch.name = 'Room coat pocket embroidery';
        mesh.add(patch);
        ownedGeometries.push(patch.geometry);
        ownedMaterials.push(patch.material);
      });
    }
    const [hookX, hookY, hookZ] = HOOK_CONTACT[url];
    model.position.set(
      -hookX,
      (RACK_RAIL_HALF_HEIGHT + HOOK_RAIL_LIFT[url]) / scale - hookY,
      -hookZ,
    );

    // Submit the critical garments on the first frame even if a narrow
    // viewport starts a few degrees outside the wardrobe.
    if (room) model.traverse(child => { if (child instanceof Mesh) child.frustumCulled = false; });
    return { model, scale, ownedGeometries, ownedMaterials };
  }, [scene, url, emblem, room]);
  useEffect(() => {
    if (room && ready) fitted.model.traverse(child => { if (child instanceof Mesh) child.frustumCulled = true; });
  }, [room, ready, fitted]);
  useEffect(() => () => {
    fitted.ownedGeometries.forEach(geometry => geometry.dispose());
    fitted.ownedMaterials.forEach(material => material.dispose());
  }, [fitted]);

  return (
    <group name={room ? (url === COAT_URL ? 'Room physician coat' : 'Room Control gi')
      : (url === COAT_URL ? 'Hanging physician coat' : 'Hanging Control gi')} scale={fitted.scale}>
      <primitive object={fitted.model} dispose={null} />
    </group>
  );
}

export function DoctorCoat({ room = false }: { room?: boolean }) {
  const phone = usePhone();
  const [source] = useOfficeTextures(['/models/garments/chamjoeun-pocket-embroidery.webp'], !room);
  const emblem = useMemo(() => {
    const texture = source.clone();
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }, [source]);
  useEffect(() => () => emblem.dispose(), [emblem]);
  return <HangingGarment url={COAT_URL} file={room ? ROOM_COAT : phone ? COAT_URL_PHONE : COAT_URL} emblem={emblem} />;
}

export function JiuJitsuGi({ room = false }: { room?: boolean }) {
  const phone = usePhone();
  return <HangingGarment url={GI_URL} file={room ? ROOM_GI : phone ? GI_URL_PHONE : GI_URL} />;
}
