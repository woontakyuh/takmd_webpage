// node scripts/test-lp-swap.mjs dist .omo/evidence/lp-swap [desktop|low|phone]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const out = process.argv[3] ?? '.omo/evidence/lp-swap';
await mkdir(out, { recursive: true });
const preview = await startPublicPreview(process.argv[2] ?? 'dist', 4396);

// Test the real two media inputs and Fisher chain with non-musical rumble.
function noise() {
  const rate = 22050, frames = rate * 35;
  const data = Buffer.alloc(44 + frames * 2);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  let seed = 137, level = 0;
  for (let i = 0; i < frames; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    level += .03 * (seed / 2 ** 32 - .5 - level);
    data.writeInt16LE(Math.round(level * 60000), 44 + 2 * i);
  }
  return data;
}

function observeTransport() {
  const hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__, commit = hook.onCommitFiberRoot;
  const inputs = new Map();
  const create = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function(audio) {
    const source = create.call(this, audio), connect = source.connect;
    source.connect = function(node, ...args) {
      inputs.set(audio, node.gain);
      return connect.call(this, node, ...args);
    };
    return source;
  };
  const commits = window.commits = [];
  hook.onCommitFiberRoot = (id, root, ...args) => {
    commit(id, root, ...args);
    function find(f) {
      return f && (f.memoizedProps?.player?.cue ? f.memoizedProps.player : find(f.child) || find(f.sibling));
    }
    const player = find(root.current);
    if (!player) return;
    Object.assign(window, { transport:player });
    const { index, status, cue } = player;
    const prev = commits.at(-1);
    if (prev?.id !== cue.id || prev.status !== status) commits.push({ t: performance.now(), id: cue.id, index, status });
  };
  window.watchDeck = () => {
    const { scene, gl, camera } = office(), render = gl.render;
    const discs = Array.from({length:10}, (_, i) => scene.getObjectByName('AR-XA vinyl' + (i ? ' ' + (i+1) : '')));
    const arm = scene.getObjectByName('AR-XA tonearm');
    const rack = scene.getObjectByName('LP sleeves');
    const ctx = gl.getContext();
    window.rows = [];
    window.raf = [];
    window.uploads = [];
    for (const key of ['texImage2D', 'texSubImage2D']) {
      const original = ctx[key];
      ctx[key] = function(...args) {
        const source = args.at(-1);
        uploads.push({ t: performance.now(), key, width: source?.width, height: source?.height });
        return original.apply(this, args);
      };
    }
    function tick(t) { raf.push(t); requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
    const programs = () => gl.info.programs.map(p => p.id).sort((a,b) => a-b).join(',');
    window.programs = programs;
    gl.render = function(s,c,...args) {
      if (s === scene && c === camera) {
        const { status, index, cue } = transport;
        const { id, phase, album, travel, speed, target } = cue;
        const audio = document.querySelector('audio[data-office-music]');
        let incoming = 0, outgoing = 0;
        inputs.forEach((gain, element) => {
          if (audio === element) incoming = gain.value;
          else outgoing = gain.value;
        });
        const moving = discs.filter(m => m.scale.x > 0);
        const disc = moving[0];
        let slotError = 0;
        if (phase === 'shelved') discs.forEach((m,i) => {
          const matrix = rack.instanceMatrix.array;
          const x = Math.round(matrix[i * 16 + 12] * 10000) / 10 - 250;
          slotError = Math.max(slotError, Math.hypot(m.position.x - x, m.position.y + 185.5, m.position.z));
        });
        rows.push({ t: performance.now(), frame: raf.at(-1), id, phase, album, target, status, index, travel, speed,
          arm:[arm.rotation.x,arm.rotation.y], incoming, outgoing, sources:inputs.size,
          media:audio?.currentTime, ready:audio?.readyState, count:moving.length,
          seated:moving.filter(m=>m.position.y===99.6 && m.position.z===0).length,
          xyz:disc?.position.toArray(), slotError, programs:programs() });
      }
      return render.call(this,s,c,...args);
    };
  };
}

function stats(samples) {
  const sorted = samples.slice(1).map((t,i) => t-samples[i]).sort((a,b)=>a-b);
  return { n: sorted.length, p50: sorted[Math.ceil(.5*sorted.length)-1], p90: sorted[Math.ceil(.9*sorted.length)-1], max: sorted.at(-1) };
}

async function exercise(mode) {
  const phone = mode === 'phone', low = mode === 'low';
  const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio', ...(low
    ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] : ['--use-angle=metal','--ignore-gpu-blocklist'])] });
  const page = await browser.newPage(phone ? devices['iPhone 15'] : {
    viewport: low ? {width:815,height:440} : {width:1280,height:800}, deviceScaleFactor:low ? 1.25 : 1,
  });
  const errors = [], results = [];
  const wav = noise();
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/audio/**', r => r.fulfill({contentType:'audio/wav',body:wav}));
  await page.route('**/api/visits*', r => r.fulfill({status:204}));
  await page.addInitScript(observeScene);
  await page.addInitScript(observeTransport);
  if (low) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate',{rate:2});
  const button = name => page.getByRole('button',{name,exact:true});
  const press = name => phone ? button(name).tap() : button(name).click();
  const wait = phase => page.waitForFunction(phase => transport.cue.phase === phase,phase,{ timeout:12000 });
  const playing = async (id=1) => {
    await page.waitForFunction(id => transport.cue.id >= id && transport.cue.phase === 'contact' && transport.status === 'playing',id,{timeout:15000});
    await page.waitForTimeout(350);
  };
  const start = () => page.evaluate(() => ({id:transport.cue.id+1,programs:programs(),t:performance.now()}));
  async function check(name, before, expected, target, retarget = false) {
    await playing(before.id);
    const result = await page.evaluate(({id,t}) => ({
      frames: rows.filter(r => r.id>=id), states: commits.filter(r => r.id>=id),
      ticks:raf.filter(v=>v>=t), uploads:uploads.filter(u=>u.t>=t), programs:programs(),
    }),before);
    const { frames, states, ticks } = result;
    const phases = frames.map(r=>r.phase).filter((v,i,a)=>!i||a[i-1]!==v);
    const contact = frames.find(r=>r.phase==='contact');
    const timing = {raf:stats(ticks), render:stats(frames.map(r=>r.t)), renderRaf:stats(frames.map(r=>r.frame))};
    const moving = frames.slice(0,frames.indexOf(contact)+1);
    timing.mechanical = stats(moving.map(r=>r.t));
    const full = frames.findIndex(r=>r.phase==='contact' && r.incoming>=.999);
    assert.ok(full>0, 'new input did not finish its fade');
    timing.swap = stats(frames.slice(0,full+1).map(r=>r.t));
    const summary = {name, phases, ms:contact?.t-before.t, target, timing, uploads:result.uploads.length};
    results.push({...summary,...result});
    console.log(mode, name, phases.join(' '), Math.round(summary.ms), timing, 'uploads', summary.uploads);
    assert.deepEqual(phases,expected,name);
    const playback = states.map(s=>s.status).filter((v,i,a)=>!i||a[i-1]!==v);
    assert.deepEqual(playback, [...(expected.includes('fade') ? ['fading'] : []),'cueing','needle-down','playing']);
    // The room flip clock refreshes its two 512x400 digit faces every second.
    assert.deepEqual(result.uploads.filter(u=>u.width!==512||u.height!==400), []);
    assert.equal(frames.at(-1).album,target);
    assert.ok(frames.some(r=>r.phase==='contact' && r.incoming>0 && r.incoming<1));
    if (name==='playing') {
      assert.ok(frames.some(r=>r.phase==='fade' && r.ready>=2 && r.incoming===0));
      assert.ok(frames.every(r=>r.phase!=='fade' || r.album===1));
    }
    assert.equal(frames.at(-1).seated,1);
    assert.ok(frames.at(-1).incoming>.99);
    assert.ok(frames.every(r=>r.count<=1 && r.seated<=1 && r.sources<=2));
    assert.ok(frames.every(r=>r.phase==='contact' || r.incoming===0));
    assert.ok(frames.every(r=>r.phase==='fade' || r.outgoing===0));
    assert.ok(frames.every(r=>r.phase!=='contact'||(r.arm[0]>=.05799&&r.arm[1]===-.53&&r.seated===1)));
    assert.ok(frames.every(r=>r.slotError===0));
    assert.ok(frames.every(r=>r.programs===before.programs));
    assert.equal(result.programs,before.programs);
    if (retarget) assert.ok(frames.every(r=>r.phase!=='contact'||r.album===target));
    if (expected.includes('fade')) {
      assert.ok(frames.some(r=>r.phase==='fade'&&r.outgoing>0&&r.outgoing<1));
      assert.ok(frames.every(r=>!['return','fetch'].includes(r.phase)||(!r.speed&&r.arm[1]===0)));
    }
    if (low && name==='playing') {
      for (const span of [timing.raf, timing.mechanical, timing.swap]) {
        assert.ok(span.max<=100 && span.p90<=33, JSON.stringify(timing));
      }
    }
  }
  const incoming = ['fetch','spin','swing','lower','contact'];
  const swap = ['fade','lift','park','brake','return','shelved',...incoming];
  try {
    await page.goto(preview.origin + (low ? '/' : '/?tier='+(phone?'low':'high')));
    await page.waitForFunction(()=>'transport' in window && window.office()?.controls && document.querySelector('.studio[data-room-ready=true]'),null,{timeout:90000});
    if (low) await page.waitForFunction(()=>performance.getEntriesByName('han-detail-complete').length,null,{timeout:90000});
    await page.waitForTimeout(1700);
    await button('Inspect LP rack').evaluate(b=>{ if (b instanceof HTMLElement) b.click(); });
    await page.locator('[data-lp-id="1"]').click();
    await press('Play album');
    await playing();
    await page.waitForTimeout(900);
    await page.evaluate(()=>watchDeck());
    const before = await start();
    await press('Next track');
    await check('playing',before,swap,2);
    if (low || phone) return;
    const third = await start();
    await press('Next track');
    await page.waitForFunction(()=>transport.cue.phase==='fetch' && transport.cue.travel>.28);
    await button('Next track').evaluate(b=>{ if (b instanceof HTMLElement) b.click(); });
    await check('retarget',third,[...swap.slice(0,7),'return','shelved',...incoming],4,true);
    await press('Pause music');
    await wait('idle');
    const paused = await start();
    await press('Next track');
    await check('paused',paused,['return','shelved',...incoming],5);
    await press('Browse LPs');
    await page.locator('[data-lp-id="5"][data-playing]').waitFor();
    assert.equal(await page.locator('[data-lp-id][data-playing]').count(),1);
    await page.locator('[data-lp-id="5"]').click();
    await press('Pause album');
    await wait('idle');
    const same = await start();
    await press('Play album');
    await check('same',same,['spin','swing','lower','contact'],5);
    await press('Pause music');
    await wait('idle');
    const cueing = await start();
    await press('Play music');
    await page.waitForFunction(()=>transport.cue.phase==='swing' && transport.cue.arm>.25);
    await button('Next track').evaluate(b=>{ if (b instanceof HTMLElement) b.click(); });
    await check('cueing',cueing,['spin','swing','park','brake','return','shelved',...incoming],6,true);

    // A delayed source may finish loading after a later selection. Its
    // original contact callback must never open the gate or replace the title.
    let release;
    const held = new Promise(resolve=>{ release=resolve; });
    await page.route('**/audio/collection/album-07-track-03.m4a',async route=>{
      await held;
      await route.fallback();
    });
    let delayed;
    try {
      await press('Next track');
      await page.waitForFunction(()=>transport.status==='needle-down' && transport.cue.album===7);
      assert.equal(await page.evaluate(()=>rows.at(-1).incoming),0);
      delayed = await start();
      await page.getByRole('combobox',{name:'Choose track'}).selectOption('8');
    } finally { release(); }
    await check('needle-down',delayed,swap.slice(1),8,true);
  } finally {
    await writeFile(out+'/'+mode+'.json',JSON.stringify({mode,errors,results},null,2));
    await browser.close();
    assert.deepEqual(errors,[]);
  }
}

try {
  for (const mode of process.argv[4] ? [process.argv[4]] : ['desktop','phone','low']) await exercise(mode);
} finally { await preview.close(); }
