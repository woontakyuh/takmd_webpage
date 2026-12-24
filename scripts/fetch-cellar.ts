import { readFile, writeFile, rename } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { auditCellar } from './cellar-public.mjs';
import translations from '../data/cellar-notes.en.json';
import pinned from '../data/cellar-pinned.json';

type Property = {
  type: string;
  title?: { plain_text: string }[];
  rich_text?: { plain_text: string }[];
  select?: { name: string };
  status?: { name: string };
  multi_select?: { name: string }[];
  number?: number;
};
type Row = Record<string, Property>;

async function query() {
  const token =
    process.env.NOTION_TOKEN?.trim() ||
    (await readFile(join(homedir(), '.journal_alert_env'), 'utf8')).match(
      /^(?:export\s+)?NOTION_TOKEN=["']?([^"'\s]+)["']?\s*$/m,
    )?.[1];
  if (!token) throw Error('NOTION_TOKEN is missing');
  const rows: Row[] = [];
  let cursor: string | undefined;
  do {
    const response = await fetch(
      'https://api.notion.com/v1/databases/7e39e60b-1993-4715-8877-63ba95b3ec3e/query',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
          'Notion-Version': '2022-06-28',
        },
        body: JSON.stringify({ page_size: 100, start_cursor: cursor }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (!response.ok) throw Error('Cellar fetch failed, HTTP ' + response.status);
    const page = await response.json();
    for (const item of page.results) rows.push(item.properties);
    cursor = page.next_cursor;
    if (page.has_more && !cursor) throw Error('Missing Notion cursor');
  } while (cursor);
  return rows;
}

function value(p: Property) {
  return (
    (p.title ?? p.rich_text)
      ?.map((t) => t.plain_text)
      .join('')
      .trim() ??
    p.select?.name ??
    p.status?.name ??
    p.multi_select?.map((t) => t.name).join(', ') ??
    p.number?.toString() ??
    ''
  );
}

const terms: Record<string, string> = {
  위스키: 'Whisky',
  브랜디: 'Brandy',
  아르마냑: 'Armagnac',
  백주: 'Baijiu',
  와인: 'Wine',
  사케: 'Sake',
  스파클링: 'Sparkling',
  준마이다이긴조: 'Junmai Daiginjo',
  장샹형: 'Sauce aroma',
  '고량주 (숙성)': 'Aged kaoliang',
  '고량주 (오크통 숙성)': 'Oak-aged kaoliang',
  레드: 'Red',
  화이트: 'White',
  싱글몰트: 'Single malt',
  블렌디드: 'Blended',
  버번: 'Bourbon',
  아이리시: 'Irish',
  미국: 'USA',
  아일랜드: 'Ireland',
  호주: 'Australia',
  대한민국: 'South Korea',
  대만: 'Taiwan',
  중국: 'China',
  일본: 'Japan',
  독일: 'Germany',
  스코틀랜드: 'Scotland',
  이탈리아: 'Italy',
  프랑스: 'France',
  스페인: 'Spain',
  칠레: 'Chile',
  뉴질랜드: 'New Zealand',
  몰도바: 'Moldova',
  개봉: 'Opened',
  미개봉: 'Unopened',
};
const english = new Map(Object.entries(translations));
function bottle(row: Row) {
  const translate = (key: string) => terms[value(row[key])] ?? value(row[key]);
  // Never forward free-form descriptions or memos. Only reviewed English copy is eligible.
  const name = value(row.이름);
  return {
    ...(english.get(name) ?? { name }),
    category: translate('분류'),
    style: translate('세부종류'),
    country: translate('국가'),
    volume: row.용량.number ?? undefined,
    abv: row.도수.number ?? undefined,
    status: translate('상태') || undefined,
  };
}
const rows = await query();
const current = rows.filter((r) => value(r.상태) !== '소진').map(bottle);
if (!current.length) throw Error('No current bottles returned');
const bottles = [...current, ...pinned.filter((p) => !current.some((b) => b.name === p.name))];
const json = JSON.stringify(bottles, null, 2) + '\n';
auditCellar(JSON.parse(json));
const file = 'src/data/cellar-public.json';
await writeFile(file + '.tmp', json);
await rename(file + '.tmp', file);
console.log({
  rows: rows.length,
  current: current.length,
  excluded: rows.length - current.length,
  total: bottles.length,
});
