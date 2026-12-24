import assert from 'node:assert/strict';
import { chromium, devices, webkit } from 'playwright-core';
import { startPublicPreview } from './preview-public-build.mjs';

function observe() {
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

  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (destination, ...args) {
    if (destination === this.context.destination) {
      const silent = new GainNode(this.context, { gain: 0 });
      connect.call(silent, destination);
      return connect.call(this, silent, ...args);
    }
    return connect.call(this, destination, ...args);
  };
  const receiverNodes = window.receiverNodes = { createGain: [], createBiquadFilter: [], createStereoPanner: [], createMediaElementSource: [] };
  for (const name of Object.keys(receiverNodes)) {
    const create = AudioContext.prototype[name];
    AudioContext.prototype[name] = function (...args) {
      const node = create.apply(this, args);
      receiverNodes[name].push(node);
      return node;
    };
  }
  window.read = () => {
    const [bass, treble] = receiverNodes.createBiquadFilter;
    return [bass.gain.value, treble.gain.value, receiverNodes.createStereoPanner[0].pan.value, receiverNodes.createGain[1].gain.value];
  };
  window.levels = () => {
    const a = window.meter;
    const data = new Float32Array(a.frequencyBinCount);
    a.getFloatFrequencyData(data);
    return [47, 16000].map(f => data[Math.round(f * a.fftSize / a.context.sampleRate)]);
  };
}

// Start before the first hover. Chrome can stall between pointer capture
// and Playwright returning from mouse.down(), before the sweep has started.
function observeApproach() {
  return new Promise(resolve => {
    const frames = [];
    let request;
    function record(time) {
      frames.push(time);
      request = requestAnimationFrame(record);
      if (frames.length === 1) resolve();
    }
    window.endApproach = () => {
      cancelAnimationFrame(request);
      return frames;
    };
    request = requestAnimationFrame(record);
  });
}

async function measureFrames(dial) {
  const frames = dial ? window.endApproach() : [];
  const tasks = [];
  const gpuWork = [];
  const restore = [];
  if (dial) {
    const gl = window.office().gl.getContext();
    for (const key of ['texImage2D', 'texSubImage2D', 'bufferData', 'bufferSubData', 'compileShader', 'linkProgram']) {
      const original = gl[key];
      gl[key] = function (...args) {
        gpuWork.push(key);
        return original.apply(this, args);
      };
      restore.push(() => { gl[key] = original; });
    }
  }
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) tasks.push(entry.duration);
  });
  observer.observe({ type: 'longtask' });
  let request;
  const record = time => {
    frames.push(time);
    request = requestAnimationFrame(record);
  };
  try {
    await new Promise(resolve => requestAnimationFrame(time => { record(time); resolve(); }));
    if (dial) {
      const { x, y, pointerId } = dial;
      const target = document.elementFromPoint(x, y);
      if (!target?.hasPointerCapture(pointerId)) throw new Error('Bass dial did not capture the mouse');
      await new Promise(resolve => {
        let step = 0;
        const timer = setInterval(() => {
          target.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, pointerId, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y - 1.6 * ++step,
          }));
          if (step === 50) {
            clearInterval(timer);
            resolve();
          }
        }, 34);
      });
    } else {
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    await new Promise(resolve => requestAnimationFrame(resolve));
  } finally {
    cancelAnimationFrame(request);
    observer.disconnect();
    for (const reset of restore) reset();
  }
  const gaps = frames.slice(1).map((time, i) => time - frames[i]).sort((a, b) => a - b);
  return { samples: gaps.length, p90: gaps[Math.ceil(gaps.length * .9) - 1], max: gaps.at(-1), tasks, gpuWork };
}

