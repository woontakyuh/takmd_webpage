import { MathUtils } from 'three';
import type { Vector3 } from 'three';

export const riverOrigin = [78, -424, 114] as const;
export const riverHeading = 58 * Math.PI / 180;

// Share the cut planes with the shell. Outside, zoom out on the map
// around the office origin without changing either window's bearing.
export const roofCut = 3.02, rearCut = -3.18;
export function riverScale(eye: Vector3) {
  const outside = Math.max(eye.y - roofCut, rearCut - eye.z);
  return MathUtils.lerp(1, 130, MathUtils.smoothstep(outside, 0, 3));
}

export const riverProjection = `
  uniform float mapScale;
  vec3 riverRay(vec3 geo) {
    vec2 offset = geo.xz - vec2(${riverOrigin[0]}., ${riverOrigin[1]}.);
    vec2 right = vec2(${Math.sin(riverHeading)}, ${Math.cos(riverHeading)});
    return vec3(dot(offset, right), geo.y - ${riverOrigin[2]}., dot(offset, vec2(right.y, -right.x))) - cameraPosition * mapScale;
  }
  vec4 riverClip(vec3 ray) {
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * ray, 1.);
    clip.z = clip.w * .999999 - .51;
    return clip;
  }
`;

export const glassOpening = `
  uniform float mapScale;
  uniform vec4 aperture;
  bool crossesGlass(vec3 ray) {
    if (mapScale > 1.) return true;
    if (ray.z < 0. && cameraPosition.z > aperture.y + .07) {
      vec2 hit = cameraPosition.xy + ray.xy * ((aperture.y - cameraPosition.z) / ray.z);
      if (abs(hit.x) <= aperture.x && hit.y >= aperture.z && hit.y <= aperture.w) return true;
    }
    if (ray.x > 0. && cameraPosition.x < aperture.x) {
      vec2 hit = cameraPosition.zy + ray.zy * ((aperture.x - cameraPosition.x) / ray.x);
      if (abs(hit.x) <= -aperture.y && hit.y >= aperture.z && hit.y <= aperture.w) return true;
    }
    return false;
  }
`;
