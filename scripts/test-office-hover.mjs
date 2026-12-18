// node scripts/test-office-hover.mjs [public build] [evidence directory] [port]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { observeScene } from './office-test-scene.mjs';
import { startPublicPreview } from './preview-public-build.mjs';

const out = process.argv[3] ?? '.omo/evidence/hover-lane';
await mkdir(out, { recursive: true });
const server = await startPublicPreview(process.argv[2] ?? 'dist', Number(process.argv[4] ?? 4397));
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: {width: 1280, height: 800}, timezoneId: 'Asia/Seoul' });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.route('**/api/visits*', r => r.fulfill({ status: 204 }));
await page.addInitScript(observeScene);
const capture = name => page.screenshot({ path: out + '/' + name + '.png' });
const report = { errors, sweeps: [], panels: [] };
const save = () => writeFile(out + '/sweep.json', JSON.stringify(report, null, 2));
const seats = ['Sit sofa', 'Guest armchair', 'Spirits cabinet', 'Spirit bottles', 'Smoked glass doors', 'Wine rack'];

// Independently enumerate tap handlers. Exercise the registered R3F callbacks even
// for tiny/occluded targets, then inspect the actual low-tier draw materials.
async function sweep(mode) {
  // Idle detail replaces the blank board after the approach. Start the
  // identity assertion only when the photographic cover/page is present.
  if (!['front', 'Spirits', 'Wine'].includes(mode)) {
    const id = mode.includes('CSRS') ? 'csrs' : mode.includes('Sanchaekgire') ? 'woodpecker' : 'rhoton';
    const name = (mode.endsWith('cover') ? 'book-cover-' : 'book-right-page-') + id;
    await page.waitForFunction(n => !!office().scene.getObjectByName(n), name);
    await page.waitForTimeout(500);
  }
  const result = await page.evaluate(async mode => {
    const { gl, scene, internal, invalidate, raycaster, camera } = office();
    const canvas = gl.domElement;
    const programs = () => gl.info.programs.map(p => p.id).sort((a, b) => a - b).join(',');
    const lights = () => {
      const list = [];
      scene.traverse(o => { if (o.isLight) list.push([o.id, o.visible]); });
      return JSON.stringify(list);
    };
    const programsBefore = programs(), lightsBefore = lights();
    const ctx = gl.getContext(), link = ctx.linkProgram, compile = ctx.compileShader;
    let links = 0, compiles = 0;
    ctx.compileShader = function(...args) { compiles++; return compile.apply(this, args); };
    ctx.linkProgram = function(...args) { links++; return link.apply(this, args); };
    const handlers = o => o.__r3f.handlers;
    const pick = o => handlers(o).onClick || handlers(o).onPointerUp;
    const pages = o => /^(hinged-front-cover|book-next-)/.test(o.name);
    const rack = mode === 'Spirits' ? 'Spirit bottles' : mode === 'Wine' ? 'Wine rack' : null;
    const objects = [...internal.interaction].filter(o => rack ? o.name === rack : mode === 'front' || pages(o));
    const actions = objects.filter(pick);
    const extra = objects.filter(o => !pick(o) && (handlers(o).onPointerOver || handlers(o).onPointerEnter)).map(o => o.name);
    const rows = [];
    // Sample complete draws in all three states. A stationary software frame
    // can otherwise contain just the animated layer over a cached room.
    const prior = scene.userData.animating;
    scene.userData.animating = true;
    const render = gl.render;
    function materials(o) {
      const list = [];
      o.traverseVisible(m => {
        if (m.isMesh) for (const f of [m.material].flat()) {
          if (f.visible && f.colorWrite) list.push([m.id, f.id, f.color?.toArray(), f.emissive?.toArray(), f.emissiveIntensity, f.opacity]);
        }
      });
      return list;
    }
    function frame(o) {
      return new Promise(resolve => {
        gl.render = function(...args) {
          if (args[0] !== scene) return render.apply(this, args);
          gl.render = render;
          const list = materials(o);
          render.apply(this, args);
          resolve(list);
        };
        invalidate();
      });
    }
    try {
      for (const o of actions) {
        const h = handlers(o);
        const name = o.name === 'hinged-front-cover' ? o.name + '/' + o.parent.name : o.name;
        const event = { ray: raycaster.ray, camera, distance: 0, eventObject: o, object: o, stopPropagation() {}, buttons: 0, pointerType: 'mouse' };
        const cursor = () => getComputedStyle(canvas).cursor === 'pointer';
        h.onPointerOver?.({...event, pointerType:'touch'});
        const touch = cursor();
        h.onPointerOut?.(event);
        h.onPointerMove?.({...event, pointerType:'pen'});
        const pen = cursor();
        h.onPointerOut?.(event);
        h.onPointerMove?.({...event, buttons:1});
        const drag = cursor();
        h.onPointerOut?.(event);
        const before = await frame(o);
        h.onPointerOver?.(event);
        h.onPointerMove?.(event);
        const during = await frame(o);
        const pointer = cursor();
        h.onPointerOut?.(event);
        const after = await frame(o);
        const identity = arr => JSON.stringify(arr.map(x => x.slice(0,2)));
        const changed = during.filter((v,i) => JSON.stringify(v) !== JSON.stringify(before[i])).length;
        rows.push({ name, pointer, touch, pen, drag, stuck: cursor(), changed, meshes: before.length,
          stable: identity(before) === identity(during) && identity(before) === identity(after),
          programsStable: programs() === programsBefore, lightsStable: lights() === lightsBefore });
      }
    } finally { scene.userData.animating = prior; gl.render = render; ctx.linkProgram = link; ctx.compileShader = compile; }
    return { mode, clicks: actions.length, hovers: rows.filter(r => r.pointer && r.changed).length,
      programsBefore, programsAfter: programs(), links, compiles, extra, rows };
  }, mode);
  report.sweeps.push(result);
  await save();
  console.log(mode, result.clicks, result.hovers, 'links', result.links, 'extra', result.extra,
    result.rows.filter(r => !r.pointer || !r.changed || !r.stable || !r.programsStable || !r.lightsStable));
}

