import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { CrystalPair } from './LoungeFixtures';
import { barGlass } from './officeFinishes';
import { CellarDoor } from './CellarDoor';

const chrome = { color: '#c8c5be', metalness: 1, roughness: 0.22, envMapIntensity: 0.95 };
const levels = [0.82, 1.267, 1.712, 2.2185];

function walnutWash() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const light = c.createLinearGradient(0, 0, 0, 128);
  light.addColorStop(0, '#f8be7d');
  light.addColorStop(0.17, '#a9703d');
  light.addColorStop(0.55, '#58351f');
  light.addColorStop(1, '#261711');
  c.fillStyle = light;
  c.fillRect(0, 0, 384, 128);
  for (let x = 0; x < 384; x++) {
    c.fillStyle = 'rgba(45,23,12,' + (0.06 + 0.045 * Math.sin(x * 1.74) + 0.015 * Math.cos(x * 0.35)) + ')';
    c.fillRect(x, 0, 1, 128);
  }
  const edge = c.createLinearGradient(0, 0, 384, 0);
  for (const x of [0, 0.13, 0.87, 1]) edge.addColorStop(x, x === 0 || x === 1 ? '#221407a6' : '#22140700');
  c.fillStyle = edge;
  c.fillRect(0, 0, 384, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function BookBar({ power, open, reducedMotion }: { power: number; open: boolean; reducedMotion: boolean }) {
  const wash = useMemo(walnutWash, []);
  useEffect(() => () => wash.dispose(), [wash]);
  return (
    <>
      {levels.slice(1).map((top, i) => {
        const y = top - 0.024,
          base = levels[i];
        return (
          <group key={top}>
            <mesh position={[0, (base + y) / 2, -0.161]}>
              <planeGeometry args={[1.165, y - base]} />
              <meshBasicMaterial map={wash} toneMapped={false} color={[power, power, power]} />
            </mesh>
            <mesh position={[0, y - 0.003, 0.139]}>
              <boxGeometry args={[1.139, 0.006, 0.014]} />
              <meshStandardMaterial color="#dbbb82" emissive="#ffbf74" emissiveIntensity={power * 2.1} />
            </mesh>
            <mesh position={[0, top - 0.013, 0.197]}>
              <boxGeometry args={[1.17, 0.011, 0.006]} />
              <meshStandardMaterial {...chrome} />
            </mesh>
          </group>
        );
      })}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.582, 1.511, 0.194]}>
            <boxGeometry args={[0.012, 1.38, 0.012]} />
            <meshStandardMaterial {...chrome} />
          </mesh>
          {barGlass && (
            <CellarDoor
              position={[s * 0.575, 1.509, 0.208]}
              angle={s * 1.73}
              open={open}
              reducedMotion={reducedMotion}
            >
              <mesh position-x={-s * 0.286}>
                <boxGeometry args={[0.57, 1.36, 0.005]} />
                <meshStandardMaterial
                  color="#453225"
                  metalness={0.34}
                  roughness={0.16}
                  transparent
                  opacity={0.24}
                  depthWrite={false}
                />
              </mesh>
              <mesh position-x={-s * 0.569}>
                <boxGeometry args={[0.009, 1.36, 0.012]} />
                <meshStandardMaterial {...chrome} />
              </mesh>
              <mesh position={[-s * 0.528, -0.09, 0.012]}>
                <boxGeometry args={[0.012, 0.193, 0.014]} />
                <meshStandardMaterial {...chrome} />
              </mesh>
            </CellarDoor>
          )}
        </group>
      ))}
      <group position={[0.372, -0.472, 0.035]}>
        <CrystalPair />
      </group>
    </>
  );
}
