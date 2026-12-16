import fs from 'node:fs';
import { resolve } from 'node:path';
import { crossings } from '../src/components/studio/scene/HanCrossings.ts';
import { riverOrigin as origin, riverHeading } from '../src/components/studio/scene/riverProjection.ts';
import assert from 'node:assert/strict';
const src = resolve(process.argv[2], 'map') + '/';
const read = (name) =>
  fs
    .readFileSync(src + name + '.ndjson', 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse);
const file = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const geo = file('public/models/han-river/geography.json'),
  axes = file('public/models/han-river/bridges.json');
const [lat, lon] = geo.origin,
  m = 111320,
  e = m * Math.cos((lat * Math.PI) / 180),
  convert = ([x, y]) => [Math.round((x - lon) * e), Math.round((y - lat) * m)];
const bridges = read('bridges').filter((r) => r.geometry.type === 'MultiPolygon' && r.properties.man_made === 'bridge');
const types = {
  방화대교: 'arch',
  마곡대교: 'beam',
  가양대교: 'beam',
  월드컵대교: 'cable',
  성산대교: 'arch',
  양화대교: 'arch',
  당산철교: 'arch',
  서강대교: 'arch',
  마포대교: 'beam',
  원효대교: 'beam',
  한강철교: 'rail',
  한강대교: 'arch',
  노량대교: 'coast',
  동작대교: 'arch',
  반포대교: 'double',
  잠수교: 'lower',
  한남대교: 'twin',
  동호대교: 'truss',
  성수대교: 'under',
  영동대교: 'beam',
  청담대교: 'double',
  잠실대교: 'beam',
  잠실철교: 'railbeam',
  올림픽대교: 'cable',
  천호대교: 'beam',
  광진교: 'beam',
  구리암사대교: 'arch',
  고덕토평대교: 'beam',
  강동대교: 'beam',
};
const positions = [];
const axis = (ring) => {
  let ends,
    longest = 0;
  for (const a of ring)
    for (const b of ring) {
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d > longest) {
        longest = d;
        ends = [a, b];
      }
    }
  const [s, t] = ends;
  const on = (p) => ((p[0] - s[0]) * (t[0] - s[0]) + (p[1] - s[1]) * (t[1] - s[1])) / longest;
  const mid = (r) => [0, 1].map((k) => Math.round(r.reduce((v, p) => v + p[k], 0) / r.length));
  return [mid(ring.filter((p) => on(p) < 18)), mid(ring.filter((p) => on(p) > longest - 18))].sort(
    (a, b) => a[1] - b[1],
  );
};
for (const [name, kind] of Object.entries(types)) {
  const feature = bridges.find((b) => b.properties.name === name);
  if (!feature) throw Error(name);
  let spans = feature.geometry.coordinates.map(([r]) => axis(r.slice(0, -1).map(convert)));
  const existing = axes.bridges.find((b) => b.nameKo === name);
  if (existing) spans = [existing.renderedAxisLocal.map(([x, h, z]) => [x, -z])];
  if (name === '반포대교')
    spans = [
      [
        [611, -65],
        [166, 1445],
      ],
    ];
  if (name === '잠수교')
    spans = [
      [
        [510, 232],
        [226, 975],
      ],
    ];
  if (name === '강동대교') spans = [spans[1]];
  if (name === '한강철교')
    spans = [
      [
        [-3860, 670],
        [-3125, 1510],
      ],
    ];
  if (name === '노량대교')
    spans = [
      [
        [-1640, -424],
        [-3444, 568],
      ],
    ];
  positions.push({ name, kind, spans });
}
const islands = geo.islands.map(({ p, name }) => ({
  name,
  point: [0, 1].map((i) => Math.round(p.reduce((a, q) => a + q[i], 0) / p.length)),
}));
const landmarks = [
  ...islands,
  { name: 'N서울타워', point: [-343, 4550] },
  ...read('peaks')
    .filter(
      (o) =>
        o.geometry.type === 'Point' &&
        (['남산', '북한산(백운대)'].includes(o.properties.name) ||
          (o.properties.name === '관악산' && o.properties.ele === '632')),
    )
    .map((o) => ({ name: o.properties.name, point: convert(o.geometry.coordinates) })),
];
const osmNames = {
  "Banghwa": "방화대교",
  "Magok": "마곡대교",
  "Gayang": "가양대교",
  "World Cup": "월드컵대교",
  "Seongsan": "성산대교",
  "Yanghwa": "양화대교",
  "Dangsan": "당산철교",
  "Seogang": "서강대교",
  "Mapo": "마포대교",
  "Wonhyo": "원효대교",
  "Hangang Railway": "한강철교",
  "Hangang South": "한강대교",
  "Hangang North": "한강대교",
  "Dongjak": "동작대교",
  "Hannam": "한남대교",
  "Dongho": "동호대교",
  "Seongsu": "성수대교",
  "Yeongdong": "영동대교",
  "Cheongdam": "청담대교",
  "Jamsil": "잠실대교",
  "Jamsil Railway": "잠실철교",
  "Olympic": "올림픽대교",
  "Cheonho": "천호대교",
  "Gwangjin": "광진교",
  "Guri-Amsa": "구리암사대교",
  "Godeok-Topyeong": "고덕토평대교",
  "Gangdong": "강동대교"
};
for (const { name, label, from, to } of crossings) {
  const spans = positions.find((p) => p.name === osmNames[name]).spans;
  assert(
    spans.some(([a, b]) => a[0] === from[0] && a[1] === from[1] && b[0] === to[0] && b[1] === to[1]),
    label + ' axis has changed',
  );
}
const heading = Math.round((riverHeading * 180) / Math.PI),
  fov = (2 * Math.atan(0.94) * 180) / Math.PI,
  sweep = fov / 2 + (0.35 * 180) / Math.PI;
