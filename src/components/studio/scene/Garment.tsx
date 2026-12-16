import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DoubleSide, Mesh, Texture } from 'three';
import type { BufferGeometry, Group, Material, MeshStandardMaterial } from 'three';
import { SceneBoundary } from '../OfficePoster';
import { whenMotionIdle } from './motionIdle';
import { miniatureGeometry } from './officeMiniatures';
import { useRoomReady } from './DeferredAssets';

const Coat = lazy(async () => ({ default: (await import('./GarmentDetail')).DoctorCoat }));
const Gi = lazy(async () => ({ default: (await import('./GarmentDetail')).JiuJitsuGi }));

type Status = 'loading' | 'ready' | 'failed';
type Props = { coat: boolean; requested: boolean; onStatus: (value: Status) => void };

function Prepared({ coat, onStatus }: Props) {
  const root = useRef<Group>(null);
  const gl = useThree(state => state.gl);
  useLayoutEffect(() => {
    const textures = new Set<Texture>();
    root.current!.traverse(object => {
      if (!(object instanceof Mesh)) return;
      for (const material of [object.material].flat()) {
        for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
      }
    });
    const queue = [...textures];
    let cancel: () => void;
    const stage = () => {
      const texture = queue.shift();
      if (!texture) return onStatus('ready');
      gl.initTexture(texture);
      cancel = whenMotionIdle(stage);
    };
    cancel = whenMotionIdle(stage);
    return () => cancel();
  }, [gl, onStatus]);
  return <group ref={root}>{coat ? <Coat /> : <Gi />}</group>;
}

export function Garment({ coat, requested, onStatus }: Props) {
  const room = useRoomReady();
  const [armed, arm] = useState(false);
  const [status, setStatus] = useState<Status>('loading');
  const geometry = useMemo(() => miniatureGeometry(coat ? 'coat' : 'gi', 0), [coat]);
  const preview = useRef<Mesh<BufferGeometry, MeshStandardMaterial>>(null);
  const detail = useRef<Group>(null);
  const opacity = useRef(0);
  const shown = useRef(false);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    if (!room || armed) return;
    if (requested) return arm(true);
    let cancel: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      cancel = whenMotionIdle(() => arm(true));
    }, coat ? 10500 : 13500);
    return () => { clearTimeout(timer); cancel?.(); };
  }, [room, requested, armed, coat]);
  useEffect(() => {
    if (status === 'failed') onStatus('failed');
    invalidate();
  }, [status, requested, invalidate, onStatus]);

  useFrame(({ invalidate }, delta) => {
    if (status !== 'ready' || !requested || shown.current || !detail.current || !preview.current) return;
    const t = opacity.current = Math.min(1, opacity.current + Math.min(delta,.05) / .16);
    preview.current.material.opacity = 1-t;
    detail.current.visible = true;
    detail.current.traverse(m => {
      if (!(m instanceof Mesh)) return;
      for (const material of [m.material].flat() as Material[]) {
        material.opacity = t;
        material.transparent = t < 1 || !material.depthWrite;
      }
    });
    if (t === 1) {
      preview.current.visible = false;
      shown.current = true;
      onStatus('ready');
    }
    invalidate();
  });
  return <>
    <mesh ref={preview} name={coat ? 'Coat silhouette' : 'Gi silhouette'} geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors side={DoubleSide} transparent roughness={.88} />
    </mesh>
    <group visible={false} ref={detail}>
      {armed && <SceneBoundary onError={() => setStatus('failed')}>
        <Suspense fallback={null}><Prepared coat={coat} requested={requested} onStatus={setStatus} /></Suspense>
      </SceneBoundary>}
    </group>
  </>;
}
