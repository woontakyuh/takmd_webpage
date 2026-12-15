import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BoxGeometry, CanvasTexture, Color, MathUtils, Matrix4, SRGBColorSpace } from 'three';
import type { Group, InstancedMesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import type { AlbumId } from './MusicAlbums';
import { usePhone } from './Device';

export const RACK_CENTER = [.735, .165, .025] as const;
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

function rackParts() {
  const boards = [
    new BoxGeometry(.352, .014, .276).translate(0, .007, 0),
    new BoxGeometry(.324, .022, .012).translate(0, .025, .132),
    new BoxGeometry(.324, .102, .012).translate(0, .065, -.132),
    ...[-1, 1].map(side => new BoxGeometry(.014, .102, .276).translate(side * .169, .065, 0)),
  ];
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
  const uv = paper.attributes.uv;
  for (let i = 0; i < 8; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  for (let i = 16; i < uv.count; i++) uv.setXY(i, 0, 0);
  const spine = print(512, 16, c => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 16);
    c.fillStyle = '#332c24'; c.fillRect(9, 0, 5, 16); c.fillRect(18, 0, 2, 16);
    c.font = 'bold 12px Arial'; c.fillText('LONG PLAYING     •     STEREO', 32, 12);
    c.fillText('33⅓ RPM', 431, 12);
  });
  const jacket = print(256, 256, c => {
    c.fillStyle = '#ecdfc5'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#252623'; c.font = 'bold 30px Georgia'; c.fillText('Two Ton Shoe', 15, 38);
    c.fillStyle = '#a0412e'; c.font = 'italic 19px Georgia'; c.fillText('Resoled', 16, 62);
    c.fillRect(16, 76, 224, 161);
    for (let r = 95; r > 0; r -= 3) {
      c.beginPath(); c.arc(157, 175, r, 0, Math.PI * 2);
      c.fillStyle = r > 25 ? '#20221f' : '#eec375'; c.fill(); c.strokeStyle = '#ffffff13'; c.stroke();
    }
  });
  return { crate, wood, paper, spine, jacket };
}

function Cover({ id, size }: { readonly id: AlbumId; readonly size: number }) {
  const [map, setMap] = useState<CanvasTexture>();
  const invalidate = useThree(state => state.invalidate);
  useEffect(() => {
    const image = new Image();
    image.decoding = 'async';
    let texture: CanvasTexture | undefined;
    image.onload = () => {
      texture = print(size, size, ctx => ctx.drawImage(image, 0, 0, size, size));
      texture.name = MUSIC_ALBUMS[id].cover;
      setMap(texture);
      invalidate();
    };
    image.src = MUSIC_ALBUMS[id].cover;
    return () => { image.onload = null; texture?.dispose(); };
  }, [id, size, invalidate]);
  return map ? <mesh name={`LP cover ${id}`} position={[0, 0, .0028]}>
    <planeGeometry args={[sleeve, sleeve]} />
    <meshBasicMaterial map={map} toneMapped={false} />
  </mesh> : null;
}

type RackProps = { readonly album: AlbumId; readonly focused: boolean; readonly selected: boolean; readonly reducedMotion: boolean };

export function LpRack({ album, focused, selected, reducedMotion }: RackProps) {
  const parts = useMemo(rackParts, []);
  useEffect(() => () => Object.values(parts).forEach(part => part.dispose()), [parts]);
  const phone = usePhone();
  const invalidate = useThree(state => state.invalidate);
  const jackets = useRef<InstancedMesh>(null);
  const covers = useRef<(Group | null)[]>([]);
  const matrix = useMemo(() => new Matrix4(), []);
  const poses = useMemo(() => ALBUM_IDS.map((_, i) => ({ angle: -.035 - i * .024, lift: 0 })), []);
  const dirty = useRef(true);
  useLayoutEffect(() => {
    const mesh = jackets.current;
    if (!mesh) return;
    inks.forEach((ink, i) => mesh.setColorAt(i, new Color(ink)));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);
  useLayoutEffect(() => {
    dirty.current = true;
    invalidate();
  }, [album, focused, selected, reducedMotion, invalidate]);
  useFrame((_, delta) => {
    const mesh = jackets.current;
    if (!mesh || !dirty.current) return;
    let moving = false;
    const step = reducedMotion ? 1 : 1 - Math.exp(-13 * delta);
    for (const [i, pose] of poses.entries()) {
      const rank = i + 1 - album;
      const angle = !focused ? -.035 - i * .024 : rank < 0 ? 1.266 - i * .012 : rank === 0 ? -.05 : -.16 - rank * .009;
      const lift = focused && rank === 0 ? selected ? .118 : .055 : 0;
      pose.angle = MathUtils.lerp(pose.angle, angle, step);
      pose.lift = MathUtils.lerp(pose.lift, lift, step);
      if (Math.abs(pose.angle - angle) > .001 || Math.abs(pose.lift - lift) > .0002) moving = true;
      else { pose.angle = angle; pose.lift = lift; }
      const y = .015 + pose.lift + sleeve / 2 * Math.cos(pose.angle);
      const z = .054 - i * .011 + sleeve / 2 * Math.sin(pose.angle);
      matrix.makeRotationX(pose.angle).setPosition(0, y, z);
      mesh.setMatrixAt(i, matrix);
      const face = covers.current[i];
      if (face) {
        face.position.set(0, y, z);
        face.rotation.x = pose.angle;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = null;
    dirty.current = moving;
    if (moving) invalidate();
  });
  return <group name="LP rack" position={[...RACK_CENTER]}>
    <group position={[0, -RACK_CENTER[1], 0]}>
      <mesh name="Walnut LP crate" geometry={parts.crate} castShadow receiveShadow>
        <meshStandardMaterial map={parts.wood} roughness={.52} />
      </mesh>
      <instancedMesh name="LP sleeves" ref={jackets} args={[parts.paper, undefined, ALBUM_IDS.length]} frustumCulled={false}>
        <meshStandardMaterial map={parts.spine} roughness={.82} />
      </instancedMesh>
      {ALBUM_IDS.map((id, i) => <group key={id} ref={node => { covers.current[i] = node; }}>
        {!focused && i === 0 && <mesh position={[0, 0, .0028]}>
          <planeGeometry args={[sleeve, sleeve]} />
          <meshStandardMaterial map={parts.jacket} roughness={.76} />
        </mesh>}
        {focused && Math.abs(id - album) <= 1 && <Cover id={id} size={phone ? 384 : 512} />}
      </group>)}
    </group>
  </group>;
}
