import { DefaultLoadingManager } from 'three';
import office from '../office-assets.manifest.json';
import thumbnails from '../office-thumbnails.json';
import codexPetUrl from '../../../assets/studio/codex-pet.png?url';
import phone from '../phone-images.manifest.json';
import { ACADEMIC_OFFICE } from './roomEdition';

function resolveVariant(url: string, variants: Record<string, string>) {
  const query = url.indexOf('?');
  const path = query === -1 ? url : url.slice(0, query);
  const variant = variants[path];
  return variant ? variant + (query === -1 ? '' : url.slice(query)) : url;
}

export const officeDetailUrl = (url: string) => resolveVariant(url, office);

// Three resolves both GLBs and textures here. DOM readers keep their original image URLs.
export function servePhoneImages(mobile = true): void {
  const variants: Record<string, string> = mobile ? { ...phone } : {};
  if (ACADEMIC_OFFICE) {
    Object.assign(variants, office, thumbnails);
    variants[codexPetUrl] = thumbnails['/src/assets/studio/codex-pet.png'];
    // Interior materials may already have selected a phone texture before reaching Three.
    for (const [source, phoneUrl] of Object.entries(phone)) {
      if (Object.hasOwn(office, source)) variants[phoneUrl] = variants[source];
    }
  }
  // Garment GLBs only mount on inspection. Keep the full embroidery mesh and phone-specific texture.
  delete variants['/models/garments/physician-coat-2k.glb'];
  delete variants['/models/garments/physician-coat-phone.glb'];
  DefaultLoadingManager.setURLModifier(url => resolveVariant(url, variants));
}