async function panel(mode) {
  const rows = await page.evaluate(() => {
    const targets = document.querySelectorAll(':is(.studio,.slide-viewer,.tv-teaching-expanded,.room-photo-viewer,.office-music-portal) :is(button:enabled, a[href], input:enabled, select:enabled, summary, [data-dial], [role=slider], [data-engage])');
    return Array.from(targets).filter(o => !o.closest('[inert],.office-secret-trigger,.whisky-lecture-trigger,[aria-disabled=true]') && o.getClientRects().length && getComputedStyle(o).pointerEvents !== 'none'
      && o.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(o => {
      const name = o.dataset.dial || o.getAttribute('aria-label') || o.title || o.innerText?.trim().slice(0,60) || o.className;
      const send = (type, pointerType) => o.dispatchEvent(new PointerEvent(type, {bubbles:true, pointerType}));
      send('pointerover','touch');
      const touch = o.hasAttribute('data-office-hover');
      send('pointerout','touch');
      send('pointerover','mouse');
      const s = getComputedStyle(o);
      const pointer = s.cursor === 'pointer', accent = o.hasAttribute('data-office-hover') && (s.filter !== 'none' || s.outlineStyle !== 'none');
      send('pointerout','mouse');
      return { name, pointer, accent, touch, track:o.dataset.track, stuck:o.hasAttribute('data-office-hover') };
    });
  });
  report.panels.push({ mode, rows });
  console.log(mode, rows.length, rows.filter(r => !r.pointer || !r.accent || r.touch || r.stuck));
  await save();
}

try {
  await page.goto(server.origin);
  await page.waitForFunction(() => window.office()?.controls && performance.getEntriesByName('han-detail-complete').length, null, { timeout: 90000 });
  await page.waitForTimeout(3500);
  await capture('front');
  await sweep('front');
  report.mouse = [];
  const frontPose = await page.evaluate(() => {
    const { camera, controls } = office();
    return [camera.position.toArray(), controls.target.toArray()];
  });
  const look = async (eye, target) => {
    await page.evaluate(([eye, target]) => {
      const { camera, controls, invalidate } = office();
      camera.position.fromArray(eye);
      controls.target.fromArray(target);
      controls.update();
      invalidate(.5);
    }, [eye, target]);
    await page.waitForTimeout(800);
  };
  const drinksBay = await page.evaluate(() => office().scene.getObjectByName('Book spirits').position.x);
  for (const [name,x,y,expected,seat] of [
    ['floor',220,710,false], ['window',210,368,true], ['lamp-left',80,347,true], ['lamp-right',578,355,true],
    ['monitor',468,450,true],
    ['chair',381,450,false], ['sofa',608,592,true,seats[0]],
    ['guest-chair',956,595,true,seats[1]],
    ['spirits',640,400,true,seats[2]], ['bottles',640,400,true,seats[3]], ['guitar',815,495,true,'Approach Fender Stratocaster'],
    ['amp',478,536,true,'Approach Fender amplifier'],
  ]) {
    if (name === 'spirits') await look([-.29,1.65,drinksBay], [-2.48,1.65,drinksBay]);
    if (name === 'bottles') await look([-.29,1.39,drinksBay+.048], [-2.48,1.39,drinksBay+.048]);
    if (name === 'guitar') await look([.51,1.32,2.18], [2.41,.54,2.18]);
    await page.mouse.move(x,y);
    await page.waitForTimeout(400);
    const pointer = await page.evaluate(() => getComputedStyle(office().gl.domElement).cursor === 'pointer');
    // Both chairs sit in front of other interactive surfaces. A pointer over
    // the window behind a seat must not count as a successful seat hover.
    const hit = seat && await page.evaluate(() => {
      const { camera, internal, pointer, raycaster } = office();
      const ray = new raycaster.constructor();
      ray.setFromCamera(pointer, camera);
      const targets = internal.interaction.filter(o => o.__r3f.handlers.onPointerOver);
      let owner = ray.intersectObjects(targets, true)[0]?.object;
      while (owner && !targets.includes(owner)) owner = owner.parent;
      return owner?.name ?? null;
    });
    report.mouse.push({name, x, y, expected, pointer, seat, hit});
    console.log(name, pointer);
    if (expected) await capture(name);
  }
  await look(...frontPose);
  await page.mouse.click(956,595);
  await page.waitForSelector('.studio[data-seat=eames]');
  const controls = page.getByRole('group', { name: 'Swivel chair' });
  const shadow = await controls.evaluate(node => getComputedStyle(node).boxShadow);
  assert.equal(shadow, 'none', 'SwiftShader must not rasterize a blurred shadow on first seating');
  await page.waitForFunction(() => office().scene.getObjectByName('Eames swivel').rotation.y < -2.4434);
  await panel('Eames');
  const chips = report.panels.at(-1).rows.filter(row => ['Face the room', 'Face the river'].includes(row.name));
  assert.equal(chips.length, 2);
  report.swivel = { clicks: chips.length, hovers: chips.filter(row => row.pointer && row.accent).length };
  assert.equal(report.swivel.clicks, report.swivel.hovers);
  await capture('swivel');
  await page.getByRole('button', { name: 'Stand up' }).click();
  await page.waitForFunction(() => !document.querySelector('.studio[data-inspecting]'));
  await page.waitForTimeout(2200);

  await look([-.29,1.39,drinksBay+.048], [-2.48,1.39,drinksBay+.048]);
  await page.mouse.click(640,400);
  for (const section of ['Spirits', 'Wine']) {
    if (section === 'Wine') await page.locator('.cellar-switch').click();
    await page.getByRole('dialog', { name: section }).waitFor();
    await page.mouse.move(0,0);
    await page.waitForTimeout(650);
    await panel(section);
    await sweep(section);
    assert.equal(report.sweeps.at(-1).clicks, 1);
  }
  await page.getByRole('button', { name: 'Close cabinet' }).click();
  await page.waitForFunction(() => !document.querySelector('.studio[data-inspecting]'));
  await page.waitForTimeout(2200);
  await look(...frontPose);
  // A disabled highlight alone does not prevent Fiber from raycasting
  // every hover target. Count the picks around a real orbit and its release.
  await page.mouse.move(608,592);
  await page.mouse.down();
  await page.evaluate(() => {
    const { camera, raycaster } = office();
    const intersect = raycaster.intersectObject;
    const eye = camera.position.clone();
    let rays = 0;
    raycaster.intersectObject = function (...args) {
      rays++;
      return intersect.apply(this, args);
    };
    window.orbitPicks = () => [rays, camera.position.distanceTo(eye)];
    window.restorePicking = () => { raycaster.intersectObject = intersect; };
  });
  await page.mouse.move(676,604,{steps:12});
  await page.waitForTimeout(220);
  const [dragRays, displacement] = await page.evaluate(() => window.orbitPicks());
  await page.mouse.up();
  const [releaseRays] = await page.evaluate(() => window.orbitPicks());
  await page.mouse.move(668,600);
  const [hoverRays] = await page.evaluate(() => {
    const counts = window.orbitPicks();
    window.restorePicking();
    return counts;
  });
  report.orbit = { dragRays, displacement, releaseRays, hoverRays };
  await save();
  assert(displacement > .01, 'Camera must actually turn during the drag');
  assert.equal(dragRays, 0);
  assert(releaseRays > 0 && hoverRays > releaseRays, 'Release and hover still pick');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.studio[data-inspecting]').count(), 0, 'Orbit must not activate the sofa');
  await page.mouse.move(0,0);
  await panel('front');
  await page.locator('.office-help-toggle').click();
  await page.getByRole('button', { name: 'Sheer shades', exact: true }).click();
  const keypad = page.getByRole('dialog', { name: 'Sheer shades' });
  await keypad.waitFor();
  await panel('Sheer shades');
  const programIds = () => page.evaluate(() => office().gl.info.programs.map(p => p.id).sort((a, b) => a - b));
  const initialPrograms = await programIds();
  assert.equal(await keypad.getByRole('button', { name: 'Stack aside' }).getAttribute('aria-pressed'), 'true');
  for (const [name, angle] of [['Open 75°', 75], ['Close vanes', 0], ['Stack aside', 90]]) {
    assert(report.panels.at(-1).rows.some(row => row.name === name), name);
    const key = keypad.getByRole('button', { name, exact: true });
    await key.click();
    await page.waitForFunction(target => {
      const state = office().scene.getObjectByName('Vertical vanes').userData;
      return !state.animating && state.angle === target;
    }, angle);
    assert.equal(await key.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await programIds(), initialPrograms, name);
  }
  await keypad.getByRole('button', { name: 'Close controls' }).click();
  await keypad.waitFor({ state: 'hidden' });
  for (const exhibit of ['ai', 'education', 'research', 'projects', 'family', 'award-photo']) {
    await page.evaluate(id => {
      history.pushState(null, '', '/?exhibit=' + id);
      dispatchEvent(new PopStateEvent('popstate'));
    }, exhibit);
    await page.waitForFunction(id => document.querySelector('.studio').dataset.selected === id, exhibit);
    await page.waitForTimeout(2500);
    await panel(exhibit);
    await page.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
    await page.waitForTimeout(1200);
  }
  await page.evaluate(() => { history.pushState(null, '', '/?exhibit=books'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForTimeout(3000);
  await panel('books');
  await sweep('cover');
  await page.locator('.office-book-pages button').nth(1).click();
  await page.waitForTimeout(2500);
  await sweep('spread');
  await capture('books');
  for (const title of ['CSRS 50th', 'Sanchaekgire', 'Benzel’s Spine Surgery · Volume 1']) {
    await page.locator('.office-book-catalog summary').click();
    await page.locator('.office-book-catalog button').filter({hasText:title}).click();
    await page.waitForTimeout(2000);
    if (title.startsWith('Benzel')) {
      assert.equal(await page.evaluate(() => office().internal.interaction.filter(o => /^(hinged-front-cover|book-next-)/.test(o.name)).length),0);
      break;
    }
    await sweep(title + ' cover');
    await page.locator('.office-book-pages button').nth(1).click();
    await page.waitForTimeout(1800);
    await sweep(title + ' spread');
  }
  await page.evaluate(() => { history.pushState(null, '', '/'); dispatchEvent(new PopStateEvent('popstate')); });
  await page.waitForTimeout(2000);
  const open = async name => {
    // Drei hides the keyboard controls when the console is behind the camera.
    await page.evaluate(() => {
      const { camera, controls, scene, invalidate } = office();
      const rack = scene.getObjectByName('LP rack').getWorldPosition(camera.position.clone());
      camera.position.set(rack.x, rack.y + .57, rack.z - 1.32);
      controls.target.copy(rack);
      controls.update();
      invalidate(.5);
    });
    await page.getByRole('button', { name, exact: true }).press('Enter');
    await page.waitForTimeout(2500);
  };
  await open('Inspect vintage stereo');
  await panel('receiver');
  await page.locator('[data-dial="volume"]').hover({timeout:5000});
  await capture('receiver');
  await page.getByRole('button', {name:'Receiver EQ',exact:true}).click();
  await page.locator('.receiver-eq').waitFor();
  await panel('EQ');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1000);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1600);
  await open('Inspect LP rack');
  await panel('LP');
  await page.locator('[data-lp-id="3"]').hover({timeout:5000});
  await capture('lp');
  const albums = await page.locator('[data-lp-id]').evaluateAll(nodes => nodes.map(o => o.dataset.lpId));
  for (const id of albums) {
    await page.locator('[data-lp-id="' + id + '"]').click();
    await page.locator('.lp-tracks').waitFor({timeout:5000});
    await page.waitForFunction(() => document.querySelector('.lp-tracks')?.checkVisibility({opacityProperty:true}));
    await panel('tracks ' + id);
    assert.equal(report.panels.at(-1).rows.filter(r => r.track).length, await page.locator('.lp-tracks button:enabled').count());
    await page.locator('.lp-back').click();
  }
  for (const m of report.mouse) {
    assert.equal(m.pointer,m.expected,m.name);
    if (m.seat) assert.equal(m.hit,m.seat,m.name);
  }
  const front = report.sweeps[0];
  assert.equal(front.clicks, 57);
  for (const name of ['Left linen stand', 'Right linen stand', ...seats]) {
    assert.equal(front.rows.filter(r => r.name === name && r.pointer && r.changed).length, 1, name);
  }
  assert.equal(report.sweeps.reduce((n, s) => n + s.clicks, 0), 67);
  assert.equal(albums.length, 10);
  for (const s of report.sweeps) {
    assert(s.clicks > 0);
    assert(s.rows.every(r => r.meshes > 0));
    assert.equal(s.clicks, s.hovers);
    assert.deepEqual(s.extra, []);
    assert.equal(s.programsBefore, s.programsAfter);
    assert.equal(s.links, 0);
    assert.equal(s.compiles, 0);
    for (const r of s.rows) assert(r.stable && r.programsStable && r.lightsStable && !r.stuck && !r.touch && !r.pen && !r.drag, r.name);
  }
  for (const {rows} of report.panels) for (const r of rows) assert(r.pointer && r.accent && !r.stuck && !r.touch, r.name);
  assert.deepEqual(errors, []);
} finally {
  await save();
  await browser.close();
  await server.close();
}
