import { useFrame } from '@react-three/fiber';
import { ExtrudeGeometry, FrontSide, MathUtils, MeshPhysicalMaterial, Shape, Vector3 } from 'three';
import type { Camera, Group, MeshStandardMaterial } from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useArrangement } from '../arrangement';
import { prepareAreaLightMaterial } from './AreaLightCulling';
import { join } from './SeatingGeometry';

type NoguchiTableProps = {
  readonly position?: [number, number, number];
  readonly rotation?: [number, number, number];
};

const faceOpacity = .42, edgeOpacity = .92;

// Fade a nearby tabletop that enters from the bottom of the frame. Looking
// down at the table or stepping back for a wider view restores it.
export function tableOpacity(camera: Camera, top: Vector3) {
  const distance = top.distanceTo(camera.position);
  const y = top.project(camera).y;
  return Math.max(MathUtils.smoothstep(y, -.6, -.32), MathUtils.smoothstep(distance, 2.8, 3.3));
}

export function createNoguchiGlassMaterials() {
  const face = new MeshPhysicalMaterial({
    name: 'Clear glass faces', color: '#c0ccd0', roughness: 0.1, metalness: 0,
    transparent: true, opacity: faceOpacity, side: FrontSide, depthWrite: false,
    ior: 1.52, envMapIntensity: 1.8, specularIntensity: 1,
  });
  face.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float glassFacing = abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = opacity * mix(1.0, 0.83 / 0.42, pow(1.0 - glassFacing, 3.0));
      #include <opaque_fragment>
    `);
  };
  face.customProgramCacheKey = () => 'noguchi-glass-facing-v1';
  const edge = new MeshPhysicalMaterial({
    name: 'Green glass cut edge', color: '#304039', roughness: 0.18, metalness: 0,
    transparent: true, opacity: edgeOpacity, side: FrontSide, depthWrite: false,
    ior: 1.52, envMapIntensity: 0.7,
  });
  // Front hides the table during the renderer's visible-material pass.
  // Give the initial shader compile the same key as the first close-up.
  prepareAreaLightMaterial(face);
  prepareAreaLightMaterial(edge);
  return { face, edge };
}


export function tableGeometry() {
  const outline = new Shape();
  outline.moveTo(-.63, .151);
  outline.bezierCurveTo(-.63, .41, -.417, .45, -.013, .45);
  outline.bezierCurveTo(.429, .45, .63, .442, .63, .267);
  outline.bezierCurveTo(.63, .083, .34, -.45, -.008, -.45);
  outline.bezierCurveTo(-.309, -.45, -.63, -.096, -.63, .151);
  const glass = new ExtrudeGeometry(outline, { depth: .016, bevelEnabled: false, curveSegments: 16 })
    .rotateX(-Math.PI / 2).translate(0, .354, 0);

  // A single carved ash profile, reversed vertically at the pivot.
  const leg = new Shape();
  leg.moveTo(-.289, .013);
  leg.bezierCurveTo(-.33, .013, -.411, .342, -.299, .342);
  leg.bezierCurveTo(-.09, .342, .113, .342, .291, .342);
  leg.bezierCurveTo(.367, .342, .391, .214, .291, .188);
  leg.bezierCurveTo(.189, .188, .147, .264, -.039, .245);
  leg.bezierCurveTo(-.257, .221, -.226, .013, -.289, .013);
  const support = new ExtrudeGeometry(leg, { depth: .023, bevelThickness: .011, bevelSize: .0115, bevelSegments: 3, curveSegments: 8 })
    .translate(0, 0, -.0115);
  const lower = support.clone().rotateX(Math.PI).rotateY(.975).translate(.118, .355, -.015);
  const legs = join([support.translate(0, 0, -.239), lower]);
  return { legs, glass };
}

export function NoguchiTable({ position, rotation }: NoguchiTableProps) {
  const glass = useMemo(createNoguchiGlassMaterials, []);
  const model = useMemo(tableGeometry, []);
  const table = useRef<Group>(null);
  const legs = useRef<MeshStandardMaterial>(null);
  const point = useMemo(() => new Vector3(), []);
  const { editing } = useArrangement();
  useFrame(({ camera }) => {
    if (!table.current || !legs.current) return;
    const top = table.current.localToWorld(point.set(0, .37, 0));
    const opacity = editing ? 1 : tableOpacity(camera, top);
    table.current.visible = opacity > 0;
    legs.current.opacity = opacity;
    glass.face.opacity = faceOpacity * opacity;
    glass.edge.opacity = edgeOpacity * opacity;
  }, .5);
  useEffect(() => () => {
    glass.face.dispose();
    glass.edge.dispose();
    model.legs.dispose();
    model.glass.dispose();
  }, [glass, model]);
  return <group ref={table} name="Noguchi coffee table" position={position} rotation={rotation}>
    <mesh name="Interlocking sculpted ash legs" geometry={model.legs} castShadow receiveShadow>
      <meshStandardMaterial ref={legs} transparent color="#a58f75" roughness={.53} />
    </mesh>
    <mesh name="Rounded triangular glass top" geometry={model.glass} material={[glass.face, glass.edge]} />
  </group>;
}
