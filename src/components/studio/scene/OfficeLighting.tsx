import { useSceneInspection } from './SceneInspection';
import { lampX, lampZ } from './officePlan';
import { CanvasTexture, Color, DoubleSide, Group, MathUtils, Mesh, SRGBColorSpace } from 'three';
import { Movable } from './Movable';
import type { RoomLightPalette, RoomZones, StandIndex } from '../lightingPresets';
import type { ShadePosition } from '../types';
import { shadeTransmission } from './verticalLayout';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStandLamp } from './useStandLamp';
import type { MeshBasicMaterial, MeshStandardMaterial, PointLight, RectAreaLight } from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { MantisFloor } from './MantisFloor';
import { SigneFloor } from './SigneFloor';
import { Block } from './Primitives';
import { LIGHTING, PALETTE, ROOM, WALL_TV } from './config';
import { ACADEMIC_OFFICE, TV_WALL_SHIFT } from './roomEdition';
import { useWallTvBacklight } from './hoverReactions';
import { useRenderTier } from './Device';
import { tvBacklightMix, TV_WARM_WHITE } from './tvBacklightColor';
import type { TvEdgeLight } from './tvBacklightColor';

RectAreaLightUniformsLib.init();

export function WindowDaylight({ daylight, shades }: { readonly daylight: number; readonly shades: ShadePosition }) {
  const { leftX, window: opening } = ROOM.architecture;
  if (useRenderTier() === 'low') return null;
  // The vertical weave filters the entire window at a constant height.
  const height = opening.top - opening.bottom;
  const y = opening.bottom + height / 2;
  return <group name="diffuse-window-daylight">
    {[0, 1].map(side => <rectAreaLight key={side} name={`Window daylight ${side}`}
      position={side ? [0, y, -3.17] : [-leftX - .2, y, 0]}
      rotation={[0, side ? Math.PI : Math.PI / 2, 0]} width={side ? 5.45 : 6.62} height={height}
      color="#FFF5E6" intensity={daylight * 1.8 * shadeTransmission[shades]} />)}
  </group>;
}

export function OfficeLighting({ power, palette, tvFocused, reducedMotion, stands, onStandChange }: {
  readonly stands: RoomZones['lamps'];
  readonly onStandChange: (index: StandIndex, on: boolean) => void;
  readonly power: number; readonly palette: RoomLightPalette; readonly tvFocused: boolean; readonly reducedMotion: boolean;
}) {
  return <group name="warm-office-lighting">
    {ACADEMIC_OFFICE ? ([0, 1] as const).map(i => <Lamp key={i} x={i ? lampX : -lampX}
      power={stands[i]} color={palette.color} onToggle={() => onStandChange(i, stands[i] === 0)} />) : <>
      <Movable id="mantis"><group position={[0, 0, TV_WALL_SHIFT]}><MantisFloor power={power} color={palette.color} /></group></Movable>
      <Movable id="signe"><SigneFloor power={power} palette={palette} /></Movable>
      <UnderStorageWash power={power} color={palette.gradient[0]} />
      <group position={[0, 0, TV_WALL_SHIFT]}><ShelfWash palette={palette} power={power} /></group>
    </>}
    <TvBacklight power={power} focused={tvFocused} reducedMotion={reducedMotion} />
  </group>;
}

