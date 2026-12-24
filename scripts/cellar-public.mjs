import { readFileSync } from 'node:fs';

const reviewed = JSON.parse(readFileSync(new URL('../data/cellar-notes.en.json', import.meta.url), 'utf8'));
const sources = new Map(Object.values(reviewed).map((row) => [row.name, row.source]));

const fields = new Set([
  'name',
  'producer',
  'category',
  'style',
  'country',
  'region',
  'vintage',
  'volume',
  'abv',
  'ingredients',
  'serving',
  'status',
  'note',
  'brand',
  'expression',
  'story',
  'character',
  'appellation',
]);
const privateText =
  /가격대|국내시세|평점·수상|등록일|소진일|소진맥락|시음메모|우선순위|구매처|(?:가족|선물|아내|면세점|PX).{0,12}(?:구입|구매|증정|선물|받음)|7e39e60b-?1993-?4715-?8877-?63ba95b3ec3e|["'](?:notionId|notionUrl|tastingMemo|priceRange|consumedAt|purchasePrice|사진)["']\s*:/i;

/** @param {string} text */
export function hasPrivateCellarData(text) {
  return (
    privateText.test(text) ||
    (text.includes('\\u') &&
      privateText.test(text.replace(/\\u([a-f\d]{4})/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))))
  );
}

/** @param {unknown} rows */
export function auditCellar(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error('Empty cellar data');
  for (const row of rows) {
    if (!row?.name || !row.category || !row.style) throw Error('Missing bottle identity');
    for (const [key, value] of Object.entries(row)) {
      if (
        key === 'source' &&
        typeof value === 'string' &&
        value === sources.get(row.name) &&
        /^https:\/\//.test(value) &&
        !/notion\./i.test(value) &&
        !hasPrivateCellarData(value)
      )
        continue;
      const safe =
        key === 'volume' || key === 'abv'
          ? Number.isFinite(value)
          : typeof value === 'string' &&
            value.length <= 200 &&
            !hasPrivateCellarData(value) &&
            !/[가-힣]|https?:|notion\.|\bPX\b|[$₩]|\d+\s*(?:KRW|USD)|[a-f\d]{8}-?(?:[a-f\d]{4}-?){3}[a-f\d]{12}/i.test(
              value,
            );
      if (!fields.has(key) || !safe) throw Error('Blocked private or unreviewed cellar field');
    }
    if (row.status && !['Opened', 'Unopened'].includes(row.status)) throw Error('Invalid bottle status');
  }
}
