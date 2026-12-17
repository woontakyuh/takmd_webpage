import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';

const base = process.env.OFFICE_TEST_URL ?? 'http://127.0.0.1:4391/';
const evidence = process.env.OFFICE_TEST_EVIDENCE ?? '.omo/evidence/academic-release';
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal'] });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(observeScene);
  const talkRequests = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/studio/talks/')) talkRequests.push(path);
  });
  page.on('pageerror', error => errors.push(error.message));
  const waitForCamera = () => page.waitForTimeout(1800);
  const ready = () => page.locator('.studio[data-room-ready="true"]').waitFor({ timeout: 120000 });
  const menu = page.locator('.office-guided button');
  await page.goto(base);
  await ready(); await waitForCamera();
  assert.equal(await page.locator('.studio').getAttribute('data-guided'), '1');
  assert.deepEqual(await menu.allTextContents(), ['Overview', 'Front', 'CV', 'Talks', 'Research', 'UBE & Teaching']);
  await page.screenshot({ path: `${evidence}/front.png` });
  await menu.nth(2).click(); await waitForCamera();
  assert.equal(await page.locator('.studio').getAttribute('data-selected'), 'ai');
  assert(await menu.last().isVisible());
  await page.screenshot({ path: `${evidence}/cv.png` });
  const firstThumb = await page.evaluate(() => performance.getEntriesByType('resource')
    .find(r => r.name.includes('/studio/talks/'))?.name);
  assert.ok(firstThumb && /\/thumb-0001\.webp$/.test(firstThumb), 'Idle TV uses the first thumbnail');
  assert.deepEqual(talkRequests, [new URL(firstThumb).pathname], 'Only the featured thumbnail can load before opening');
  await menu.nth(3).click();
  await page.locator('.tv-screen-reader[data-active="true"]').waitFor(); await waitForCamera();
  await page.locator('.tv-screen-reader .tv-screen-image img').first().evaluate(image => image.decode());
  assert(talkRequests.some(p => p !== new URL(firstThumb).pathname), 'The TV should load the featured lecture when opened');
  await page.screenshot({ path: `${evidence}/talks.png` });
  await page.keyboard.press('Escape'); await waitForCamera();
  assert.equal(await page.locator('.studio').getAttribute('data-guided'), '1');
  assert.equal(await page.locator('.studio').getAttribute('data-selected'), null);
  await page.goto(new URL('?exhibit=research&stage=approach', base).href);
  await ready(); await waitForCamera();
  // The level camera frames the closed book below the horizon. Click its
  // projected cover, checking that its centre is inside the viewport.
  const folio = await page.evaluate(() => {
    const { camera, scene } = window.office();
    const cover = scene.getObjectByName('Folio hinged front cover');
    const center = cover.localToWorld(camera.position.clone().set(.5, .01, 0)).project(camera);
    return { x: (1 + center.x) * innerWidth / 2, y: (1 - center.y) * innerHeight / 2 };
  });
  assert(folio.x > 50 && folio.x < 1390 && folio.y > 50 && folio.y < 850, 'Folio click target must be on screen');
  await page.mouse.click(folio.x, folio.y);
  await page.locator('.research-book-index').waitFor();
  await page.locator('.research-book-preview img').evaluate(image => image.decode());
  const layout = await page.evaluate(() => {
    const surface = document.querySelector('.research-book-surface');
    const r = surface.getBoundingClientRect();
    return { inBook: !!surface.closest('.studio') && !surface.closest('[style*="matrix3d"]'), dialog: !!document.querySelector('dialog[open]'), image: document.querySelector('.research-book-preview img').naturalWidth, rect: r.toJSON(), categories: [...document.querySelectorAll('.research-book-category')].map(e => e.textContent), dropdowns: document.querySelectorAll('.research-book-index select').length };
  });
  assert(layout.inBook && !layout.dialog && layout.image > 0);
  assert.equal(layout.dropdowns, 0);
  assert.equal(layout.categories.length, 31);
  assert(layout.rect.x > 0 && layout.rect.y > 0 && layout.rect.bottom < 900);
  await page.screenshot({ path: `${evidence}/research.png` });
  const activeFolio = page.locator('.research-book-surface[data-turning="false"]')
    .locator('.research-book-pages > .research-book-detail > .research-folio:not([data-exiting])[data-active-paper]');
  const first = await activeFolio.getAttribute('data-active-paper');
  assert(first);
  await page.locator('.research-book-next').click();
  // The resting state also exists during image decode. Require the destination page too.
  await activeFolio.getByRole('status', { name: 'Paper 2 of 31', exact: true }).waitFor();
  assert.notEqual(await activeFolio.getAttribute('data-active-paper'), first);
  await page.screenshot({ path: `${evidence}/research-next.png` });
  const selectFilter = async (group, index) => {
    const selector = `.research-book-${group} button:nth-child(${index + 1})`;
    await page.locator(selector).click();
    await page.locator(`${selector}[aria-pressed="true"]`).waitFor();
  };
  await selectFilter('topics', 2);
  await selectFilter('authors', 3);
  assert.equal(await page.locator('.research-book-count strong').textContent(), '4');
  await selectFilter('topics', 1);
  await selectFilter('authors', 1);
  assert.equal(await page.locator('.research-book-topics button[aria-pressed="true"]').count(), 2);
  assert.equal(await page.locator('.research-book-authors button[aria-pressed="true"]').count(), 2);
  await selectFilter('topics', 0);
  await selectFilter('authors', 0);
  assert.equal(await page.locator('.research-book-count strong').textContent(), '31');
  await page.keyboard.press('Escape');
  await page.locator('.research-book-surface').waitFor({ state: 'detached' });
  await page.goto(base); await ready(); await waitForCamera();
  await menu.last().click(); await waitForCamera();
  await page.screenshot({ path: `${evidence}/teaching.png` });
  await page.goto(new URL('?exhibit=education&detail=%2Fworkshops%2Fcadaver', base).href);
  await ready();
  await page.locator('.tv-teaching').waitFor(); await waitForCamera();
  assert.equal(await page.locator('.tv-teaching nav button').count(), 4);
  await page.locator('.tv-teaching nav button').nth(1).click(); await waitForCamera();
  assert.equal(await page.locator('.tv-teaching nav button').nth(1).getAttribute('aria-pressed'), 'true');
  await page.screenshot({ path: `${evidence}/teaching-content.png` });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base); await ready(); await waitForCamera();
  assert.equal(await page.locator('.studio').getAttribute('data-guided'), '1');
  await menu.nth(2).click(); await waitForCamera();
  assert(await menu.last().isVisible());
  await page.screenshot({ path: `${evidence}/mobile-cv.png` });
  assert.deepEqual(errors, []);
  console.log('PASS: Front default, six menu destinations, CV menu, Talks escape, desk book and original page, categories, filtered page turns, multi-selection/reset, teaching switch, mobile entry/CV, no runtime exceptions.');
} finally { await browser.close(); }
