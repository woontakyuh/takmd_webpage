import type { ThreeEvent } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { BoxGeometry, CanvasTexture, Color, Float32BufferAttribute, InstancedMesh, MeshBasicMaterial, Object3D, SRGBColorSpace } from 'three';
import { INTERIOR, MONITOR, PALETTE, ROOM, WALL_TV, type Point } from './config';
import { MONITOR_SCREEN } from './monitorReading';
import type { ExhibitId, StudioSceneProps } from '../types';

const { architecture, platform, desk, monitor, gallery, chair, folio } = ROOM;
const { leftX, farZ, height, window: opening } = architecture;
const { top, bottom, centerZ, width } = opening;
const { ivory, oak, lightWood, bronze } = INTERIOR;
const { graphite, steel, paperLight, ink, teal, bone } = PALETTE;
type Part = 'architecture' | 'desk' | 'furniture' | 'books';
type Block = readonly [size: Point, center: Point, color: string, action?: ExhibitId];

function shell(): Block[] {
  const [w, , d] = platform.size;
  const start = centerZ - width / 2, end = centerZ + width / 2;
  const walls: Block[] = [
    [platform.size, platform.position, INTERIOR.microcement],
    [[w, height, .08], [0, height / 2, farZ], ivory],
    [[.08, height, start + d / 2], [leftX, height / 2, (start - d / 2) / 2], ivory],
    [[.08, height, d / 2 - end], [leftX, height / 2, (end + d / 2) / 2], ivory],
    [[.08, bottom, width], [leftX, bottom / 2, centerZ], ivory],
    [[.08, height - top, width], [leftX, (height + top) / 2, centerZ], ivory],
    [[w, .08, .22], [0, height - .04, farZ - .06], paperLight],
    [[.22, .08, d], [leftX + .05, height - .04, 0], paperLight],
    [[.14, .09, width], [leftX + .08, top + .15, centerZ], PALETTE.aluminiumEdge],
  ];
  for (const z of [start, centerZ, end]) walls.push([[.09, top - bottom, .045], [leftX + .015, (top + bottom) / 2, z], bronze]);
  for (const y of [bottom, top]) walls.push([[.09, .055, width + .06], [leftX + .015, y, centerZ], bronze]);
  return walls;
}

function workstation(): Block[] {
  const [x, , z] = desk.position, [mx, my, mz] = monitor.position;
  const [fx, fy, fz] = folio.stowed.position;
  const blocks: Block[] = [
    [[desk.width, .12, desk.depth], [x, .713, z], lightWood],
    [[.045, .36, .05], [mx, my + .18, mz + .04], steel],
    [[MONITOR.width, MONITOR.height, .03], [mx, my + MONITOR_SCREEN.mount[1], mz], graphite, 'ai'],
    [[.51, .025, .032], [mx, my + .595, mz - .02], ink],
    [[.365, .018, .14], [x, .784, z - .21], PALETTE.keyIvory],
    [[.063, .032, .108], [x - .29, .79, z - .21], paperLight],
    [[.26, .017, .36], [fx, fy + .004, fz], bone, 'research'],
    [[.265, .007, .365], [fx, fy + .016, fz], PALETTE.linen, 'research'],
    [[.108, .001, .01], [fx, fy + .021, fz + .05], bone, 'research'],
    [[.065, .001, .004], [fx, fy + .021, fz + .035], bone, 'research'],
  ];
  for (const side of [-.72, .72]) {
    for (const end of [-.33, .33]) blocks.push([[.036, .65, .036], [x + side, .33, z + end], steel]);
    blocks.push([[.036, .028, .7], [x + side, .018, z], steel]);
  }
  for (const offset of [-.45, 0, .45]) blocks.push([[.003, .09, .004], [x + offset, .71, z - desk.depth / 2], bronze]);
  for (let row = 0; row < 5; row++) blocks.push([[.34, .004, .018], [x, .794, z - .16 - row * .025], PALETTE.line]);
  return blocks;
}

function furnishings(): Block[] {
  const [x, , z] = chair.position;
  const blocks: Block[] = [
    [[WALL_TV.width, WALL_TV.height, WALL_TV.depth], gallery.position, graphite, 'education'],
    [[2.7, .02, .3], [0, .81, 3.13], oak],
    [[.5, .077, .47], [x, .47, z], graphite],
    [[.06, .42, .06], [x, .22, z], steel],
    [[.59, .038, .045], [x, .06, z], steel],
    [[.045, .038, .59], [x, .06, z], steel],
  ];
  for (let i = 0; i < 4; i++) blocks.push([[.48, .137, .078], [x, .58 + i * .145, z - .22 - i * .013], graphite]);
  for (const side of [-1, 1]) {
    const bay = side * 1.875;
    blocks.push([[.023, .026, .42], [x + side * .265, .68, z], steel],
      [[.023, .22, .023], [x + side * .265, .57, z + .19], steel],
      [[1.05, .424, .38], [bay, .608, 3.09], lightWood]);
    for (const rail of [1.35, 2.4]) blocks.push([[.034, 2, .02], [rail * side, 1.56, 3.27], oak]);
    for (const y of [1.3, 1.7, 2, 2.4]) blocks.push([[1.05, .019, .3], [bay, y - .0095, 3.13], lightWood]);
    for (const y of [1.7, 2]) for (const offset of [-.36, -.12, .12, .36]) {
      blocks.push([[.185, .242, .022], [bay + offset, y + .121, 3.1], bronze],
        [[.161, .217, .006], [bay + offset, y + .121, 3.086], side < 0 ? paperLight : bone],
        [[.082, .016, .006], [bay + offset, y + .166, 3.082], oak]);
    }
  }
  return blocks;
}

