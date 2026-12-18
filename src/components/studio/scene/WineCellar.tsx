import { bookBar } from './officeFinishes';
import { BookBar } from './BookBar';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { certificateBay } from './shelfLayout';
import { onLibrary } from './officePlan';
import { useSceneAction } from './useSceneAction';
import { useSceneInspection } from './SceneInspection';
import { CellarDoor } from './CellarDoor';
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
  for (const [offset, colour] of [
    [0, '#ffc278'],
    [0.1, '#a87341'],
    [0.37, '#2b1a10'],
    [0.46, '#241711'],
    [0.48, '#e6a258'],
    [0.6, '#946035'],
    [0.85, '#382416'],
    [1, '#221914'],
  ] as const)
    light.addColorStop(offset, colour);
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
export function WineCellar(props: Props) {
  return (
    <>
      <CellarSection {...props} cold />
      {bookBar && <CellarSection {...props} cold={false} />}
    </>
  );
}

function CellarSection({ lamp, reducedMotion, cold }: Props & { cold: boolean }) {
  const { inspection, setInspection } = useSceneInspection();
  const open = inspection?.id === (cold ? 'wine-cellar' : 'book-spirits');
  const [selected, select] = useState(-1);
  const aspect = useThree((s) => s.size.width / s.size.height);
  const show = (wine: boolean) => {
    const distance = Math.max(0.99, 0.71 / (aspect * Math.tan(((aspect < 1 ? 30 : 21) * Math.PI) / 180)));
    const spiritsDistance = Math.max(aspect < 1 ? 1.89 : 2.13, distance);
    setInspection(
      wine
        ? {
            id: 'wine-cellar',
            collection: true,
            position: onLibrary([certificateBay, 1.085, 2.88 - distance]),
            target: onLibrary([certificateBay, 0.522, 3.001]),
          }
        : {
            id: 'book-spirits',
            collection: true,
            position: onLibrary([certificateBay, 1.57, 2.94 - spiritsDistance]),
            target: onLibrary([certificateBay, 1.5, 3.04]),
          },
    );
  };
  const approach = () => show(cold);
  const close = useCallback(() => setInspection(null), [setInspection]);
  const choose = (i: number) => select((prev) => (prev === i ? -1 : i));
  const door = useSceneAction({ disabled: !!inspection && !open, onActivate: open ? close : approach });
  useEffect(() => {
    if (!open) {
      select(-1);
      return;
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (selected >= 0) select(-1);
      else close();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  }, [open, selected, close]);
  const wash = useMemo(() => (cold ? rackWash() : null), [cold]);
  useEffect(() => () => wash?.dispose(), [wash]);
  const power = (cold ? 0.24 : 0.38) + lamp * 0.48 + (open ? 0.48 : 0);
  return (
    <group name={cold ? 'Wine Cellar' : 'Book spirits'} position={[certificateBay, 0, 3.08]} rotation-y={Math.PI}>
      {!cold && (
        <group name="Spirits cabinet" {...door.handlers}>
          <BookBar power={power} open={open} reducedMotion={reducedMotion} />
        </group>
      )}
      {cold && (
        <>
          <group name="Smoked glass doors" {...door.handlers}>
            {sides.map((s) => (
              <CellarDoor
                key={s}
                position={[s * 0.576, 0.526, 0.193]}
                angle={s * 1.86}
                open={open}
                reducedMotion={reducedMotion}
              >
                <group position-x={-s * 0.287}>
                  <mesh name="Smoked glass">
                    <boxGeometry args={[0.556, 0.493, 0.005]} />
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
                      <mesh position-x={sign * 0.28}>
                        <boxGeometry args={[0.014, 0.517, 0.018]} />
                        <meshStandardMaterial {...steel} />
                      </mesh>
                      <mesh position-y={sign * 0.251}>
                        <boxGeometry args={[0.548, 0.015, 0.018]} />
                        <meshStandardMaterial {...steel} />
                      </mesh>
                    </group>
                  ))}
                  <mesh position={[-s * 0.248, 0, 0.012]}>
                    <boxGeometry args={[0.012, 0.193, 0.014]} />
                    <meshStandardMaterial {...steel} />
                  </mesh>
                </group>
              </CellarDoor>
            ))}
          </group>
          <mesh position={[0, 0.526, -0.162]}>
            <planeGeometry args={[1.164, 0.53]} />
            <meshBasicMaterial map={wash!} toneMapped={false} color={[power, power, power]} />
          </mesh>
          {[0.538, 0.789].map((y) => (
            <mesh key={y} position={[0, y, 0.133]}>
              <boxGeometry args={[1.11, 0.005, 0.017]} />
              <meshStandardMaterial color="#dcb888" emissive="#ffbf74" emissiveIntensity={power * 2.1} />
            </mesh>
          ))}
        </>
      )}
      <CellarBottles
        loadPrints={open || (bookBar && (inspection?.id === 'wine-cellar' || inspection?.id === 'book-spirits'))}
        cold={cold}
        power={power}
        selected={selected}
        open={open}
        disabled={!!inspection && !open}
        approach={approach}
        choose={choose}
      />
      {!inspection && (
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
          switchSection={bookBar ? () => show(!cold) : undefined}
          selected={selected}
          choose={choose}
          close={close}
        />
      )}
    </group>
  );
}
