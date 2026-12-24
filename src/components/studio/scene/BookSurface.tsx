import { printDepth } from './printDepth';
import { useOfficeTextures } from './officeTextures';
import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { PlaneGeometry, SRGBColorSpace } from 'three';
import type { BookQuad, BookSurface } from '../personalBookSurfaces';
import { bookPhotoMaterial } from './BookPhotoMaterial';
import { pageArchAt } from './bookGeometry';

// Keep the area-light wrapper installed when the inspection state changes.
const bookPhotoKey = () => 'book-photo';

export function bookUvAt(quad: BookQuad, u: number, v: number): readonly [number, number] {
  const [a, b, c, d] = quad;
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0];
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1];
  const dx3 = a[0] - b[0] + c[0] - d[0];
  const dy3 = a[1] - b[1] + c[1] - d[1];
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const h = (dx1 * dy3 - dx3 * dy1) / determinant;
  const scale = g * u + h * v + 1;
  return [((b[0] - a[0] + g * b[0]) * u + (d[0] - a[0] + h * d[0]) * v + a[0]) / scale,
    ((b[1] - a[1] + g * b[1]) * u + (d[1] - a[1] + h * d[1]) * v + a[1]) / scale];
}

export function BookSurfaceMesh({ surface, width, height, position, detail = false, rotation = [0, 0, 0], name, bend, spineAtRight = false }: {
  readonly surface: BookSurface;
  readonly detail?: boolean;
  readonly width: number;
  readonly height: number;
  readonly position: readonly [number, number, number];
  readonly rotation?: readonly [number, number, number];
  readonly name: string;
  readonly bend?: RefObject<number>;
  readonly spineAtRight?: boolean;
}) {
  const lastBend = useRef(-1);
  const [texture] = useOfficeTextures([surface.src], detail);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const geometry = useMemo(() => {
    const result = new PlaneGeometry(width, height, 36, 12);
    const uv = result.getAttribute('uv');
    result.setAttribute('pageUv', uv.clone());
    for (let index = 0; index < uv.count; index += 1) {
      const [x, y] = bookUvAt(surface.quad, uv.getX(index), 1 - uv.getY(index));
      const u = uv.getX(index), v = 1 - uv.getY(index);
      const bow = surface.photo?.bow;
      const correction = bow ? Math.sin(Math.PI * u) * (bow[0] * (1 - v) + bow[1] * v) : 0;
      uv.setXY(index, x, 1 - y - correction);
    }
    return result;
  }, [width, height, surface]);
  useEffect(() => {
    lastBend.current = -1;
    return () => geometry.dispose();
  }, [geometry]);
  useFrame(() => {
    if (!bend || Math.abs(lastBend.current - bend.current) < .00001) return;
    lastBend.current = bend.current;
    const vertices = geometry.getAttribute('position');
    for (let index = 0; index < vertices.count; index += 1) {
      const distance = width / 2 + vertices.getX(index) * (spineAtRight ? -1 : 1);
      vertices.setZ(index, bend.current * pageArchAt(distance, width));
    }
    vertices.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  });
  const photoMaterial = useMemo(() => bookPhotoMaterial(surface), [surface]);
  return <mesh name={name} geometry={geometry} position={[...position]} rotation={[...rotation]} castShadow receiveShadow>
    <meshStandardMaterial {...printDepth} map={texture} color={surface.albedo ?? '#ffffff'} roughness={bend ? .94 : .78} onBeforeCompile={photoMaterial}
      customProgramCacheKey={bookPhotoKey} />
  </mesh>;
}
