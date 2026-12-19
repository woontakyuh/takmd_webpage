import { BookBar } from './BookBar';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { Html } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { clearWidth } from './cellarWidth';
import { cellarX } from './shelfLayout';
import { hingeX, leafWidth } from './vitrineMotion';
import { useCellar, useShelfMotion, type Cellar } from './useCellar';
import { useSceneAction } from './useSceneAction';
import { CellarBottles } from './CellarBottles';
import { CellarCatalog } from './CellarCatalog';

const steel = { color: '#c8c5be', metalness: 1, roughness: 0.22, envMapIntensity: 0.95 };
const sides = [-1, 1];
// A baked warm wash beneath each strip. The lamp changes only its colour multiplier.
function rackWash() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const light = c.createLinearGradient(0, 0, 0, 128);
  for (let tier = 0; tier < 3; tier++) {
    light.addColorStop(tier / 3, '#ffc278');
    light.addColorStop((tier + 0.21) / 3, '#a87341');
    light.addColorStop((tier + 0.96) / 3, '#241711');
  }
  c.fillStyle = light;
  c.fillRect(0, 0, 128, 128);
  const fade = c.createLinearGradient(0, 0, 128, 0);
  for (const x of [0, 0.14, 0.86, 1]) fade.addColorStop(x, x === 0 || x === 1 ? '#170e08b5' : '#170e0800');
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

type Props = { lamp: number; reducedMotion: boolean };
export function WineCellar({ lamp, reducedMotion }: Props) {
  const cellar = useCellar(reducedMotion);
  return (
    <>
      <CellarSection cellar={cellar} lamp={lamp} cold />
      <CellarSection cellar={cellar} lamp={lamp} cold={false} />
    </>
  );
}

function CellarSection({ lamp, cold, cellar }: { lamp: number; cold: boolean; cellar: Cellar }) {
  const key = cold ? 'wine' : 'spirits';
  const open = cellar.active === key && cellar.ready;
  const approach = () => cellar.show(cold);
  const door = useSceneAction({ disabled: cellar.disabled, onActivate: approach });
  const power = (cold ? 0.24 : 0.38) + lamp * 0.48;
  const group = useShelfMotion(cellar, cold, power);
  const wash = useMemo(() => (cold ? rackWash() : null), [cold]);
  useEffect(() => () => wash?.dispose(), [wash]);
  return (
    <group
      ref={group}
      name={cold ? 'Wine Cellar' : 'Book spirits'}
      position={[cellarX, 0, 3.08]}
      rotation-y={Math.PI}
    >
      {!cold && (
        <group name="Spirits cabinet" {...door.handlers}>
          <BookBar power={power} />
        </group>
      )}
      {cold && (
        <>
          <group name="Smoked glass doors" {...door.handlers}>
            {sides.map((s) => (
              <group key={s} name="Glass hinge" position={[s * hingeX, 0.526, 0.193]}>
                <group position-x={(-s * leafWidth) / 2}>
                  <mesh name="Smoked glass">
                    <boxGeometry args={[leafWidth - 0.018, 0.493, 0.005]} />
                    <meshStandardMaterial
                      color="#352e29"
                      roughness={0.18}
                      metalness={0.38}
                      transparent
                      opacity={0.41}
                      depthWrite={false}
                    />
                  </mesh>
                  {sides.map((sign) => (
                    <group key={sign}>
                      <mesh position-x={sign * (leafWidth / 2 - 0.007)}>
                        <boxGeometry args={[0.014, 0.517, 0.018]} />
                        <meshStandardMaterial {...steel} />
                      </mesh>
                      <mesh position-y={sign * 0.251}>
                        <boxGeometry args={[leafWidth - 0.026, 0.015, 0.018]} />
                        <meshStandardMaterial {...steel} />
                      </mesh>
                    </group>
                  ))}
                  <mesh position={[-s * (leafWidth / 2 - 0.039), 0, 0.012]}>
                    <boxGeometry args={[0.012, 0.193, 0.014]} />
                    <meshStandardMaterial {...steel} />
                  </mesh>
                </group>
              </group>
            ))}
          </group>
          <mesh name="Shelf wash" position={[0, 0.526, -0.162]}>
            <planeGeometry args={[clearWidth - 0.018, 0.53]} />
            <meshBasicMaterial map={wash!} toneMapped={false} color={[power, power, power]} />
          </mesh>
          {[0.462, 0.634, 0.789].map((y) => (
            <mesh name="Shelf LED" key={y} position={[0, y, 0.133]}>
              <boxGeometry args={[clearWidth - 0.056, 0.005, 0.017]} />
              <meshStandardMaterial color="#dcb888" emissive="#ffbf74" emissiveIntensity={power * 2.1} />
            </mesh>
          ))}
        </>
      )}
      <CellarBottles
        prints={cellar.prints[key]}
        turn={cellar.turn}
        reducedMotion={cellar.reducedMotion}
        cold={cold}
        selected={open ? cellar.selected : -1}
        open={open}
        disabled={cellar.disabled && !open}
        approach={approach}
        choose={cellar.choose}
      />
      {!cellar.disabled && (
        <Html center position-y={cold ? 0.526 : 1.5} style={{ pointerEvents: 'none' }}>
          <button
            className="whisky-lecture-trigger"
            aria-label={cold ? 'Open wine cellar' : 'Open drinks cabinet'}
            onClick={approach}
          />
        </Html>
      )}
      {open && (
        <CellarCatalog
          cold={cold}
          switchSection={cellar.switchSection}
          turn={cellar.turn}
          selected={open ? cellar.selected : -1}
          choose={cellar.choose}
          close={cellar.close}
        />
      )}
    </group>
  );
}
