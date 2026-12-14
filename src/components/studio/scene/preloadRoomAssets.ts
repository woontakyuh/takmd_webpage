import { useGLTF, useTexture } from '@react-three/drei';
import { useLoader } from '@react-three/fiber';
import { ImageLoader } from 'three';
import { profileImage } from '../../../data/cv';
import { BEOSOUND_ALBUMS } from './BeosoundAlbums';
import { STICKERS_TEXTURES } from './MacMiniStickers';
import { HALLYM_PLAQUE_TEXTURES } from './HallymPlaque';
import { SNUH_AWARD_TEXTURES } from './SnuhAward';
import { KOMISS_AWARD_TEXTURES } from './KomissAward';
import { CGBIO_CERTIFICATE_TEXTURES } from './CgbioCertificate';
import { SNU_PLAQUE_TEXTURES } from './SnuMastersPlaque';
import { GOLD_AWARD_TEXTURES } from './GoldAward';
import { TEXTURED_ARTWORK_TEXTURES } from './TexturedArtwork';
import { HONOR_TEXTURES } from './AcademicHonors';
import { AWARD_PHOTO } from './CertificateFrames';
import { interiorPaths } from './InteriorMaterials';
import { PERSONAL_BOOKS } from '../personalBooks';
import { ACADEMIC_OFFICE } from './roomEdition';

// These objects all appear before the room is ready. Start them together instead of waiting for each
// suspended sibling to resolve; call after the phone texture URL modifier has been installed.
export function preloadRoomAssets(phone: boolean, night: boolean): void {
  useGLTF.setDecoderPath('/vendor/draco/');
  useTexture.preload('/studio/banpo-' + (night ? 'night' : 'day') + '.webp');
  useLoader.preload(ImageLoader, profileImage);
  useTexture.preload('/models/garments/chamjoeun-pocket-embroidery.webp');
  useTexture.preload('/models/personal-art/painting-2018.webp');
  useTexture.preload(TEXTURED_ARTWORK_TEXTURES);
  useTexture.preload(Object.values(interiorPaths('oak', phone)));
  useTexture.preload(STICKERS_TEXTURES);
  const front = [
    '/models/soft-pad/chair-packed.glb',
    '/models/mx-master-4/mouse.glb?v=20260907-thumbwheel-2',
    '/models/spine.glb',
    '/models/workshop/plush-pig-packed.glb?v=20260925',
    '/models/workshop/biportal-endoscope.glb',
    phone ? '/models/garments/physician-coat-phone.glb' : '/models/garments/physician-coat-2k.glb?v=20260918-original',
  ];
  front.forEach(model => useGLTF.preload(model));
  if (ACADEMIC_OFFICE) {
    // Fiber keys each array by its ordered URLs. Preload the same groups used by the meshes.
    for (const urls of [HONOR_TEXTURES, HALLYM_PLAQUE_TEXTURES, SNUH_AWARD_TEXTURES,
      KOMISS_AWARD_TEXTURES, CGBIO_CERTIFICATE_TEXTURES, SNU_PLAQUE_TEXTURES, GOLD_AWARD_TEXTURES]) {
      useTexture.preload(urls);
    }
    useTexture.preload(AWARD_PHOTO.texture);
    for (const src of new Set(PERSONAL_BOOKS.map(book => book.spine.src))) useTexture.preload(src);
    return;
  }
  Object.values(BEOSOUND_ALBUMS).forEach(album => useTexture.preload(album.cover));
  const models = [
    '/models/florence-knoll/relaxed-two-seater-ivory-packed.glb',
    '/models/noguchi/table-packed.glb',
    '/models/surfboard-packed.glb?v=20260925',
    phone ? '/models/garments/control-gi-phone-packed.glb?v=20260925' : '/models/garments/control-gi.glb?v=20260918-meshopt',
    phone ? '/models/fender/stratocaster-phone.glb?v=20260922-1' : '/models/fender/stratocaster-sunburst.glb?v=20260918-original',
  ];
  models.forEach(model => useGLTF.preload(model));
  useGLTF.preload(['/models/eames/lounge.glb', '/models/eames/ottoman.glb']);
}