function volumes(): Block[] {
  const blocks: Block[] = [[[.42, .14, .06], ROOM.clock.position, graphite]];
  const bindings = [PALETTE.clay, bone, teal, steel, PALETTE.walnut, ink, PALETTE.tealLight, bronze];
  bindings.forEach((color, i) => {
    const h = .245 + (i * 5 % 7) * .012, x = -1.39 - i * .045;
    blocks.push([[.043, h, .225], [x, .82 + h / 2, 3.118], color, 'bookshelf'],
      [[.037, .01, .004], [x, .88, 3.004], bone, 'bookshelf']);
  });
  return blocks;
}

const parts = { architecture: shell, desk: workstation, furniture: furnishings, books: volumes };

export function createFirstPart(part: Part, night: boolean) {
  const blocks = parts[part]();
  const geometry = new BoxGeometry();
  const normals = geometry.getAttribute('normal'), position = geometry.getAttribute('position');
  const colors = [];
  // Bake the window key, up-light and a soft falloff toward the base into a single shared cube.
  for (let i = 0; i < normals.count; i++) {
    const key = .73 + .19 * normals.getY(i) - .11 * normals.getX(i) + .13 * position.getY(i);
    colors.push(key, key * .975, key * .935);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const mesh = new InstancedMesh(geometry, new MeshBasicMaterial({ vertexColors: true, toneMapped: false }), blocks.length);
  const transform = new Object3D(), tint = new Color(night ? '#b9a086' : '#ffffff');
  blocks.forEach(([size, center, color], i) => {
    transform.position.set(...center);
    transform.scale.set(...size);
    transform.updateMatrix();
    mesh.setMatrixAt(i, transform.matrix);
    mesh.setColorAt(i, new Color(color).multiply(tint));
  });
  return { mesh, blocks };
}

function Screen({ tv }: { readonly tv: boolean }) {
  const screen = tv ? WALL_TV : MONITOR;
  const [x, y, z] = tv ? gallery.position : monitor.position;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 288;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = tv ? PALETTE.nightBg : paperLight;
      ctx.fillRect(0, 0, 512, 288);
      ctx.fillStyle = tv ? PALETTE.sun : teal;
      ctx.fillRect(38, 50, 50, 4);
      ctx.font = '16px sans-serif';
      ctx.fillText(tv ? 'ACADEMIC OFFICE' : 'CURRICULUM VITAE', 38, 88);
      ctx.fillStyle = tv ? paperLight : ink;
      ctx.font = '40px Georgia, serif';
      ctx.fillText(tv ? 'Talks & Teaching' : 'Woon Tak Yuh, MD', 38, 154);
      ctx.font = '20px sans-serif';
      ctx.fillText(tv ? 'Woon Tak Yuh, MD' : 'Spine Surgery', 40, 202);
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [tv]);
  useEffect(() => () => texture.dispose(), [texture]);
  return <mesh position={[x, tv ? y : y + MONITOR_SCREEN.mount[1], z - .018]} rotation={[0, Math.PI, 0]}>
    <planeGeometry args={[screen.screenWidth, screen.screenHeight]} />
    <meshBasicMaterial map={texture} toneMapped={false} />
  </mesh>;
}

type PreviewProps = Pick<StudioSceneProps, 'night' | 'onSelect'>;
export function FirstPart({ part, night, onSelect }: PreviewProps & { readonly part: Part }) {
  const { mesh, blocks } = useMemo(() => createFirstPart(part, night), [part, night]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); }, [mesh]);
  return <>
    <primitive object={mesh} onClick={(event: ThreeEvent<MouseEvent>) => {
      const action = event.instanceId === undefined ? undefined : blocks[event.instanceId]?.[3];
      event.stopPropagation();
      if (action && event.delta < 5) onSelect(action);
    }} />
    {part === 'furniture' && <Screen tv />}
    {part === 'desk' && <Screen tv={false} />}
  </>;
}

function ContactShadows() {
  const shadow = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(42,28,14,.42)');
      gradient.addColorStop(1, 'rgba(42,28,14,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => shadow.dispose(), [shadow]);
  return <>{[desk, chair].map(({ position: [x, , z] }, i) =>
    <mesh key={z} position={[x, platform.position[1] + platform.size[1] / 2 + .003, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={i ? [1.05, 1.05] : [2.9, 1.7]} />
      <meshBasicMaterial map={shadow} transparent depthWrite={false} />
    </mesh>)}</>;
}

export function FirstRoom(props: PreviewProps) {
  return <group name="First furnished office">
    <FirstPart part="architecture" {...props} />
    <FirstPart part="furniture" {...props} />
    <FirstPart part="books" {...props} />
    <FirstPart part="desk" {...props} />
    <ContactShadows />
  </group>;
}

export function RoomStage({ active, fallback, children }: { readonly active: boolean; readonly fallback: ReactNode; readonly children: ReactNode }) {
  return active ? <Suspense fallback={fallback}>{children}</Suspense> : fallback;
}

export function invalidateOffice() {
  window.dispatchEvent(new Event('office:invalidate'));
}
