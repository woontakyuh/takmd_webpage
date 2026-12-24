import type { WebGLProgramParametersWithUniforms } from 'three';

export const planters = {
  olive: [-2.46, -2.88, .209, .405],
  fig: [-2.405, -.765, .184, .338],
} as const;

export function roomLighting(fragment: string) {
  return fragment.replace('#include <aomap_fragment>', `
    #include <aomap_fragment>
    vec3 pRoom = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 nRoom = normal * mat3(viewMatrix);
    float depthFromWindow = smoothstep(-2.72, 2.8, -pRoom.x);
    float baseAO = (1.0 - smoothstep(.018, .22, pRoom.y)) * (1.0 - abs(nRoom.y));
    float sideAO = (1.0 - smoothstep(0., .31, 2.72 - pRoom.x)) * (1.0 - abs(nRoom.x));
    float backAO = (1.0 - smoothstep(0., .31, 3.32 - pRoom.z)) * (1.0 - abs(nRoom.z));
    float occlusion = 1.0 - .24 * max(baseAO, max(sideAO, backAO));
    vec3 bounce = vec3(1.018, .995, .951) * occlusion * (1.0 - .21 * depthFromWindow);
    reflectedLight.indirectDiffuse *= bounce;
    reflectedLight.directDiffuse *= bounce;
    #ifdef USE_AOMAP
      if (pRoom.y < .02) reflectedLight.directDiffuse *= mix(1., ambientOcclusion, .72);
    #endif
  `);
}

// Keep one program for emissive maps on paper, clock numerals and screens.
// A display's image is already graded for viewing, so bypass the room's
// exposure curve before the renderer encodes linear RGB into sRGB.
export function screenOutput(shader: WebGLProgramParametersWithUniforms, panel: boolean) {
  shader.uniforms.displayPanel = { value: panel };
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform bool displayPanel;')
    .replace('#include <tonemapping_fragment>', `
      #include <tonemapping_fragment>
      if (displayPanel) gl_FragColor.rgb = totalEmissiveRadiance;
    `);
}
