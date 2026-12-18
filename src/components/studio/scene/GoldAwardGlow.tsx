import { useMemo } from 'react';
import { AdditiveBlending } from 'three';
import { useArrangement } from '../arrangement';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = `
  uniform float strength;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.122, 0.107);
    vec2 q = abs(p) - vec2(0.043, 0.035) + 0.012;
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.012;
    float halo = exp(-max(edge, 0.0) * 240.0) * smoothstep(-0.002, 0.002, edge);
    float alpha = strength * halo * 0.32;
    gl_FragColor = vec4(vec3(1.0, 0.64, 0.17), alpha);
  }
`;

export function GoldAwardGlow({ focused }: { readonly focused: boolean }) {
  const { editing } = useArrangement();
  const uniforms = useMemo(() => ({ strength: { value: focused && !editing ? .55 : 0 } }), [focused, editing]);
  return <mesh name="Gold award hover glow" position={[-0.001, 0.076, 0.008]} raycast={() => {}}>
    <planeGeometry args={[0.122, 0.107]} />
    <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
      transparent blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
  </mesh>;
}
