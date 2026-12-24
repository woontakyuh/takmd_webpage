import type { MeshBasicMaterial, WebGLProgramParametersWithUniforms } from 'three';

// Use one instanced print program for flat sleeves (including their spine strip)
// and wrapped labels. Each material owns its grid uniform.
export function atlasUV(this: MeshBasicMaterial, shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.printGrid = { value: this.userData.printGrid ?? [0, 0] };
  shader.vertexShader =
    'uniform vec2 printGrid;\n' +
    shader.vertexShader.replace(
      '#include <uv_vertex>',
      `
    #include <uv_vertex>
    float id = float(gl_InstanceID);
    vec2 face = clamp(vMapUv, .012, .988);
    bool sleeve = printGrid.x == 0.;
    vec2 grid = sleeve ? vec2(4., 3.) : printGrid;
    vec2 cell = vec2(mod(id, grid.x), grid.y - 1. - floor(id / grid.x));
    vMapUv = sleeve && abs(normal.x) > .5
      ? vec2((225. + id * 22. + face.x * 20.) / 448., face.y / 3.)
      : (cell + face) / grid;
  `,
    );
}
