import { WHISKY_BOTTLE_INFO as originals } from './WhiskyBottleInfo';
import type { Bottle } from './cellarLayout';

const classics = new Map<string, (typeof originals)[keyof typeof originals]>([
  ['Hibiki Master’s Select', originals['/models/whisky/hibiki-masters-select.jpg']],
  ['Ballantine’s 30 Year Old', originals['/models/whisky/ballantines-30.png']],
  ['Lagavulin 16 Year Old', originals['/models/whisky/lagavulin-16-classic.jpg']],
  ['Booker’s Small Batch', originals['/models/whisky/bookers.png']],
  ['The Glendronach 18 Year Old', originals['/models/whisky/glendronach-18-current.png']],
  ['Castarède Bas Armagnac XO', originals['/models/whisky/castarede-xo-20-label.svg']],
] as const);

export function cellarInfo(b: Bottle) {
  const original = classics.get(b.name);
  const wine = b.category === 'Wine' || b.category === 'Sparkling';
  const age = /^\d+ years?$/.test(b.vintage ?? '') ? b.vintage : undefined;
  return {
    brand: b.brand,
    expression: b.expression,
    story: b.story,
    character: b.character,
    source: b.source,
    origin: [b.region !== b.country && b.region, b.country].filter(Boolean).join(' · '),
    style: [b.style !== b.category && b.style, b.category].filter(Boolean).join(' '),
    strength: b.abv && b.abv + '%',
    volume: b.volume && b.volume + ' ml',
    age,
    vintage: wine ? b.vintage : undefined,
    grape: wine ? b.ingredients : undefined,
    appellation: b.appellation,
    serving: wine || b.category === 'Sake' ? b.serving : undefined,
    ...original,
  };
}
