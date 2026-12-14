import { lazy, Suspense } from 'react';
import { SceneBoundary } from '../OfficePoster';
import { useRoomReady } from './DeferredAssets';
import { usePhone } from './Device';
import { ROOM } from './config';

const { leftX, window: { bottom, top, width, centerZ } } = ROOM.architecture;
const Diorama = lazy(() => import('./BanpoDiorama').then(module => ({ default: module.BanpoDiorama })));
const FullRiver = lazy(() => import('./WindowSky').then(module => ({ default: module.WindowSky })));
type RiverProps = {
  readonly night: boolean;
  readonly sky: readonly [string, string];
  readonly overview: boolean;
  readonly reducedMotion: boolean;
};

export function RiverView({ night, sky, overview, reducedMotion }: RiverProps) {
  const ready = useRoomReady();
  const phone = usePhone();
  const mode = new URLSearchParams(window.location.search).get('river3d');
  const full = overview && !phone && !reducedMotion && (mode === '' || mode === '1');
  return <>
    <mesh name="Banpo sky" position={[leftX - .045, (bottom + top) / 2, centerZ]}
      renderOrder={-100} raycast={() => undefined}>
      <boxGeometry args={[.002, top - bottom, width]} />
      <shaderMaterial depthWrite={false} toneMapped={false}
        uniforms={{ night: { value: Number(night) } }}
        vertexShader={`varying float h;
          void main() {
            h = position.y;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          }`}
        fragmentShader={`varying float h;
          uniform float night;
          void main() {
            float t = smoothstep(.15, 1., h);
            vec3 day = mix(vec3(.9,.93,.95), vec3(.36,.68,.94), t);
            vec3 dusk = mix(vec3(.19,.30,.46), vec3(.04,.085,.19), t);
            gl_FragColor = vec4(mix(day, dusk, night), 1.);
          }`} />
    </mesh>
    {ready && <SceneBoundary onError={() => console.warn('River geometry unavailable.')}><Suspense fallback={null}>
      {full ? <FullRiver colors={sky} reducedMotion={reducedMotion} />
        : <Diorama phone={phone} night={night} reducedMotion={reducedMotion} />}
    </Suspense></SceneBoundary>}
  </>;
}
