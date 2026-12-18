import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRoomLights, initialRoomLights, LIGHT_PRESET_IDS, roomZones } from './lightingPresets';

test('the master scales every room zone under all five presets', () => {
  assert.equal(LIGHT_PRESET_IDS.length, 5);
  for (const preset of LIGHT_PRESET_IDS) {
    const state = changeRoomLights(initialRoomLights, { type: 'preset', preset });
    const full = roomZones(state, 0);
    for (const value of [0, .1, .5, 1]) {
      const dimmed = roomZones(changeRoomLights(state, { type: 'brightness', value }), 0);
      assert.equal(dimmed.master, value);
      assert.equal(dimmed.shelf, full.shelf * value);
      assert.equal(dimmed.downlights, full.downlights * value);
      assert.deepEqual(dimmed.lamps, full.lamps.map(level => level * value));
      assert.equal(dimmed.indicator, value === 0 ? 'off' : 'on');
    }
  }
});

test('changing presets, power cycling and dimming to zero retain the individual stand switches', () => {
  for (const index of [0, 1] as const) {
    let settings = changeRoomLights(initialRoomLights, { type: 'stand', index, on: false });
    settings = changeRoomLights(settings, { type: 'brightness', value: .5 });
    settings = changeRoomLights(settings, { type: 'preset', preset: 'relax' });
    const partial = roomZones(settings, 0);
    assert.equal(partial.indicator, 'partial');
    assert.equal(partial.lamps[index], 0);
    assert.equal(partial.lamps[1 - index], .275);
    assert.equal(partial.shelf, .35);
    for (const action of [{ type: 'power', on: false }, { type: 'brightness', value: 0 }] as const) {
      const off = changeRoomLights(settings, action);
      const dark = roomZones(off, 1);
      assert.deepEqual(dark.lamps, [0, 0]);
      assert.equal(dark.indicator, 'off');
      assert.equal(dark.downlights + dark.shelf, 0);
      assert.deepEqual(roomZones(changeRoomLights(off, { type: 'power', on: true }), 0), partial);
    }
  }
});

test('automatic light tracks dusk, respects a local lamp and never bypasses master off', () => {
  assert.equal(roomZones(initialRoomLights, 0).indicator, 'off');
  assert.equal(roomZones(initialRoomLights, .5).shelf, .4);
  assert.deepEqual(roomZones(initialRoomLights, 1).lamps, [1, 1]);
  const local = changeRoomLights(initialRoomLights, { type: 'stand', index: 0, on: true });
  assert.deepEqual(roomZones(local, 0).lamps, [1, 0]);
  assert.equal(roomZones(local, 0).indicator, 'partial');
  const off = changeRoomLights(local, { type: 'power', on: false });
  assert.equal(roomZones(off, 1).indicator, 'off');
  const automatic = changeRoomLights(changeRoomLights(off, { type: 'stand', index: 1, on: false }), { type: 'auto' });
  assert.deepEqual(roomZones(automatic, 1).lamps, [1, 0]);
});