function painted(w:number, h:number, draw:(c:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  draw(canvas.getContext('2d')!);
  const texture=new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  return texture;
}

const rimOff = new Color('#c6b299'), rimOn = new Color('#ffe2b2');

function Lamp({ x, power, color, onToggle }: { x: number; power: number; color: string; onToggle: () => void }) {
  const { listening } = useSceneInspection();
  const initial = useRef(power).current;
  const initialRim = useMemo(() => new Color().lerpColors(rimOff, rimOn, initial), [initial]);
  const bulb = useRef<PointLight>(null);
  const linen = useRef<MeshStandardMaterial>(null);
  const rims = useRef<(MeshBasicMaterial | null)[]>([]);
  const handlers = useStandLamp(power, level => {
    if (bulb.current) bulb.current.intensity = level * 3.8;
    if (linen.current) linen.current.emissiveIntensity = level * 2.28;
    for (const rim of rims.current) rim?.color.lerpColors(rimOff, rimOn, level);
  }, onToggle, listening ? .78 : 1);
  const shade=useMemo(()=>painted(256,128,c=>{
    const g=c.createLinearGradient(0,0,0,128);
    g.addColorStop(0,'#ad9374');g.addColorStop(.47,'#efe3cf');g.addColorStop(1,'#bea584');
    c.fillStyle=g;c.fillRect(0,0,256,128);
    for(let i=0;i<256;i+=2){c.fillStyle='#62391915';c.fillRect(i,0,1,128);c.fillRect(0,i,256,1)}
  }),[]);
  useEffect(()=>()=>shade.dispose(),[shade]);
  const body = useRef<Group>(null);
  const lastOpacity = useRef(-1);
  useFrame(({ camera }) => {
    if (!body.current) return;
    const p = camera.position;
    const distance = Math.hypot(p.x - x, Math.max(0, p.y - 1.86), p.z - lampZ);
    const opacity = MathUtils.smoothstep(distance, 1.32, 1.84);
    if (lastOpacity.current === opacity) return;
    lastOpacity.current = opacity;
    body.current.visible = opacity > 0;
    body.current.traverse(part => {
      if (!(part instanceof Mesh)) return;
      part.material.opacity = opacity;
      part.material.transparent = true;
      part.material.depthWrite = opacity === 1;
    });
  }, .5);
  return <group position={[x,.019,lampZ]} name="Linen floor lamp">
    <group ref={body} name={x < 0 ? 'Left linen stand' : 'Right linen stand'} userData={{ batchRoot: true }} {...handlers}
      raycast={() => lastOpacity.current < .2 ? false : undefined}>
    <mesh position={[0,.018,0]}><cylinderGeometry args={[.158,.175,.036,48]}/><meshStandardMaterial metalness={.76} color="#726961"/></mesh>
    {[-1,1].map(s=><Block color="#3b3835" key={s} position={[s*.073,.58,0]} size={[.014,1.11,.014]}/>)}
    <Block color="#3b3835" position={[0,1.14,0]} size={[.16,.018,.016]}/><Block color="#3b3835" position={[0,1.41,0]} size={[.014,.56,.014]}/>
    <mesh position={[0,1.68,0]}><cylinderGeometry args={[.235,.24,.315,56,1,true]}/><meshStandardMaterial ref={linen} side={DoubleSide} map={shade} emissive={color} emissiveMap={shade} emissiveIntensity={initial * 2.28}/></mesh>
    {[-1,1].map(s=><mesh key={s} position={[0,1.68+s*.157,0]}><cylinderGeometry args={[.237,.238,.005,48]}/><meshBasicMaterial ref={m => { rims.current[s > 0 ? 1 : 0] = m; }} color={initialRim} toneMapped={false}/></mesh>)}
    </group>
    <pointLight ref={bulb} position={[0,1.54,.04]} color={color} intensity={initial * 3.8} distance={3.6} decay={2}/>
  </group>;
}

function ShelfWash({ power, palette }: { readonly power: number; readonly palette: RoomLightPalette }) {
  return <group name="continuous-4.8m-shelf-lightstrip">
    {[{ x: -1.2, width: 2.4 }, { x: 1.2, width: 2.4 }].map(({ x, width }) => <group key={x}>
      <Block size={[width, 0.015, 0.018]} position={[x, 0.80, 3.283]}
        color={PALETTE.aluminium} radius={0.002} metalness={0.75} roughness={0.4} />
      <WallWash x={x} width={width} color={palette.color} power={power} />
    </group>)}
  </group>;
}

function WallWash({ x, width, color, power }: { readonly x: number; readonly width: number; readonly color: string; readonly power: number }) {
  const light = useRef<RectAreaLight>(null);
  useLayoutEffect(() => { light.current?.lookAt(x, 1.22, 3.32); }, [x]);
  return <>
    <mesh position={[x, 0.809, 3.288]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, 0.009]} />
      <meshStandardMaterial color={LIGHTING.reflector} emissive={color} emissiveIntensity={power * 2} />
    </mesh>
    <rectAreaLight ref={light} name={x < 0 ? 'Shelf left wash' : 'Shelf right wash'}
      position={[x, 0.83, 3.277]} color={color} intensity={power * 15} width={width} height={0.028} />
  </>;
}

