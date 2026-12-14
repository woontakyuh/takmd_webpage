import { useEffect, useLayoutEffect, useState } from 'react';
import { SRGBColorSpace } from 'three';
import { useRoomReady } from './DeferredAssets';
import { usePhone } from './Device';
import { ROOM } from './config';
import { useTexture } from '@react-three/drei';
import { useThree } from '@react-three/fiber';

const { leftX, window: { bottom, top, width, centerZ } } = ROOM.architecture;
type Sky = typeof import('./WindowSky').WindowSky;
type RiverProps = {
  readonly night: boolean;
  readonly sky: readonly [string, string];
  readonly overview: boolean;
  readonly reducedMotion: boolean;
};

export function RiverView({ night, sky, overview, reducedMotion }: RiverProps) {
  const ready = useRoomReady();
  const phone = usePhone();
  const [WindowSky, setWindowSky] = useState<Sky | null>(null);
  useEffect(() => {
    if (!ready || !overview || phone || reducedMotion || WindowSky) return;
    const river3d = new URLSearchParams(window.location.search).get('river3d');
    if (river3d !== '' && river3d !== '1') return;
    let active = true;
    const timer = window.setTimeout(() => {
      import('./WindowSky').then(module => {
        if (active) setWindowSky(() => module.WindowSky);
      }).catch(() => console.warn('Using the still Han River view.'));
    }, 1500);
    return () => { active = false; window.clearTimeout(timer); };
  }, [ready, overview, phone, reducedMotion, WindowSky]);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => invalidate(), [WindowSky, invalidate]);
  return WindowSky && !phone && !reducedMotion
    ? <WindowSky colors={sky} reducedMotion={reducedMotion} />
    : <StillRiver night={night} />;
}

function StillRiver({ night }: { readonly night: boolean }) {
  const image = useTexture('/studio/banpo-' + (night ? 'night' : 'day') + '.webp');
  image.colorSpace = SRGBColorSpace;
  return <mesh position={[leftX - .04, (bottom + top) / 2, centerZ]} rotation={[0, Math.PI / 2, 0]}>
    <planeGeometry args={[width, top - bottom]} />
    <meshBasicMaterial map={image} toneMapped={false} />
  </mesh>;
}
