# Hanging garments

Created for TakMD on 2026-09-06 with Higgsfield / Tripo H3.1. These are generated 3D interpretations, not photographic scans of the owner's clothing.

- `control-gi.glb`: white Control gi, blue trim, neck-draped blue belt with three white rank stripes, wooden hanger and metal hook. Garment identity follows the owner's supplied BJJ character sheets.
- `physician-coat.glb`: short white physician coat with lapels, buttons, pockets, wooden hanger and metal hook.

Both assets include a dimensional mesh and embedded base-color, normal and metallic-roughness textures. The gi textures were resized to 2048 pixels with glTF Transform 4.4.0. The coat retains its original 4096-pixel textures for fine fabric detail, with a 2.1 normal scale, restrained cloth sheen (`KHR_materials_sheen`, 0.22 color factor / 0.85 roughness), and reduced dielectric reflectance (`KHR_materials_specular`, 0.25 factor). Its source images and mesh topology are unchanged. Source orientation is +Y up, +X forward. Runtime fitting is owned by `src/components/studio/scene/Garment.tsx`.

These assets were generated for this project from authorized references; no third-party catalog model is redistributed here. Generated asset use is subject to the originating services' terms.

On 2026-09-07, the final `N` in the generated sleeve lettering was corrected directly to `A`. The small source relief region was remeshed and its UVs reassigned to the original navy embroidery and clean cloth texels. The model retains one mesh, one primitive and one material, with no added panel, decal or belt correction. The original embedded textures are byte-for-byte unchanged. Original triangles outside the local lettering repair region, including U/S, the belt, hanger and hook, retain their source attributes.

- Original gi SHA-256: `e66e1fa2fe2bccdc8387748bf05b8c1664c06f22e0c38afef5ae56e88b80bb52`
- Aligned USA correction SHA-256: `bee2beb10cbcf0363f146a3a8d474722a8fcba01079621b07fc4f7234e975242`

The A was subsequently raised 4 mm along the sleeve to align it with the original U/S, preserving its size and outline. Authoring evidence is retained in `docs/redesign/gi-lettering-direct-2026-09-07/` and `docs/redesign/gi-alignment-2026-09-07/`. The exported GLB is self-contained and adds 285,324 bytes to the source asset.

## Room distance

Run `node scripts/build-room-garments.mjs` from the checkout root. The two
`-room.glb` files are generated locally from the original coat and gi above.
The simplifier uses both UVs and normals and locks the hanger crown. A single
material combines a 768 px WebP color map and a 1024 px normal map. Meshopt
encodes quantized geometry in the original local coordinate system, so the
same hook adjustment and pocket embroidery projection work at both distances.

The scene preloads and mounts both garments under its first-frame Suspense
boundary. The phone or full inspection pair loads on demand. The original
embroidery stays on the coat and the belt stays in the gi asset.
