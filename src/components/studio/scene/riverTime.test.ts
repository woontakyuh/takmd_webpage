import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riverTime } from './riverTime';

const at = (day: string, time: string) => riverTime(new Date('2026-' + day + 'T' + time + ':00+09:00'));

test('Moonlight Rainbow runs only in Seoul seasonal twenty-minute windows', () => {
  for (const day of ['03-15', '05-31', '06-01', '09-30', '10-31']) {
    for (const time of ['12:00', '12:19', '19:30', '19:49', '20:00', '20:30', '21:19'])
      assert.ok(at(day, time).fountain);
    for (const time of ['11:59', '12:20', '12:30', '18:01', '19:29', '19:50', '20:20', '21:20', '21:50'])
      assert.ok(!at(day, time).fountain);
    assert.equal(at(day, '21:30').fountain, day === '06-01' || day === '09-30');
  }
  for (const day of ['03-14', '11-01', '12-18']) assert.ok(!at(day, '20:05').fountain);
  assert.ok(riverTime(new Date('2026-06-01T12:48:00Z')).fountain);
});

test('interpolated Seoul traffic peaks in the morning and stays positive overnight', () => {
  assert.equal(at('10-31', '07:00').density, 1);
  assert.ok(at('10-31', '03:00').density < 0.25);
  for (let hour = 0; hour < 24; hour++) {
    const { density } = at('10-31', String(hour).padStart(2, '0') + ':59');
    assert.ok(density > 0 && density <= 1);
  }
});
