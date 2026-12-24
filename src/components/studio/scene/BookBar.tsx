import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { tumbler } from './loungeCabinet';
import { spiritLevels as levels, trayCenter, trayWidth } from './cellarLayout';
import { clearWidth } from './cellarWidth';

const chrome = { color: '#c8c5be', metalness: 1, roughness: 0.22, envMapIntensity: 0.95 };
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
  for (const x of [0, 0.3, 0.7, 1]) {
    edge.addColorStop(x, x === 0 || x === 1 ? '#221407aa' : '#22140700');
  }
  c.fillStyle = edge;
  c.fillRect(0, 0, 384, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function BookBar({ power }: { power: number }) {
  const shape = useMemo(tumbler, []);
  useEffect(() => () => shape.dispose(), [shape]);
  const wash = useMemo(walnutWash, []);
  useEffect(() => () => wash.dispose(), [wash]);
  return (
    <>
      {levels.slice(1).map((top, i) => {
        const y = top - 0.024,
          base = levels[i];
        return (
          <group key={top}>
            <mesh name="Shelf wash" position={[0, (base + y) / 2, -0.161]}>
              <planeGeometry args={[clearWidth - 0.002, y - base]} />
              <meshBasicMaterial map={wash} toneMapped={false} color={[power, power, power]} />
            </mesh>
            <mesh name="Shelf LED" position={[0, y - 0.003, 0.139]}>
              <boxGeometry args={[clearWidth - 0.028, 0.006, 0.014]} />
              <meshStandardMaterial color="#dbbb82" emissive="#ffbf74" emissiveIntensity={power * 2.1} />
            </mesh>
            <mesh position={[0, top - 0.013, 0.198]}>
              <boxGeometry args={[clearWidth - 0.024, 0.011, 0.006]} />
              <meshStandardMaterial {...chrome} />
            </mesh>
          </group>
        );
      })}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * (clearWidth / 2 - 0.006), 1.511, 0.2]}>
            <boxGeometry args={[0.012, 1.38, 0.01]} />
            <meshStandardMaterial {...chrome} />
          </mesh>
        </group>
      ))}
      <group name="Glencairn pair" position={trayCenter}>
        <mesh position-y={0.004}>
          <boxGeometry args={[trayWidth, 0.008, 0.202]} />
          <meshStandardMaterial {...chrome} />
        </mesh>
        <mesh position-y={0.009}>
          <boxGeometry args={[trayWidth - 0.009, 0.003, 0.193]} />
          <meshStandardMaterial color="#542e1f" roughness={0.44} />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.032, 0.0105, s * 0.031]}>
            <mesh geometry={shape}>
              <meshBasicMaterial color="#c2d2d5" transparent opacity={0.34} depthWrite={false} />
            </mesh>
            {[0.004, 0.114].map((y) => (
              <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
                <torusGeometry args={[y < 0.01 ? 0.024 : 0.021, 0.00145, 6, 24]} />
                <meshStandardMaterial {...chrome} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </>
  );
}
