import assert from 'node:assert/strict';
import { test } from 'node:test';
import records from '../../data/studio-talk-media.json';
import { compactDeck, expandSlides } from './talkManifest';

test('the client manifest preserves every slide, caption, dimension and photo in order', () => {
  const compact = records.map(compactDeck);
  assert(JSON.stringify(compact).length < JSON.stringify(records).length / 2);
  for (const [index, deck] of compact.entries()) {
    assert.deepEqual(expandSlides(deck), records[index].slides);
    if (deck.kind === 'photos') assert.equal(deck, records[index]);
  }
});
