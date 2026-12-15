import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, CanvasTexture, MathUtils, Matrix4, SRGBColorSpace } from 'three';
import type { InstancedMesh, WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import type { AlbumId } from './MusicAlbums';
import { whenMotionIdle } from './motionIdle';

export const RACK_CENTER = [.735, .363, 0] as const;
const sleeve = .314;
const inks = ['#d4bd98', '#9e4738', '#dedbcc', '#26292b', '#53787c', '#b68e65', '#454f5c', '#a33829', '#dbd9d0', '#81917a'];

function print(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 2;
  return texture;
}

const rise = .043;
const pitch = .036;
export const sleeveHeight = (i: number) => .019 + i * rise + sleeve / 2;
export const sleeveDepth = (i: number) => (4.5 - i) * pitch;
export const pullHeight = .09;

function rackParts() {
  const boards = [new BoxGeometry(.354, .014, .358).translate(0, .007, 0)];
  for (const i of ALBUM_IDS.keys()) {
    const height = .019 + i * rise;
    const z = sleeveDepth(i);
    boards.push(new BoxGeometry(.33, height, pitch).translate(0, height / 2, z));
    for (const side of [-1, 1]) {
      boards.push(new BoxGeometry(.012, height + .065, pitch).translate(side * .171, (height + .065) / 2, z));
    }
    boards.push(new BoxGeometry(.33, .052, .008).translate(0, height + .026, z - .011));
  }
  const crate = mergeGeometries(boards);
  boards.forEach(board => board.dispose());
  const wood = print(256, 64, c => {
    c.fillStyle = '#80492d'; c.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 90; i++) {
      c.beginPath(); c.moveTo(0, i * .72);
      c.bezierCurveTo(90, i * .81, 155, i * .6 + Math.sin(i), 256, i * .74);
      c.strokeStyle = i % 3 ? '#36160333' : '#eaba8155'; c.lineWidth = .55; c.stroke();
    }
  });
  const paper = new BoxGeometry(sleeve, sleeve, .005);
  const covers = print(1600, 160, c => {
    ALBUM_IDS.forEach((id, i) => {
      const x = i * 160;
      c.fillStyle = inks[i]; c.fillRect(x, 0, 160, 160);
      c.fillStyle = '#262422'; c.fillRect(x, 0, 160, 18);
      c.fillStyle = '#fff5dc'; c.font = 'bold 12px Arial'; c.fillText(MUSIC_ALBUMS[id].artist, x + 6, 13, 148);
      c.fillStyle = '#222123'; c.beginPath(); c.arc(x + 80, 98, 56, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#c34626'; c.beginPath(); c.arc(x + 80, 98, 18, 0, Math.PI * 2); c.fill();
    });
  });
  return { crate, wood, paper, covers };
}

function atlasUV(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    vMapUv.x = (float(gl_InstanceID) + clamp(vMapUv.x, .006, .994)) / 10.;
  `);
}

type RackProps = { readonly album: AlbumId; readonly focused: boolean; readonly selected: boolean; readonly reducedMotion: boolean };

export function LpRack({ album, focused, selected, reducedMotion }: RackProps) {
  const parts = useMemo(rackParts, []);
  useEffect(() => () => Object.values(parts).forEach(part => part.dispose()), [parts]);
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    if (!focused || parts.covers.name) return;
    const image = new Image();
    let cancel: (() => void) | undefined;
    image.onload = () => {
      cancel = whenMotionIdle(() => {
        const canvas = parts.covers.image as HTMLCanvasElement;
        canvas.getContext('2d')?.drawImage(image, 0, 0);
        parts.covers.name = 'LP covers';
        parts.covers.needsUpdate = true;
        invalidate();
      });
    };
    image.src = '/studio/lp-atlas.webp';
    return () => { image.onload = null; cancel?.(); };
  }, [focused, invalidate, parts]);
  const jackets = useRef<InstancedMesh>(null);
  const matrix = useMemo(() => new Matrix4(), []);
  const heights = useMemo(() => ALBUM_IDS.map(() => 0), []);
  const dirty = useRef(true);
  useLayoutEffect(() => {
    dirty.current = true;
    invalidate();
  }, [album, focused, selected, reducedMotion, invalidate]);
  useFrame((_, delta) => {
    const mesh = jackets.current;
    if (!mesh || !dirty.current) return;
    let moving = false;
    for (const [i, id] of ALBUM_IDS.entries()) {
      const lift = focused && id === album ? selected ? pullHeight : .012 : 0;
      const next = reducedMotion ? lift : MathUtils.damp(heights[i], lift, 19, delta);
      heights[i] = Math.abs(next - lift) < .0002 ? lift : next;
      moving ||= heights[i] !== lift;
      matrix.makeTranslation(0, sleeveHeight(i) + heights[i], sleeveDepth(i));
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
    dirty.current = moving;
    if (moving) invalidate();
  });
  return <group name="LP rack" position={[...RACK_CENTER]}>
    <group position={[0, -RACK_CENTER[1], 0]}>
      <mesh name="Stepped walnut LP rack" geometry={parts.crate} castShadow receiveShadow>
        <meshStandardMaterial map={parts.wood} roughness={.52} />
      </mesh>
      <instancedMesh name="LP sleeves" ref={jackets} args={[parts.paper, undefined, ALBUM_IDS.length]} frustumCulled={false}>
        <meshBasicMaterial map={parts.covers} toneMapped={false} onBeforeCompile={atlasUV} />
      </instancedMesh>
    </group>
  </group>;
}
