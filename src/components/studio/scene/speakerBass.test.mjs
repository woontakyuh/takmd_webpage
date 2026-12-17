import { expect, test } from 'bun:test';
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { followBass, speakerBass } from './speakerBass';
import { grilleStroke, wooferY } from './grilleMotion';

for (const sampleRate of [44100, 48000, 96000]) test('Fisher output reads two bands in one FFT at ' + sampleRate + ' Hz', () => {
  const taps = [], reads = [];
  const split = { connect(node, output) { taps[output] = node; } };
  const context = {
    sampleRate,
    createChannelSplitter(count) { expect(count).toBe(2); return split; },
    createAnalyser() {
      return {
        bass: -Infinity, treble: -Infinity,
        getFloatFrequencyData(bins) {
          reads.push(taps.indexOf(this));
          bins.fill(-Infinity);
          const at = hz => Math.round(hz * this.fftSize / sampleRate);
          bins[0] = bins[1] = bins[at(230)] = bins[at(2500)] = 0;
          bins[at(94)] = this.bass;
          bins[at(6000)] = this.treble;
        },
      };
    },
  };
  const read = speakerBass({ context, connect(node) { expect(node).toBe(split); } });
  expect(read(0)).toEqual({ bass:0, treble:0 });
  taps[1].bass = -40;
  const quiet = read(1).bass;
  expect(quiet).toBeCloseTo(1 - Math.exp(-.95), 8);
  taps[1].bass = -32;
  expect(read(1).bass).toBeGreaterThan(quiet);
  taps[0].treble = -40;
  expect(read(0)).toEqual({ bass:0, treble:1 - Math.exp(-1.4) });
  expect(read(1).treble).toBe(0);
  taps[1].bass = 0;
  expect(read(1).bass).toBe(1);
  expect(reads).toEqual([0, 1, 1, 0, 1, 1]);
});

test('18 ms attack and 160 ms release are independent of frame spacing', () => {
  const peak = 1;
  expect(followBass(0, peak, .018)).toBeCloseTo(peak * (1 - Math.exp(-1)), 9);
  const first = followBass(peak, 0, .037);
  expect(followBass(first, 0, .123)).toBeCloseTo(peak / Math.E, 9);
});

test('cloth stretch follows projected CSS pixels and converges to 3 mm up close', () => {
  const height = 800, width = 1280;
  const center = new Vector3(0,wooferY,0);
  for (const distance of [.45, .7, 1, 2.8, 4.8, 5.4]) for (const fov of [24,60,70]) {
    const camera = new PerspectiveCamera(fov, width/height, .01, 100);
    camera.setViewOffset(width,height,0,71,width,height);
    const view = new Matrix4().makeRotationY(.39);
    view.setPosition(distance*.3, -.47, -distance);
    const stroke = grilleStroke(view, height*camera.projectionMatrix.elements[5]/2, new Vector2());
    expect(stroke.x).toBeGreaterThan(0);
    if (distance<=1) expect(stroke.length()).toBeLessThanOrEqual(.00300001);
    const project = p => p.applyMatrix4(view).project(camera);
    const d = project(center.clone().add(new Vector3(0,stroke.y,stroke.x))).sub(project(center.clone()));
    const px = Math.hypot(d.x*width/2,d.y*height/2);
    if (distance>1) {
      expect(px).toBeGreaterThan(1.5);
      expect(px).toBeLessThan(2.5);
    }
  }
});
