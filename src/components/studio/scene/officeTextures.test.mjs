import { expect, it } from 'bun:test';
import { statSync } from 'node:fs';
import sharp from 'sharp';
import { DefaultLoadingManager } from 'three';
import { servePhoneImages, officeDetailUrl } from './phoneImages.ts';
import thumbs from '../office-thumbnails.json';
import office from '../office-assets.manifest.json';
import phone from '../phone-images.manifest.json';

for (const mobile of [false, true]) {
  it(`keeps ${mobile ? 'mobile' : 'desktop'} preloads small without changing the original inspection maps`, () => {
    servePhoneImages(mobile);
    for (const [url, thumb] of Object.entries(thumbs)) {
      const version = '?v=surface-20260913';
      expect(DefaultLoadingManager.resolveURL(url + version)).toBe(thumb + version);
      expect(officeDetailUrl(url + version)).toBe((office[url] ?? url) + version);
      if (phone[url] && office[url]) expect(DefaultLoadingManager.resolveURL(phone[url])).toBe(thumb);
    }
    expect(DefaultLoadingManager.resolveURL('/models/spine.glb')).toBe(office['/models/spine.glb']);
    expect(DefaultLoadingManager.resolveURL('/studio/unknown.webp')).toBe('/studio/unknown.webp');
  });
}

it('ships distinct, decodable thumbnails under 190 KB combined and preserves alpha', async () => {
  const paths = Object.values(thumbs);
  expect(new Set(paths).size).toBe(paths.length);
  expect(paths.reduce((sum, url) => sum + statSync('public' + url).size, 0)).toBeLessThan(190000);
  for (const [src, url] of Object.entries(thumbs)) {
    const source = await sharp(src.startsWith('/src/') ? src.slice(1) : 'public' + (office[src] ?? src)).metadata();
    const preview = await sharp('public' + url).metadata();
    expect(preview.format).toBe('webp');
    expect(preview.width).toBeLessThanOrEqual(source.width);
    expect(preview.height).toBeLessThanOrEqual(source.height);
    if (source.hasAlpha) expect(preview.hasAlpha).toBe(true);
  }
});
