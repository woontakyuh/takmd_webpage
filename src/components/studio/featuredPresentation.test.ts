import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import presentationsData from '../../data/presentations.json';
import { featuredPresentation } from './collection';
import type { Presentation } from './types';

const talks: Presentation[] = presentationsData.presentations.map(p => ({
  id: p.id, title: p.name, date: p.date, venue: p.place,
  topic: p.topics.map(topic => topic.replace(/(\S)“/g, '$1 “')).join(' · '),
}));
const at = (iso: string) => featuredPresentation(talks, Date.parse(iso))?.date;

describe('featured TV lecture', () => {
  test('leads with the first congress lecture in the week before it', () => {
    assert.equal(at('2026-11-26T16:00:00+09:00'), '2026-11-27');
    assert.equal(at('2026-11-21T09:00:00+09:00'), '2026-11-21');
    assert.equal(at('2026-11-22T09:00:00+09:00'), '2026-11-27');
    assert.equal(at('2026-11-17T09:00:00+09:00'), '2026-11-21');
  });
  test('moves to the next lecture once the first day has passed in Seoul', () => {
    assert.equal(at('2026-11-27T23:59:00+09:00'), '2026-11-27');
    assert.equal(at('2026-11-28T00:01:00+09:00'), '2026-11-28');
  });
  test('falls back to the most recent lecture given when none is coming up', () => {
    assert.equal(at('2026-12-15T09:00:00+09:00'), '2026-12-05');
    assert.equal(at('2027-01-13T09:00:00+09:00'), '2026-12-05');
  });
});
