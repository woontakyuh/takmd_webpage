import { Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { DoubleSide, SRGBColorSpace, Vector3 } from 'three';
import type { Group } from 'three';
import { SceneBoundary } from '../OfficePoster';
import { useRoomReady } from './DeferredAssets';
import { ROOM } from './config';
import { miniatureGeometry, nearMiniature } from './officeMiniatures';
import type { Miniature } from './officeMiniatures';

const names = {
  coat: 'Hanging physician coat',
  spine: 'Anatomical spine specimen',
  pig: 'Reference pale-pink plush pig',
  scope: 'Reference biportal scope and working sheath',
  mouse: 'MX Master pale grey housing',
  guitar: 'Fender USA Stratocaster Sienna Sunburst on floor stand',
};

function DetailDraw({ children }: { readonly children: ReactNode }) {
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => invalidate(), [invalidate]);
  return children;
}

function PocketLogo() {
  const patch = useTexture('/models/garments/chamjoeun-pocket-embroidery.webp');
  useLayoutEffect(() => {
    patch.colorSpace = SRGBColorSpace;
    patch.needsUpdate = true;
  }, [patch]);
  return <mesh name="Chamjoeun Hospital pocket embroidery" position={[.077, -.395, -.097]}
    rotation={[0, Math.PI / 2, 0]} receiveShadow>
    <planeGeometry args={[.0965, .11]} />
    <meshStandardMaterial map={patch} transparent alphaTest={.05} roughness={1} depthWrite={false} />
  </mesh>;
}

type PreviewProps = { readonly item: Miniature; readonly focused?: boolean; readonly children: ReactNode };

export function OrganicPreview({ item, focused = false, children }: PreviewProps) {
  const ready = useRoomReady();
  const anchor = useRef<Group>(null);
  const center = useMemo(() => new Vector3(), []);
  const lastEye = useMemo(() => new Vector3(), []);
  const nearFor = useRef(0);
  const [requested, request] = useState(false);
  const [failed, fail] = useState(false);
  const geometry = useMemo(() => miniatureGeometry(item, ROOM.spine.height), [item]);
  useLayoutEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera, invalidate }, delta) => {
    if (!ready || requested || !anchor.current) return;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (!geometry.boundingSphere) return;
    anchor.current.localToWorld(center.copy(geometry.boundingSphere.center));
    if (focused) return request(true);
    if (!nearMiniature(camera, center, item)) {
      nearFor.current = 0;
      return;
    }
    nearFor.current = lastEye.distanceToSquared(camera.position) < 1e-6
      ? nearFor.current + Math.min(delta, .05) : 0;
    lastEye.copy(camera.position);
    if (nearFor.current >= .18) request(true);
    else invalidate();
  });
  const preview = <mesh name={names[item]} geometry={geometry} visible castShadow receiveShadow>
    {item === 'coat' && <PocketLogo />}
    <meshStandardMaterial vertexColors side={DoubleSide} roughness={item === 'scope' ? .32 : .74}
      metalness={item === 'scope' ? .52 : 0} />
  </mesh>;
  return <group ref={anchor}>
    {requested && !failed ? <SceneBoundary onError={() => fail(true)}>
      <Suspense fallback={preview}><DetailDraw>{children}</DetailDraw></Suspense>
    </SceneBoundary> : preview}
  </group>;
}