async function check(mode, origin) {
  const phone = mode === 'phone', low = mode === 'low';
  const browser = phone ? await webkit.launch({ headless: true }) : await chromium.launch({
    channel: 'chrome', headless: low || process.env.HEADED !== '1', args: ['--mute-audio', ...(low
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=metal', '--ignore-gpu-blocklist'])],
  });
  try {
    const page = await browser.newPage(phone ? devices['iPhone 15'] : {
      viewport: low ? { width: 815, height: 440 } : { width: 1280, height: 800 }, deviceScaleFactor: low ? 1.25 : 2,
    });
    if (low) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 2 });
    page.on('pageerror', e => console.error(e.message));
    await page.addInitScript(observe);
    const button = name => page.getByRole('button', { name, exact: true });
    const dial = name => page.locator('[data-dial="' + name + '"]');
    const programs = () => page.evaluate(() => window.office().gl.info.programs.map(p => p.id).sort((a, b) => a - b));
    const capture = async name => {
      if (process.env.E) await page.screenshot({ path: process.env.E + '/' + mode + '-' + name + '.jpg' });
    };
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('.studio[data-room-ready=true]').waitFor({ timeout: 90000 });
    await page.locator('.office-poster').waitFor({ state: 'hidden' });
    await page.waitForTimeout(1500);
    console.log(mode, 'renderer', await page.evaluate(() => {
      const gl = window.office().gl.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    }));
    const initial = await programs();
    await button('Inspect vintage stereo').press('Enter');
    await dial('bass').waitFor();
    const originAfterFocus = await page.locator('.studio-scene canvas').first().boundingBox();
    assert.ok(originAfterFocus && Math.abs(originAfterFocus.x) < 1 && Math.abs(originAfterFocus.y) < 1, 'Receiver focus scrolled the office canvas');
    await page.waitForTimeout(2200);
    await capture('focus');
    console.log(mode, 'programs before/focus', initial.length, (await programs()).length, 'calls', await page.evaluate(() => window.office().gl.info.render.calls));
    assert.deepEqual(await programs(), initial);
    assert.equal(await page.evaluate(() => receiverNodes.createMediaElementSource.length), 0);
    if (phone) await button('Play music').tap();
    else await button('Play music').click();
    await page.waitForFunction(() => document.querySelector('audio[data-office-music]')?.currentTime > .4);
    await page.evaluate(() => {
      const ctx = receiverNodes.createGain[1].context;
      const meter = window.meter = ctx.createAnalyser();
      meter.fftSize = 8192;
      meter.smoothingTimeConstant = 0;
      receiverNodes.createGain[1].connect(meter);
    });
    await page.waitForFunction(() => {
      const data = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(data);
      return data.some(x => Math.abs(x) > .00001);
    });
    console.log(mode, 'live media passed');
    await page.evaluate(() => {
      receiverNodes.createMediaElementSource[0].disconnect();
      const ctx = meter.context;
      const input = ctx.createGain();
      input.gain.value = .015;
      input.connect(receiverNodes.createGain[0]);
      for (const frequency of [47, 16000]) {
        const osc = ctx.createOscillator();
        osc.frequency.value = frequency;
        osc.connect(input);
        osc.start();
      }
    });
    const levels = async () => {
      await page.waitForTimeout(450);
      return page.evaluate(() => window.levels());
    };
    const before = await levels();
    assert.deepEqual(await page.evaluate(() => receiverNodes.createBiquadFilter.map(node => [node.type, node.frequency.value])),
      [['lowshelf', 100], ['highshelf', 10000]]);
    const start = await programs();
    assert.deepEqual(start, initial);
    if (phone) {
      await button('Receiver EQ').tap();
      await page.waitForTimeout(1800);
      await dial('loudness').tap();
      await page.waitForFunction(() => read()[0] > 2 && read()[1] > 1);
      await dial('loudness').tap();
      await page.waitForTimeout(1700);
      console.log(mode, 'EQ dial', await dial('bass').boundingBox());
      await capture('eq');
      await page.getByRole('slider', { name: 'Bass', exact: true }).press('Home');
      await page.waitForFunction(() => read()[0] < -9.9);
      await dial('bass').tap();
      await dial('bass').tap();
      await page.waitForFunction(() => Math.abs(read()[0]) < .01);
      for (const name of ['Bass', 'Treble']) await page.getByRole('slider', { name, exact: true }).press('End');
    } else {
      const { x, y, width, height } = await dial('bass').boundingBox();
      const center = { x: x + width / 2, y: y + height / 2 };
      await dial('bass').evaluate(el => {
        el.addEventListener('pointerdown', event => { el.dataset.dragPointer = String(event.pointerId); }, { once: true });
      });
      await page.evaluate(observeApproach);
      await page.mouse.move(center.x, center.y);
      await page.mouse.down();
      const pointerId = Number(await dial('bass').getAttribute('data-drag-pointer'));
      const { samples, p90, max, tasks, gpuWork } = await page.evaluate(measureFrames, { ...center, pointerId });
      // The original sweep samples 34 ms apart. Also exercise many moves
      // in one frame, ending at the same +10 dB value as the sweep.
      const burst = await page.evaluate(async ({ x, y, pointerId }) => {
        const target = document.elementFromPoint(x, y);
        const gain = receiverNodes.createBiquadFilter[0].gain;
        const writes = [];
        const original = gain.setTargetAtTime;
        gain.setTargetAtTime = function (value, ...args) {
          writes.push(value);
          return original.call(this, value, ...args);
        };
        try {
          for (let i = 1; i <= 20; ++i) target.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, pointerId, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y + 75 - i * 5,
          }));
          await new Promise(resolve => requestAnimationFrame(resolve));
          const result = writes.slice();
          target.dispatchEvent(new PointerEvent('pointermove', {
            bubbles: true, pointerId, pointerType: 'mouse', buttons: 1, clientX: x, clientY: y - 80,
          }));
          await new Promise(resolve => requestAnimationFrame(resolve));
          return result;
        } finally {
          gain.setTargetAtTime = original;
        }
      }, { ...center, pointerId });
      await page.mouse.up();
      assert.deepEqual(burst, [3]);
      assert.deepEqual(gpuWork, []);
      console.log(mode, 'hover + drag p90/max', p90, max, 'GPU work', gpuWork, 'burst', burst);
      console.log('drag long tasks', tasks);
      if (samples < 45 || p90 > (low ? 33 : 20) || max > (low ? 100 : 50)) {
        console.log(mode, 'no input, playing', await page.evaluate(measureFrames));
        await page.goto('about:blank');
        console.log(mode, 'no input, blank page', await page.evaluate(measureFrames));
      }
      assert(samples >= 45);
      assert(p90 <= (low ? 33 : 20));
      assert(max <= (low ? 100 : 50));
      await page.waitForFunction(() => read()[0] > 9.9);
      await capture('tip');
      await dial('balance').hover();
      await page.mouse.wheel(0, -80);
      await page.waitForFunction(() => read()[2] > .03);
      await dial('balance').dblclick();
      await page.waitForFunction(() => Math.abs(read()[2]) < .01);
      await dial('volume').hover();
      await page.mouse.wheel(0, -80);
      await page.waitForFunction(() => read()[3] > .37);
      await page.mouse.wheel(0, 80);
      await page.waitForFunction(() => read()[3] < .36);
      await dial('treble').hover();
      await page.mouse.wheel(0, -80);
      await page.waitForFunction(() => read()[1] > .9);
      await dial('treble').dblclick();
      await page.waitForFunction(() => Math.abs(read()[1]) < .01);
      await button('Receiver EQ').click();
      await page.waitForTimeout(1700);
      console.log(mode, 'EQ dial', await dial('bass').boundingBox());
      await capture('eq');
      await page.getByRole('slider', { name: 'Treble', exact: true }).press('End');
    }
    const after = await levels();
    const delta = after.map((x, i) => x - before[i]);
    console.log(mode, 'EQ dB', delta, 'programs', start.length, (await programs()).length);
    assert(delta[0] > 7 && delta[1] > 6);
    assert.deepEqual(await programs(), start);
    await page.getByRole('slider', { name: 'Balance', exact: true }).press('Home');
    await page.getByRole('slider', { name: 'Volume', exact: true }).press('End');
    await page.waitForFunction(() => read()[2] < -.99 && read()[3] > .99);
    await button('Receiver EQ').click();
    await button('Music volume controls').click();
    const volume = page.getByRole('slider', { name: 'Music volume', exact: true });
    assert.equal(await volume.inputValue(), '90');
    await volume.press('ArrowDown');
    await page.waitForFunction(() => read()[3] < .99);
    await volume.press('Escape');
    await button('Pause music').click();
    await button('Play music').click();
    await page.waitForFunction(() => !document.querySelector('audio[data-office-music]').paused && receiverNodes.createGain[0].gain.value > .9);
    assert.deepEqual(await page.evaluate(() => Object.values(receiverNodes).map(list => list.length)), [3, 2, 1, 1]);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.studio[data-room-ready=true]').waitFor({ timeout: 90000 });
    await page.locator('.office-poster').waitFor({ state: 'hidden' });
    await button('Inspect vintage stereo').press('Enter', { timeout: 90000 });
    await button('Receiver EQ').click();
    await page.getByRole('slider', { name: 'Volume', exact: true }).waitFor();
    assert.deepEqual(await page.locator('.receiver-eq input').evaluateAll(els => els.map(e => e.valueAsNumber)), [10, 10, -100, 89]);
    console.log(mode, 'PASS');
  } finally {
    await browser.close();
  }
}

const preview = await startPublicPreview('dist');
try {
  for (const mode of (process.env.MODES ?? 'mac,low,phone').split(',')) await check(mode, preview.origin);
} finally {
  await preview.close();
}
