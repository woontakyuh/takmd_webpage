// Run after building the academic office. Rebuild to ship the four new images.
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import sharp from 'sharp';
import { startPublicPreview } from './preview-public-build.mjs';

const profiles = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
  mobile: devices['iPhone 15'],
};
const overlays = '.studio-stage > :not(.studio-scene), .office-poster, .studio-boot-poster, .office-secret-trigger';
const preview = await startPublicPreview('dist', 4398);
const posters = new Map();
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  for (const [device, profile] of Object.entries(profiles)) {
    for (const [light, hour] of [['day', 12], ['night', 22]]) {
      const name = `academic-office-loading-${device}-${light}.webp`;
      const page = await browser.newPage({ ...profile, timezoneId: 'Asia/Seoul' });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        const path = new URL(response.url()).pathname;
        // A clean first build can still be missing the posters we're generating.
        if (response.status() === 404 && /^\/studio\/academic-office-loading-(desktop|mobile)-(day|night)\.webp$/.test(path)) return;
        if (response.status() >= 400) errors.push(`${response.status()} ${path}`);
      });
      await page.route('**/api/visits', route => route.fulfill({ status: 204 }));
      // Keep native performance marks and rAF while choosing the Seoul lighting.
      await page.addInitScript(stamp => {
        const RealDate = Date;
        window.Date = class extends RealDate {
          constructor(...args) { super(...(args.length ? args : [stamp])); }
          static now() { return stamp; }
        };
      }, Date.parse(`2026-12-16T${hour}:00:00+09:00`));
      await page.goto(preview.origin);
      await page.locator(`.studio[data-room-ready="true"][data-night="${light === 'night'}"] .studio-scene canvas`).first().waitFor({ timeout: 90000 });
      await page.waitForLoadState('networkidle');
      // Let deferred textures reach the compositor before hiding only the live controls.
      await page.waitForFunction(() => performance.getEntriesByName('han-detail-complete').length > 0);
      await page.waitForTimeout(750);
      await page.addStyleTag({ content: `${overlays} { display: none !important; }` });
      assert.equal(await page.locator(':is(' + overlays + '):visible').count(), 0);
      const frame = await page.screenshot({ scale: 'device' });
      assert.deepEqual(errors, []);
      await page.close();

      const width = device === 'desktop' ? 1600 : profile.viewport.width * 2;
      const image = sharp(frame).resize({ width });
      const budget = device === 'desktop'
        ? (light === 'day' ? 64576 : 75884)
        : (light === 'day' ? 36514 : 39354);
      async function encode(budget, render) {
        let lo = 28, hi = 92, quality = 0, bytes;
        while (lo <= hi) {
          const q = (lo + hi) >> 1;
          const candidate = await render(q);
          if (candidate.length > budget) hi = q - 1;
          else { quality = q; bytes = candidate; lo = q + 1; }
        }
        assert.ok(bytes && bytes.length <= budget, `${name} exceeds the loading budget`);
        return { bytes, quality };
      }
      if (device === 'desktop' && light === 'day') {
        const share = sharp(frame).resize(1200, 630, { fit: 'cover' });
        const result = await encode(56414, quality => share.jpeg({ quality, mozjpeg: true }).toBuffer());
        posters.set('academic-office-share-20261216-sebit.jpg', result.bytes);
      }
      const { quality, bytes } = await encode(budget, quality => image.webp({ quality, effort: 6 }).toBuffer());
      const { height } = await sharp(bytes).metadata();
      console.log({ name, hour, viewport: profile.viewport, width, height, quality, bytes: bytes.length });
      posters.set(name, bytes);
    }
  }
} finally {
  await browser?.close();
  await preview.close();
}

for (const [name, bytes] of posters) await writeFile(`public/studio/${name}`, bytes);
