import { ExtrudeGeometry, FrontSide, MeshPhysicalMaterial, Shape } from 'three';
import { useEffect, useMemo } from 'react';
import { join } from './SeatingGeometry';

type NoguchiTableProps = {
  readonly position?: [number, number, number];
  readonly rotation?: [number, number, number];
};

export function createNoguchiGlassMaterials() {
  const face = new MeshPhysicalMaterial({
    name: 'Clear glass faces', color: '#c0ccd0', roughness: 0.1, metalness: 0,
    transparent: true, opacity: 0.42, side: FrontSide, depthWrite: false,
    ior: 1.52, envMapIntensity: 1.8, specularIntensity: 1,
  });
  face.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float glassFacing = abs(dot(normal, normalize(vViewPosition)));
      diffuseColor.a = mix(opacity, 0.83, pow(1.0 - glassFacing, 3.0));
      #include <opaque_fragment>
    `);
  };
  face.customProgramCacheKey = () => 'noguchi-glass-facing-v1';
  const edge = new MeshPhysicalMaterial({
    name: 'Green glass cut edge', color: '#304039', roughness: 0.18, metalness: 0,
    transparent: true, opacity: 0.92, side: FrontSide, depthWrite: false,
    ior: 1.52, envMapIntensity: 0.7,
  });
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
  useEffect(() => () => {
    glass.face.dispose();
    glass.edge.dispose();
    model.legs.dispose();
    model.glass.dispose();
  }, [glass, model]);
  return <group name="Noguchi coffee table" position={position} rotation={rotation}>
    <mesh name="Interlocking sculpted ash legs" geometry={model.legs} castShadow receiveShadow>
      <meshStandardMaterial color="#a58f75" roughness={.53} />
    </mesh>
    <mesh name="Rounded triangular glass top" geometry={model.glass} material={[glass.face, glass.edge]} />
  </group>;
}