function TvBacklight({ power, focused, reducedMotion }: { readonly power: number; readonly focused: boolean; readonly reducedMotion: boolean }) {
  const inset = 0.04;
  const { hovered, edges } = useWallTvBacklight();
  const brightness = Math.max(power, 0.18) * (hovered || focused ? 1.55 : 1);
  const strips = [
    { edge: 'left', position: [WALL_TV.width / 2 - inset, 0, 0.025], width: 0.012, height: WALL_TV.height - inset * 2 },
    { edge: 'top', position: [0, WALL_TV.height / 2 - inset, 0.025], width: WALL_TV.width - inset * 2, height: 0.012 },
    { edge: 'right', position: [-WALL_TV.width / 2 + inset, 0, 0.025], width: 0.012, height: WALL_TV.height - inset * 2 },
    { edge: 'bottom', position: [0, -WALL_TV.height / 2 + inset, 0.025], width: WALL_TV.width - inset * 2, height: 0.012 },
  ] as const;
  return <group name="TV rear four-edge gradient lightstrip" position={[...ROOM.gallery.position]}>
    {strips.map(strip => <RearStrip key={strip.edge} {...strip} sample={edges[strip.edge]} power={brightness} reducedMotion={reducedMotion} />)}
  </group>;
}

function RearStrip({ position, width, height, sample, power, edge, reducedMotion }: {
  readonly position: readonly [number, number, number]; readonly width: number; readonly height: number;
  readonly sample: TvEdgeLight; readonly power: number; readonly edge: string; readonly reducedMotion: boolean;
}) {
  const light = useRef<RectAreaLight>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const target = useMemo(() => new Color(sample.color), [sample.color]);
  useFrame((_, delta) => {
    if (!light.current || !material.current) return;
    const mix = tvBacklightMix(delta, reducedMotion);
    light.current.color.lerp(target, mix);
    light.current.intensity += (power * sample.intensity * 24 - light.current.intensity) * mix;
    material.current.emissive.copy(light.current.color);
    material.current.emissiveIntensity = light.current.intensity / 12;
  });
  return <group position={[...position]} rotation={[0, Math.PI, 0]}>
    <mesh><planeGeometry args={[width, height]} /><meshStandardMaterial ref={material} color={LIGHTING.reflector} emissive={TV_WARM_WHITE} emissiveIntensity={0} /></mesh>
    <rectAreaLight visible={useRenderTier() !== 'low'} ref={light} name={`TV rear ${edge} wall wash`} position={[0, 0, 0.001]} color={TV_WARM_WHITE} intensity={0} width={width} height={height} />
  </group>;
}

function UnderStorageWash({ power, color }: { readonly power: number; readonly color: string }) {
  const { width, height, depth } = ROOM.credenza;
  const length = width - 0.13;
  const sourceY = height - 0.35 - 0.0105;
  return <group name="USM concealed underside lightstrip" position={[...ROOM.credenza.position]}>
    <Block size={[0.022, 0.008, length]} position={[0, sourceY + 0.0045, 0]}
      color={PALETTE.aluminium} radius={0.002} metalness={0.7} roughness={0.5} />
    <mesh name="USM warm diffusing strip" position={[0, sourceY, 0]} rotation={[Math.PI / 2, 0, Math.PI / 2]}>
      <planeGeometry args={[length, 0.014]} />
      <meshStandardMaterial color={LIGHTING.reflector} emissive={color} emissiveIntensity={power * 2.8} roughness={0.7} />
    </mesh>
    <rectAreaLight name="USM downward floor wash" position={[0, sourceY - 0.001, 0]}
      rotation={[-Math.PI / 2, 0, Math.PI / 2]} width={length} height={0.014} intensity={power * 22} color={color} />
    <rectAreaLight name="USM floor reflected underside fill" position={[0, 0.015, 0]}
      rotation={[Math.PI / 2, 0, Math.PI / 2]} width={length} height={depth - 0.07} intensity={power * 0.34} color={color} />
  </group>;
}
