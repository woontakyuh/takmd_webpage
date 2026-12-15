// Run with bun scripts/test-lp-rack.mjs after building the office.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { ALBUM_IDS, MUSIC_ALBUMS } from '../src/components/studio/scene/MusicAlbums.ts';
import { firstPlayableTrack, trackAudio } from '../src/components/studio/scene/MusicTracks.ts';
import { startPublicPreview } from './preview-public-build.mjs';

const preview = await startPublicPreview('dist');
let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const requests = [], errors = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', error => errors.push(error.message));
  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(preview.origin);
  await page.locator('.studio[data-room-ready="true"]').waitFor({ timeout: 90000 });
  assert(!requests.some(path => path.startsWith('/models/audio/')));
  assert(!requests.includes('/studio/lp-atlas.webp'));
  await button('Inspect LP rack').press('Enter');
  await button('Select album').waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.locator('.lp-rack[data-album="10"]').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.locator('.lp-rack[data-album="1"]').waitFor();
  assert.equal(await page.locator('[data-lp-id]').count(), ALBUM_IDS.length);
  assert(!requests.some(path => path.startsWith('/models/audio/')));
  for (const id of ALBUM_IDS) {
    const album = MUSIC_ALBUMS[id];
    if (id !== ALBUM_IDS[0]) {
      await button('Browse LPs').click();
    }
    await page.locator(`[data-lp-id="${id}"]`).click();
    assert.equal(requests.filter(path => path === '/studio/lp-atlas.webp').length, 1);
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
