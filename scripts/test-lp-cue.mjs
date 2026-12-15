import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

function observeCue() {
  const roots = new Set();
  let id = 0;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(), inject: () => ++id,
    onCommitFiberRoot: (_, root) => roots.add(root), onCommitFiberUnmount() {}, checkDCE() {},
  };
  window.office = () => {
    function visit(fiber) {
      if (!fiber) return;
      const state = fiber.memoizedProps?.value?.getState?.();
      if (state?.gl && state.scene && state.camera) return state;
      return visit(fiber.child) || visit(fiber.sibling);
    }
    for (const root of roots) {
      const state = visit(root.current);
      if (state) return state;
    }
  };

  const gains = [];
  const create = AudioContext.prototype.createGain;
  AudioContext.prototype.createGain = function () {
    const gain = create.call(this);
    gains.push(gain);
    return gain;
  };
  addEventListener('click', event => {
    if (!event.target.closest('[aria-label="Play album"]')) return;
    const { scene } = window.office();
    const disc = scene.getObjectByName('AR-XA vinyl');
    const platter = scene.getObjectByName('AR-XA rotating platter');
    const arm = scene.getObjectByName('AR-XA tonearm');
    const start = performance.now();
    const result = window.timeline = { click: 0, early: false, maxBefore: 0 };
    function sample() {
      const ms = Math.round(performance.now() - start);
      const audio = document.querySelector('audio[data-office-music]');
      const gate = gains.at(-2);
      if (disc.position.y !== 99.6) result.flight ??= ms;
      else if (result.flight != null) result.seated ??= ms;
      if (platter.rotation.y !== 0) result.spin ??= ms;
      if (arm.rotation.x < .023) result.lift ??= ms;
      if (arm.rotation.x >= .057999 && arm.rotation.y === -.53) result.landed ??= ms;
      if (audio && gate) {
        if (!result.landed) {
          result.maxBefore = Math.max(result.maxBefore, audio.currentTime);
          if (gate.gain.value > 0 && !audio.paused) result.early = true;
        }
        if (!audio.paused && gate.gain.value > 0 && audio.currentTime > 0 && gate.context.state === 'running') {
          result.output ??= ms;
          if (gate.gain.value >= .999) result.full ??= ms;
        }
      }
      if (!result.full && ms < 15000) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  }, true);
}

const preview = await startPublicPreview('dist');
try {
  for (const phone of [false, true]) {
    const browser = phone ? await webkit.launch() : await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
    try {
      const page = await browser.newPage(phone ? devices['iPhone 15'] : { viewport: { width: 1280, height: 800 } });
      const press = name => {
        const button = page.getByRole('button', { name, exact: true });
        return phone ? button.tap() : button.click();
      };
      page.on('pageerror', e => console.error(e.message));
      await page.addInitScript(observeCue);
      await page.goto(preview.origin + '/?tier=high', { waitUntil: 'domcontentloaded' });
      await page.locator('.studio[data-room-ready="true"]').waitFor({ timeout: 90000 });
      await page.getByRole('button', { name: 'Inspect LP rack' }).press('Enter');
      await page.locator('[data-lp-id="1"]').click();
      await press('Play album');
      try {
        await page.waitForFunction(() => window.timeline?.full || document.querySelector('.stereo-error[role=alert]'), null, { timeout: 16000 });
      } finally {
        console.log(phone ? 'iPhone WebKit' : 'Chrome', await page.evaluate(() => window.timeline));
      }
      const t = await page.evaluate(() => window.timeline);
      assert(t.flight < t.seated && t.seated <= t.spin && t.spin < t.lift && t.lift < t.landed);
      assert(!t.early && t.maxBefore < .1 && t.output >= t.landed && t.full > t.output);
      const audio = page.locator('audio[data-office-music]');
      await press('Pause music');
      const paused = await audio.evaluate(a => a.currentTime);
      await press('Play music');
      await page.waitForFunction(offset => document.querySelector('audio[data-office-music]').currentTime > offset + .2, paused);
      await press('Next track');
      await press('Next track');
      await press('Pause music');
      await page.waitForFunction(() => document.querySelector('audio[data-office-music]').paused);
      await press('Play music');
      await page.waitForFunction(() => {
        const a = document.querySelector('audio[data-office-music]');
        return a.currentSrc.includes('radiohead') && a.currentTime > .2;
      });
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      await page.route('**/audio/asoto-union-*.m4a', async route => {
        await pending;
        await route.continue();
      });
      await audio.evaluate(a => { a.currentTime = a.duration - .15; });
      try {
        await page.getByText('Loading music…', { exact: true }).waitFor();
        const waiting = await page.evaluate(async () => {
          const scene = window.office().scene;
          const platter = scene.getObjectByName('AR-XA rotating platter');
          const before = platter.rotation.y;
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return scene.getObjectByName('AR-XA tonearm').rotation.x >= .057999
            && platter.rotation.y !== before && document.querySelector('audio[data-office-music]').currentTime === 0;
        });
        assert(waiting);
      } finally {
        release();
      }
      await page.waitForFunction(() => document.querySelector('[aria-label="Choose track"]').value === '3'
        && document.querySelector('audio[data-office-music]').currentTime > .2);
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
      assert(await audio.evaluate(a => a.paused));
    } finally {
      await browser.close();
    }
  }
} finally {
  await preview.close();
}
