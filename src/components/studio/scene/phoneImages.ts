import { DefaultLoadingManager } from 'three';
import office from '../office-assets.manifest.json';
import phone from '../phone-images.manifest.json';
import { ACADEMIC_OFFICE } from './roomEdition';

// Three resolves both GLBs and textures here. DOM readers keep their original image URLs.
export function servePhoneImages(mobile = true): void {
  const variants: Record<string, string> = mobile ? { ...phone } : {};
  if (ACADEMIC_OFFICE) {
    Object.assign(variants, office);
    // Interior materials may already have selected a phone texture before reaching Three.
    for (const [source, phoneUrl] of Object.entries(phone)) {
      if (Object.hasOwn(office, source)) variants[phoneUrl] = variants[source];
    }
  }
  DefaultLoadingManager.setURLModifier(url => {
    const query = url.indexOf('?');
    const path = query === -1 ? url : url.slice(0, query);
    const variant = variants[path];
    return variant ? variant + (query === -1 ? '' : url.slice(query)) : url;
  });
}
