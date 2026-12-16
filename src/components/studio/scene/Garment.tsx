import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Mesh, Texture } from 'three';
import type { Group, Material } from 'three';
import { SceneBoundary } from '../OfficePoster';
import { whenMotionIdle } from './motionIdle';
import { DoctorCoat as Coat, JiuJitsuGi as Gi } from './GarmentDetail';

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
  const [status, setStatus] = useState<Status>('loading');
  const preview = useRef<Group>(null);
  const detail = useRef<Group>(null);
  const opacity = useRef(0);
  const returnTime = useRef(0);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (status === 'failed') onStatus('failed');
    invalidate();
  }, [status, requested, invalidate, onStatus]);

  useFrame(({ invalidate }, delta) => {
    const goal = requested ? 1 : 0;
    if (status !== 'ready' || opacity.current === goal || !detail.current || !preview.current) return;
    // Keep both detailed meshes during the return to the rail. Reuse the
    // decoded pair on the next inspection without drawing it at room distance.
    if (requested) returnTime.current = 0;
    else if ((returnTime.current += delta) < .52) {
      invalidate();
      return;
    }
    const step = Math.min(delta, .05) / .16;
    const t = opacity.current = requested ? Math.min(1, opacity.current + step) : Math.max(0, opacity.current - step);
    preview.current.visible = t < 1;
    preview.current.traverse(m => {
      if (!(m instanceof Mesh)) return;
      for (const material of [m.material].flat() as Material[]) {
        material.opacity = 1 - t;
        material.transparent = t > 0 || !material.depthWrite;
      }
    });
    detail.current.visible = t > 0;
    detail.current.traverse(m => {
      if (!(m instanceof Mesh)) return;
      for (const material of [m.material].flat() as Material[]) {
        material.opacity = t;
        material.transparent = t < 1 || !material.depthWrite;
      }
    });
    if (t === 1) onStatus('ready');
    if (t === 0) onStatus('loading');
    invalidate();
  });
  return <>
    <group ref={preview} name={coat ? 'Room coat assembly' : 'Room gi assembly'}>
      {coat ? <Coat room /> : <Gi room />}
    </group>
    <group visible={false} ref={detail}>
      {(requested || status === 'ready') && <SceneBoundary onError={() => setStatus('failed')}>
        <Suspense fallback={null}><Prepared coat={coat} requested={requested} onStatus={setStatus} /></Suspense>
      </SceneBoundary>}
    </group>
  </>;
}
