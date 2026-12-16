import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, PlaneGeometry, SRGBColorSpace, type Group } from 'three';
import { useRenderTier } from './Device';
import { whenMotionIdle } from './motionIdle';
import { Block } from './Primitives';
import { CLOCK, type Point } from './config';

const FLIP_SECONDS = 0.48;
type Props = {
  readonly value: string;
  readonly size: readonly [number, number];
  readonly position: Point;
  readonly reducedMotion: boolean;
};

function useCardTexture(value: string) {
  const textures = useMemo(() => {
    const makeTexture = (numeralsOnly: boolean) => {
      const canvas = document.createElement('canvas');
      canvas.width = 512; canvas.height = 400;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const shade = ctx.createLinearGradient(0, 0, 0, 400);
        shade.addColorStop(0, '#29302B'); shade.addColorStop(0.49, CLOCK.card);
        shade.addColorStop(0.5, '#1C211E'); shade.addColorStop(1, CLOCK.card);
        ctx.fillStyle = numeralsOnly ? '#000000' : shade;
        ctx.fillRect(0, 0, 512, 400);
        ctx.fillStyle = CLOCK.numeral;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `${value.length > 2 ? 600 : 700} ${value.length > 2 ? 190 : 316}px Arial, sans-serif`;
        ctx.fillText(value, 256, 216, 458);
      }
      const result = new CanvasTexture(canvas);
      result.colorSpace = SRGBColorSpace; result.anisotropy = 4;
      return result;
    };
    return { color: makeTexture(false), numerals: makeTexture(true) };
  }, [value]);
  useEffect(() => () => { textures.color.dispose(); textures.numerals.dispose(); }, [textures]);
  return textures;
}

export function FlipCard({ value, size, position, reducedMotion }: Props) {
  const [face, setFace] = useState({ value, previous: value, flipping: false });
  const leaf = useRef<Group>(null);
  const elapsed = useRef(0);
  const [width, height] = size;
  const current = useCardTexture(face.value);
  const previous = useCardTexture(face.previous);
  const renderer = useThree(state => state.gl);
  const low = useRenderTier() === 'low';
  // An off-screen tick otherwise leaves two fresh canvases to upload
  // when the user first turns towards the TV wall.
  useLayoutEffect(() => {
    if (!low) return;
    renderer.initTexture(current.color);
    renderer.initTexture(current.numerals);
  }, [low, renderer, current]);
  const halves = useMemo(() => [0.5, 0].map(offset => {
    const geometry = new PlaneGeometry(width, height / 2);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) * 0.5 + offset);
    return geometry;
  }), [width, height]);
  useEffect(() => () => halves.forEach(geometry => geometry.dispose()), [halves]);

  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    if (value === face.value && (!reducedMotion || !face.flipping)) return;
    return whenMotionIdle(() => {
      setFace(state => ({ value, previous: state.value, flipping: !reducedMotion && value !== state.value && !state.flipping }));
      invalidate();
    });
  }, [value, reducedMotion, face.value, face.flipping, invalidate]);
  useLayoutEffect(() => { elapsed.current = 0; if (leaf.current) leaf.current.rotation.x = 0; }, [face.value]);
  useFrame(({ invalidate }, delta) => {
    if (!face.flipping || !leaf.current) return;
    elapsed.current += delta;
    const t = Math.min(elapsed.current / FLIP_SECONDS, 1);
    leaf.current.rotation.x = Math.PI * t * t * (3 - 2 * t);
    if (t === 1) setFace(state => ({ ...state, flipping: false }));
    else invalidate();
  });

  return <group name="Clock flip card" position={[...position]}>
    <Block size={[width + 0.008, height + 0.008, 0.008]} position={[0, 0, -0.006]}
      color={CLOCK.face} radius={0.006} roughness={0.9} />
    <mesh geometry={halves[0]} position={[0, height / 4, 0]}>
      <meshStandardMaterial map={current.color} emissiveMap={current.numerals} emissive={CLOCK.numeral} emissiveIntensity={0.42} roughness={0.9} />
    </mesh>
    <mesh geometry={halves[1]} position={[0, -height / 4, 0]}>
      <meshStandardMaterial map={face.flipping ? previous.color : current.color} emissiveMap={face.flipping ? previous.numerals : current.numerals} emissive={CLOCK.numeral} emissiveIntensity={0.42} roughness={0.9} />
    </mesh>
    {face.flipping && <group ref={leaf} position={[0, 0, 0.002]}>
      <mesh geometry={halves[0]} position={[0, height / 4, 0.0005]}>
        <meshStandardMaterial map={previous.color} emissiveMap={previous.numerals} emissive={CLOCK.numeral} emissiveIntensity={0.42} roughness={0.9} />
      </mesh>
      <mesh geometry={halves[1]} position={[0, height / 4, -0.0005]} rotation={[Math.PI, 0, 0]}>
        <meshStandardMaterial map={current.color} emissiveMap={current.numerals} emissive={CLOCK.numeral} emissiveIntensity={0.42} roughness={0.9} />
      </mesh>
    </group>}
    <Block size={[width + 0.002, 0.0017, 0.003]} position={[0, 0, 0.003]}
      color={CLOCK.back} radius={0.0004} roughness={0.8} />
  </group>;
}
