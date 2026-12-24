import { Vector3 } from 'three';
import { useArrangement } from '../arrangement';
import { GlowPlane } from './ScreenGlow';

const amber = new Vector3(1, .64, .17);

export function GoldAwardGlow({ focused }: { readonly focused: boolean }) {
  const { editing } = useArrangement();
  return <GlowPlane name="Gold award hover glow" position={[-.001, .076, .008]}
    width={.086} height={.070} radius={.012} spread={1/240} margin={.018}
    tint={amber} strength={focused && !editing ? .55 * .32 : 0} />;
}