const bearing = ([x, y]) => ((Math.atan2(x - origin[0], y - origin[1]) * 180) / Math.PI + 360) % 360;
const dist = ([x, y]) => Math.hypot(x - origin[0], y - origin[1]);
const delta = (b, a) => ((b - a + 540) % 360) - 180;
const rows = [...positions, ...landmarks].map(({ name, kind, spans, point }) => {
  const pts = point ? [point] : spans.flat();
  const mid = [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
  const az = bearing(mid);
  function visible(center, half) {
    const d = pts.map((p) => delta(bearing(p), az) + delta(az, center));
    return Math.min(...d) <= half && Math.max(...d) >= -half;
  }
  const modes = [heading + 270, heading].map((c, i) =>
    visible(c, (Math.atan(i ? 3.36 / 2.76 : 2.76 / 3.36) * 180) / Math.PI)
      ? '중앙'
      : visible(c, fov / 2)
        ? '정면'
        : visible(c, sweep)
          ? '회전'
          : '—',
  );
  return [name, Math.round(dist(mid)), az.toFixed(1), pts.map((p) => bearing(p).toFixed(1)).join(' → '), ...modes, (Math.atan2(origin[2], dist(mid)) * 180 / Math.PI).toFixed(1)];
});
const dir = resolve(process.argv[3]);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(dir + '/survey.json', JSON.stringify({ origin, heading, positions, landmarks, rows }, null, 2));
fs.writeFileSync(
  dir + '/sightlines.md',
  `# 두 통창에서 본 한강의 거리와 방위

반포 남단 강변 아파트 동의 중심을 기준으로 삼았다. 지도 원점 37.5101° N, 126.9918° E에서 동쪽 ${origin[0].toLocaleString('en-US')} m, ${origin[1] < 0 ? "남쪽" : "북쪽"} ${Math.abs(origin[1])} m이며, 관측점은 ${(lat + origin[1] / m).toFixed(6)}° N, ${(lon + origin[0] / e).toFixed(6)}° E다. 수면 기준 ${origin[2]} m는 조망 비교를 위한 가상 고도다. 실내 이동 수 m는 표에서 제외했다.

E2의 창 법선은 책상 뒤 ${heading+270}°, 옆 ${heading}°다. 방 중앙에서 각 창은 법선 좌우 39.4°, 50.6°까지 보인다. 창 시점의 수평 화각은 ${fov.toFixed(1)}°이며 회전하면 각 법선 좌우 ${sweep.toFixed(1)}°까지 보인다.

내림각은 각 지점의 수면 높이를 기준으로 계산했다. 거리는 평면상 교축 끝점 평균까지의 직선거리다. 방위는 진북에서 시계 방향으로 잰 각도다. 중앙은 방 중앙에서 창을 통해 교량 일부라도 들어오는 경우, 정면과 회전은 창에 가까이 갔을 때 추가로 들어오는 경우다. 이 표는 시야각 판정으로 원거리 안개와 건물, 멀리언, 산에 의한 차폐는 별개다. 가시권은 서울 도심을 중심으로 반경 20km까지 산정했다. 관악산은 두 통창의 정면·회전 범위 밖에 있다.

| 이름 | 거리 m | 중심 ° | 끝점 ° | 책상 뒤 | 옆 | 수면 내림각 ° |
|---|---:|---:|---|---|---|---:|
${rows.map((row) => '| ' + row.join(' | ') + ' |').join('\n')}

[좌표 원본](survey.json) · [OSM 서울 추출본](https://download.bbbike.org/osm/bbbike/Seoul/) · [서울시 교량 경관조명](https://news.seoul.go.kr/safe/archives/852) · [OSM 기여자 및 ODbL](https://www.openstreetmap.org/copyright)
`,
);
console.log(rows.map((r) => r.join(' ')).join('\n'));
