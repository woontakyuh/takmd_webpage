import assert from 'node:assert/strict';
import { join } from 'node:path';

export async function checkOfficeStereo(page, evidence, touch = false) {
  const button = name => page.getByRole('button', { name, exact: true });
  const press = name => touch ? button(name).tap() : button(name).click();
  const audio = page.locator('audio[data-office-music="true"]');
  const playing = track => page.waitForFunction(track => {
    const a = document.querySelector('audio[data-office-music="true"]');
    return a && !a.paused && a.currentTime > .2 && a.currentSrc.includes(track);
  }, track, { timeout: 30000 });
  assert.equal(await audio.count(), 0);
  await button('Inspect vintage stereo').press('Enter');
  await button('Close stereo').waitFor();
  const tracks = page.getByRole('combobox', { name: 'Choose track' });
  assert.equal(await tracks.locator('option').count(), 27);
  await page.screenshot({ path: join(evidence, 'stereo-focus.png') });
  const bounds = await button('Play music').boundingBox();
  assert.ok(bounds.width >= 44 && bounds.height >= 44);
  await press('Play music');
  await playing('two-ton-shoe');
  await press('Next track');
  await playing('giriboy');
  await press('Previous track');
  await playing('two-ton-shoe');
  await tracks.selectOption('2');
  await playing('radiohead');
  await press('Music volume controls');
  const slider = page.getByRole('slider', { name: 'Music volume' });
  await slider.press('ArrowUp');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Music volume"]')?.value === '33');
  assert.equal(await slider.inputValue(), '33');
  await slider.press('Escape');
  await press('Pause music');
  await page.waitForFunction(() => document.querySelector('audio[data-office-music="true"]')?.paused);
  const paused = await audio.evaluate(a => a.currentTime);
  await page.waitForTimeout(450);
  assert.ok(Math.abs(await audio.evaluate(a => a.currentTime) - paused) < .015);
  await press('Play music');
  await page.waitForFunction(t => document.querySelector('audio[data-office-music="true"]')?.currentTime > t + .2, paused);
  await page.screenshot({ path: join(evidence, 'stereo-playing.png') });
  await press('Close stereo');
  await button('Inspect vintage stereo').waitFor({ state: 'attached' });
  await playing('radiohead');
  if (touch) await press('Pause music');
}
