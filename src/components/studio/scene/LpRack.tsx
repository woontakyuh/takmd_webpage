import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, LinearFilter, MathUtils, Matrix4, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import type { InstancedMesh, MeshBasicMaterial, WebGLProgramParametersWithUniforms } from 'three';
import { ALBUM_IDS, MUSIC_ALBUMS, type AlbumId } from './MusicAlbums';
import { slotX, slotY, type RecordCue } from './recordCue';
import { useRoomReady } from './DeferredAssets';
import { whenMotionIdle } from './motionIdle';

export const RACK_CENTER = [0, slotY / 1000, 0] as const;
export const FLOATING_LP_CENTER = [0, .06, .52] as const;
const sleeve = .314;
const inks = ['#d4bd98', '#9e4738', '#dedbcc', '#26292b', '#53787c', '#b68e65', '#454f5c', '#a33829', '#dbd9d0', '#81917a'];

export function coverFlow(width: number, height: number) {
  const portrait = width < height;
  const rows = portrait ? 3 : 2;
  const columns = portrait ? 4 : 5;
  const pitch = Math.min(224, (width - 24) / columns);
  const row = Math.min((height - 158) / rows, pitch + 55);
  const size = Math.max(44, Math.min(pitch * .88, row - 46));
  return ALBUM_IDS.map((_, i) => {
    const line = portrait ? (i < 3 ? 0 : i < 7 ? 1 : 2) : Math.floor(i / 5);
    const slot = portrait ? i - [1, 4.5, 8][line] : (i % 5) - 2;
    return {
      x: width / 2 + slot * pitch,
      y: height / 2 - 34 + (line - (rows - 1) / 2) * row + (slot * slot - 2) * size * .014,
      angle: slot * .038, size, pitch,
    };
  });
}

function coverTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 448;
  canvas.height = 336;
  const ctx = canvas.getContext('2d');
  if (ctx) ALBUM_IDS.forEach((id, i) => {
    const x = i % 4 * 112, y = Math.floor(i / 4) * 112;
    ctx.fillStyle = inks[i]; ctx.fillRect(x, y, 112, 112);
    ctx.fillStyle = '#222123'; ctx.beginPath(); ctx.arc(x + 56, y + 64, 41, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c34626'; ctx.beginPath(); ctx.arc(x + 56, y + 64, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#262422'; ctx.fillRect(x, y, 112, 17);
    ctx.fillStyle = '#fff5dc'; ctx.font = 'bold 11px Arial'; ctx.fillText(MUSIC_ALBUMS[id].artist, x + 4, y + 13, 104);
    ctx.save();
    ctx.translate(224 + i * 22, 336);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = inks[i]; ctx.fillRect(0, 0, 112, 22);
    ctx.fillStyle = i % 2 === 0 && i !== 4 && i !== 6 ? '#161a16' : '#fff5dc';
    ctx.fillText(MUSIC_ALBUMS[id].artist, 10, 15, 88);
    ctx.fillRect(100, 3, 3, 16);
    ctx.restore();
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = LinearFilter;
  return map;
}

function atlasUV(shader: WebGLProgramParametersWithUniforms) {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    float id = float(gl_InstanceID);
    vec2 cell = vec2(mod(id, 4.), 2. - floor(id / 4.));
    vec2 face = clamp(vMapUv, .012, .988);
    vMapUv = abs(normal.x) > .5
      ? vec2((225. + id * 22. + face.x * 20.) / 448., face.y / 3.)
      : (cell + face) / vec2(4., 3.);
  `);
}

export type CoverAtlas = { readonly image: HTMLImageElement; uploaded: boolean };
type RackProps = { readonly cue: RecordCue; readonly album: AlbumId; readonly focused: boolean; readonly selected: boolean; readonly reducedMotion: boolean; readonly atlas: CoverAtlas };

const up = new Vector3(0, 1, 0);
const front = new Vector3(0, 0, 1);
const floating = new Vector3(...FLOATING_LP_CENTER).sub(new Vector3(...RACK_CENTER));

export function LpRack({ cue, album, focused, selected, reducedMotion, atlas }: RackProps) {
  const ready = useRoomReady();
  const staged = useRef(false);
  const { width, height } = useThree(state => state.size);
  const layout = useMemo(() => coverFlow(width, height), [width, height]);
  const gl = useThree(state => state.gl);
  const invalidate = useThree(state => state.invalidate);
  const map = useMemo(coverTexture, []);
  const animationEnd = useRef(0);
  useEffect(() => () => map.dispose(), [map]);
  useLayoutEffect(() => {
    if (!ready || atlas.uploaded) return;
    const image = atlas.image;
    let cancel: (() => void) | undefined;
    const upload = () => {
      if (performance.now() < animationEnd.current) {
        cancel = whenMotionIdle(upload);
        return;
      }
      const ctx = map.image.getContext('2d');
      ctx?.drawImage(image, 0, 0, 448, 224, 0, 0, 448, 224);
      ctx?.drawImage(image, 0, 224, 224, 112, 0, 224, 224, 112);
      map.name = 'LP covers';
      map.needsUpdate = true;
      staged.current = true;
      atlas.uploaded = true;
      invalidate();
    };
    const warm = () => { cancel = whenMotionIdle(upload); };
    const load = () => {
      if (!image.src) image.src = '/studio/lp-atlas.webp';
      if (focused) return;
      if (image.naturalWidth) warm();
      else image.addEventListener('load', warm, { once: true });
    };
    if (focused) load();
    else cancel = whenMotionIdle(load);
    return () => { cancel?.(); image.removeEventListener('load', warm); };
  }, [ready, atlas, focused, map, invalidate]);
  // SceneFrameLoop waits for the last GPU submission. Do not issue a texture
  // upload from an independent idle callback while a room draw is in flight.
  useFrame(() => {
    if (!staged.current) return;
    staged.current = false;
    gl.initTexture(map);
  });

  const jackets = useRef<InstancedMesh>(null);
  const paper = useRef<MeshBasicMaterial>(null);
  const state = useMemo(() => ({
    inverse: new Matrix4(), matrix: new Matrix4(), point: new Vector3(), rotation: new Quaternion(),
    tilt: new Quaternion(), scale: new Vector3(), start: 0, duration: 0, dirty: true,
    sleeves: ALBUM_IDS.map(() => ({
      from: new Vector3(), turn: new Quaternion(), scale: new Vector3(), lift: 0,
    })),
  }), []);
  useLayoutEffect(() => {
    const mesh = jackets.current!;
    state.sleeves.forEach((item, index) => {
      mesh.getMatrixAt(index, state.matrix);
      state.matrix.decompose(item.from, item.turn, item.scale);
    });
    state.duration = !state.start ? 0 : reducedMotion ? 160 : focused && !selected ? 520 : 410;
    state.start = performance.now();
    animationEnd.current = state.start + state.duration;
    state.dirty = true;
    invalidate();
  }, [focused, selected, reducedMotion, state, invalidate]);
  useLayoutEffect(() => { state.dirty = true; invalidate(); }, [album, layout, state, invalidate]);

  useFrame(({ camera }, delta) => {
    const mesh = jackets.current;
    // Slide the original jacket out slightly as the record crosses its lip.
    const transfer = cue.phase === 'fetch' || cue.phase === 'return';
    if (!mesh || !paper.current || (!state.dirty && !focused && !transfer)) return;
    const { inverse, matrix, point, rotation, scale, tilt } = state;
    const time = state.duration ? Math.min(1, (performance.now() - state.start) / state.duration) : 1;
    const t = reducedMotion ? Number(time >= .5) : MathUtils.smootherstep(time, 0, 1);
    paper.current.opacity = reducedMotion ? Math.abs(2 * time - 1) : 1;
    let moving = time < 1 || transfer;
    mesh.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    inverse.copy(mesh.matrixWorld).invert().multiply(camera.matrixWorld);
    const distance = Math.min(1, Math.max(.35, -point.copy(floating).applyMatrix4(matrix.copy(inverse).invert()).z));
    const pixel = 2 * distance / (height * camera.projectionMatrix.elements[5]);
    state.sleeves.forEach((item, i) => {
      const active = ALBUM_IDS[i] === album;
      const lift = active && focused && !selected ? 1 : 0;
      item.lift = reducedMotion ? lift : MathUtils.damp(item.lift, lift, 20, delta);
      if (Math.abs(item.lift - lift) < .002) item.lift = lift;
      else moving = true;
      if (focused && !selected) {
        const { x, y, angle, size } = layout[i];
        const depth = 1 - item.lift * .08;
        point.set((x - width / 2) * pixel * depth, (height / 2 - y) * pixel * depth, -distance * depth).applyMatrix4(inverse);
        rotation.setFromRotationMatrix(inverse).multiply(tilt.setFromAxisAngle(front, -angle * (1 - item.lift)));
        scale.setScalar(pixel * size / sleeve);
      } else if (selected && active) {
        point.copy(floating);
        rotation.identity();
        scale.setScalar(1);
      } else {
        const pull = transfer && ALBUM_IDS[i] === cue.album
          ? .055 * MathUtils.smoothstep(cue.travel, 0, .19) * (1 - MathUtils.smoothstep(cue.travel, .28, .48)) : 0;
        point.set((slotX(ALBUM_IDS[i]) + 250) / 1000, 0, pull);
        rotation.setFromAxisAngle(up, Math.PI / 2);
        scale.setScalar(1);
      }
      if (t < 1) {
        point.lerp(item.from, 1 - t);
        rotation.slerp(item.turn, 1 - t);
        scale.lerp(item.scale, 1 - t);
      }
      mesh.setMatrixAt(i, matrix.compose(point, rotation, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
    state.dirty = moving;
    if (moving) invalidate();
  }, .5);
  return <group name="LP rack" position={[...RACK_CENTER]}>
    <instancedMesh name="LP sleeves" ref={jackets} args={[undefined, undefined, ALBUM_IDS.length]} frustumCulled={false}>
      <boxGeometry args={[sleeve, sleeve, .022]} />
      <meshBasicMaterial ref={paper} map={map} toneMapped={false} transparent onBeforeCompile={atlasUV} />
    </instancedMesh>
  </group>;
}
