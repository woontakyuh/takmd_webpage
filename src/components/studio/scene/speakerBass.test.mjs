import { expect, test } from 'bun:test';
import { followBass, speakerBass } from './speakerBass';

test('Fisher output tap reads only the chosen channel and ignores energy outside the woofer band', () => {
  const taps = [], reads = [];
  const split = { connect(node, output) { taps[output] = node; } };
  const context = {
    sampleRate: 48000,
    createChannelSplitter(count) { expect(count).toBe(2); return split; },
    createAnalyser() {
      return {
        db: -Infinity,
        getFloatFrequencyData(bins) {
          reads.push(taps.indexOf(this));
          bins.fill(-Infinity);
          bins[0] = bins[1] = 0; // DC and 23 Hz
          bins[4] = this.db; // 94 Hz
          bins[10] = 0; // 234 Hz
        },
      };
    },
  };
  const read = speakerBass({ context, connect(node) { expect(node).toBe(split); } });
  expect(read(0)).toBe(0);
  taps[1].db = -40;
  const quiet = read(1);
  taps[1].db = -20;
  expect(read(1)).toBeCloseTo(quiet * 10, 8);
  taps[0].db = 0;
  expect(read(0)).toBe(.0008);
  expect(reads).toEqual([0, 1, 1, 0]);
});

test('18 ms attack and 160 ms release are independent of frame spacing', () => {
  const peak = .0008;
  expect(followBass(0, peak, .018)).toBeCloseTo(peak * (1 - Math.exp(-1)), 9);
  const first = followBass(peak, 0, .037);
  expect(followBass(first, 0, .123)).toBeCloseTo(peak / Math.E, 9);
});
