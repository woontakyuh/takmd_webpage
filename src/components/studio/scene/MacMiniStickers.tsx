import { useSceneAction } from './useSceneAction';
import { printDepth } from './printDepth';
import { useOfficeTextures } from './officeTextures';
import { useEffect, useMemo } from 'react';
import { SRGBColorSpace } from 'three';
import codexPetUrl from '../../../assets/studio/codex-pet.png?url';

export const STICKERS_TEXTURES = ['/studio/stickers/claude-heart.png', codexPetUrl];

export function MacMiniStickers({ onClaudeSticker }: { readonly onClaudeSticker: () => void }) {
  const { handlers } = useSceneAction({ disabled: false, onActivate: onClaudeSticker });
  const [claudeSource, codexSource] = useOfficeTextures(STICKERS_TEXTURES, false);
  const textures = useMemo(() => [claudeSource, codexSource].map(source => {
    const texture = source.clone();
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }), [claudeSource, codexSource]);
  useEffect(() => () => textures.forEach(texture => texture.dispose()), [textures]);

  return <group name="Mac mini character stickers">
    <mesh {...handlers} name="Claude heart sticker" position={[-0.032, 0.0502, 0.038]} rotation={[-Math.PI / 2, 0, -0.07]}>
      <planeGeometry args={[0.028, 0.02128]} />
      <meshBasicMaterial {...printDepth} map={textures[0]} transparent alphaTest={0.3} toneMapped={false} />
    </mesh>
    <mesh name="Codex pet sticker" position={[-0.003, 0.0502, 0.038]} rotation={[-Math.PI / 2, 0, 0.06]}>
      <planeGeometry args={[0.0248, 0.0237]} />
      <meshBasicMaterial {...printDepth} map={textures[1]} transparent alphaTest={0.3} toneMapped={false} />
    </mesh>
  </group>;
}
