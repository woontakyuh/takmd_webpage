// Run with bun scripts/test-lp-rack.mjs after building the office.
import assert from 'node:assert/strict';
import { stat } from 'node:fs/promises';
import sharp from 'sharp';
import { chromium } from 'playwright-core';
import { ALBUM_IDS, MUSIC_ALBUMS } from '../src/components/studio/scene/MusicAlbums.ts';
import { firstPlayableTrack, trackAudio } from '../src/components/studio/scene/MusicTracks.ts';
import { startPublicPreview } from './preview-public-build.mjs';

const atlas = '/studio/lp-atlas.webp';
const file = 'dist' + atlas;
const metadata = await sharp(file).metadata();
assert.equal(metadata.format, 'webp');
assert(metadata.width <= 512 && metadata.height <= 512 && metadata.width / 4 === metadata.height / 3);
assert((await stat(file)).size <= 15_000);
const preview = await startPublicPreview('dist');
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const requests = [], errors = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  await page.route('**' + atlas, async route => { await held; await route.continue(); });
  await page.goto(preview.origin, { waitUntil: 'domcontentloaded' });
  await page.locator('.studio[data-room-ready="true"]').waitFor({ timeout: 90000 });
  assert(!requests.some(path => path.startsWith('/models/audio/')));
  await button('Inspect LP rack').press('Enter');
  await button('Select album').waitFor();
  assert.equal(await page.locator('[data-lp-id] canvas').count(), 10);
  release();
  await page.waitForFunction(() => {
    const faces = [...document.querySelectorAll('[data-lp-id] canvas')];
    return faces.length === 10 && faces.every(face => face.getContext('2d').getImageData(56, 56, 1, 1).data[3] === 255);
  });
  assert.equal(requests.filter(path => path === atlas).length, 1);
  await page.keyboard.press('ArrowLeft');
  await page.locator('.lp-rack[data-album="10"]').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.locator('.lp-rack[data-album="1"]').waitFor();
  assert.equal(await page.locator('[data-lp-id]').count(), ALBUM_IDS.length);
  assert(!requests.some(path => path.startsWith('/models/audio/')));
  for (const [width, height] of [[815, 440], [393, 659], [393, 852], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(({ width, height }) => {
      const cards = [...document.querySelectorAll('[data-lp-id]')];
      return cards.length === 10 && cards.every(card => {
        const r = card.getBoundingClientRect();
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= width
          && r.top >= 55 && r.bottom < height - 85 && card.contains(hit);
      });
    }, { width, height });
  }
  await page.locator('[data-lp-id="3"]').hover();
  await page.locator('[data-lp-id="3"][aria-current="true"]').waitFor();
  await page.mouse.click(5, 350);
  await page.locator('.lp-rack').waitFor({ state: 'detached' });
  await button('Inspect LP rack').press('Enter');
  await button('Select album').click();
  await button('Back to albums').waitFor();
  await page.keyboard.press('Escape');
  await button('Select album').waitFor();
  for (const id of ALBUM_IDS) {
    const album = MUSIC_ALBUMS[id];
    if (id !== ALBUM_IDS[0]) {
      await button('Browse LPs').click();
    }
    const cover = page.locator(`[data-lp-id="${id}"]`);
    assert.equal(await cover.getAttribute('aria-label'), `${album.album} · ${album.artist}`);
    await cover.click();
    assert.equal(requests.filter(path => path === atlas).length, 1);
    await page.getByRole('heading', { name: album.album, exact: true }).waitFor();
    const tracks = page.locator('.lp-tracks button');
    assert.equal(await tracks.count(), album.tracks.length);
    assert.deepEqual(await tracks.evaluateAll(items => items.map(item => !item.disabled)),
      album.tracks.map(track => Boolean(trackAudio(id, track.number))));
    if (id === ALBUM_IDS[0]) assert(!requests.some(path => path.startsWith('/audio/')));
    const src = trackAudio(id, firstPlayableTrack(id));
    await button('Play album').click();
    await page.waitForFunction(path => {
      const audio = document.querySelector('audio[data-office-music]');
      return audio && !audio.paused && audio.currentTime > 0 && new URL(audio.currentSrc).pathname === path;
    }, src);
    console.log(album.artist, src);
  }
  await button('Close stereo').click();
  await button('Pause music').click();
  await button('Play music').waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await preview.close();
}
