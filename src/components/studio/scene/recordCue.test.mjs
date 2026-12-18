import { test, expect } from 'bun:test';
import { RecordCue, recordPose, seatY, slotX, slotY } from './recordCue';
import { ALBUM_IDS } from './MusicAlbums';

function setup() {
  let now = 0;
  const cue = new RecordCue();
  const request = (album, fade = false) => cue.request(album, now, fade);
  const tick = () => cue.advance(now += 1000 / 60, false);
  function until(end) {
    const phases = [];
    for (let i = 0; i < 360; i++) {
      if (cue.phase !== phases.at(-1)) phases.push(cue.phase);
      if (cue.phase === end) return phases;
      tick();
    }
    throw new Error(phases.join(' → '));
  }
  request(1);
  until('contact');
  return { cue, request, until, tick, time: () => now };
}

test('the outgoing record stays on the spinning deck until the arm rests and the belt stops', () => {
  const { cue, request, until, time } = setup();
  const start = time();
  request(2, true);
  expect(until('brake')).toEqual(['fade','lift','park','brake']);
  expect([cue.arm, cue.lift, cue.travel, cue.speed]).toEqual([0, 0, 1, 1]);
  const coast = time();
  until('return');
  expect(time() - coast).toBeCloseTo(917, -1);
  expect(cue.speed).toBe(0);
  expect(until('contact')).toEqual(['return','shelved','fetch','spin','swing','lower','contact']);
  expect(cue.album).toBe(2);
  expect(time() - start).toBeGreaterThan(3000);
  expect(time() - start).toBeLessThan(4000);
});

test('each transfer is reversible from the exact same pose, and only the final request lands', () => {
  for (const phase of ['fade','lift','park','brake','return','shelved','fetch','spin','swing','lower','contact']) {
    const { cue, request, until, tick } = setup();
    request(2, true);
    until(phase);
    for (let i = 0; i < 4 && cue.phase === phase; i++) tick();
    const pose = () => [cue.travel, cue.arm, cue.lift, cue.speed, cue.angle, cue.album];
    const before = pose();
    request(3);
    expect(pose()).toEqual(before);
    const route = until('contact');
    if (phase === 'fetch') expect(route.slice(0, 3)).toEqual(['return','shelved','fetch']);
    expect([cue.album, cue.target, cue.travel, cue.lift, cue.arm]).toEqual([3, 3, 1, 0, 1]);
  }
});

test('same disc pause and restart never move the vinyl, paused swap skips the coast', () => {
  const { cue, request, until } = setup();
  request(null);
  expect(until('idle')).toEqual(['lift','park','brake','idle']);
  expect(cue.travel).toBe(1);
  request(1);
  expect(until('contact')).toEqual(['spin','swing','lower','contact']);
  request(null);
  until('idle');
  request(4);
  expect(until('contact')).toEqual(['return','shelved','fetch','spin','swing','lower','contact']);
});

test('all sleeves share the same slot coordinates as their record, with vertical seating and no cabinet clipping', () => {
  for (const id of ALBUM_IDS) {
    expect(recordPose(id, 0, 0)).toMatchObject({ x: slotX(id), y: slotY, z: 0, yaw: Math.PI / 2 });
    expect(recordPose(id, 1, 0)).toMatchObject({ x: -49, y: seatY, z: 0, pitch: -Math.PI / 2 });
    for (let i = 0; i <= 100; i++) {
      const p = recordPose(id, i / 100, 0);
      if (p.y !== slotY && p.y < 149) expect(p.z > 374 || (p.x === -49 && p.pitch === -Math.PI / 2)).toBe(true);
    }
  }
});

test('a late audio block holds the lift, and a new choice does not restart the fade', () => {
  const { cue, request, time } = setup();
  const start = time();
  request(2, true);
  cue.advance(start + 120, false, false);
  cue.request(3, start + 121);
  cue.advance(start + 251, false, false);
  expect([cue.phase, cue.album, cue.arm, cue.lift]).toEqual(['fade', 1, 1, 0]);
  cue.advance(start + 263, false, true);
  expect([cue.phase, cue.album, cue.target]).toEqual(['lift', 1, 3]);
});

test('pause mid-flight returns the record to its sleeve and reduced motion retains the audio gate', () => {
  const { cue, request, tick, until, time } = setup();
  request(2);
  until('fetch');
  tick();
  tick();
  request(null);
  expect(until('idle')).toEqual(['return', 'shelved', 'idle']);
  expect([cue.album, cue.travel, cue.speed]).toEqual([null, 0, 0]);
  request(3);
  cue.advance(time() + 10, true);
  expect([cue.phase, cue.album, cue.speed]).toEqual(['contact', 3, 0]);
  cue.request(4, time() + 20, true);
  cue.advance(time() + 100, true, false);
  expect([cue.phase, cue.album]).toEqual(['fade', 3]);
  cue.advance(time() + 280, true, true);
  cue.advance(time() + 295, true);
  expect([cue.phase, cue.album, cue.speed]).toEqual(['contact', 4, 0]);
});
