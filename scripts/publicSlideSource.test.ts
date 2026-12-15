import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import records from '../src/data/studio-talk-media.json';
import { publicHighResolutionSlide } from '../src/components/studio/publicSlideSource';

const reviewedDecks: [string, number[]][] = [
  ['401908af25b9812e9e26f64d62fa45df/51c3493b93a9', [5, 8, 9, 10, 11, 14, 16]],
  ['3d1908af25b981118be9c8e11ae1851f/6b38faeaf96d', [8, 12, 13, 14, 15, 19, 20]],
  ['3c7908af25b9818aaa7bf4d0178103cd/162597a86835', [90]],
  ['3d3908af25b981d69c30c5f757620bd6/20e05befe396', [18]],
  ['3d3908af25b981339107f10f65b0e4e5/22b2896a0d71', [8, 11, 20, 69]],
  ['98c8dae0d19747b7b73236ee82850497/d138a3995426', [5, 6, 7, 21, 25]],
  ['3d3908af25b9817ca18ef15eb9cadba9/6b8eec072a27', [2, 3, 4, 5, 7, 8, 9, 10]],
  ['1c7908af25b9803da586eb0303433cdf/16a7e3e0172f', [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]],
  ['102908af25b9804697f7efecc8d30705/ae150546600e', [10, 15, 35, 45, 47, 48]],
  ['102908af25b980889c8ec4de9cba0ff1/3f70c98dd7cf', [3, 5, 24, 29, 31, 37, 38]],
  ['11f908af25b98034891bf2e5fb7a03eb/5984d73964f7', [2]],
  ['102908af25b980f28aebc180ff17fce2/6b44351eef16', [2, 4, 10, 11]],
  ['f111de50f02041d3a12562e16564aec7/1428dfc68834', [11, 19, 46, 47, 48]],
  ['103908af25b980799418f7a1823be5ca/65e34f0f9a4e', [14, 23, 26, 67, 69]],
  ['30a187e7899343bb8d82a4dbca123a0f/a3d9475321b4', [4, 6, 18, 47, 48]],
  ['27430d4ec2244f40be22306f22496cc7/3e9e1f4e77db', [2]],
  ['7ea88ad92b0a4c14b79756209200ee77/2ce16a2f314c', [2, 3, 14, 16, 17, 42]],
  ['351ef2aeb87643f29560ad6c85b2ee73/124853401673', [9]],
  ['dc090fa45c914d6d8ce17b7da6ae65fb/d53fa6ccb6db', [10]],
  ['ed8f7a1c23f14c3b92c4fa6233b6bf5a/61fe40128978', [2]],
  ['e1936819e8bb45dcb6e208b3234fa86a/c54ec3619b0f', [3, 40, 41, 42, 43, 44, 45, 46, 48]],
  ['6db71765822740afb41919396b988343/8ace651f3640', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]],
];

const protectedSources = [
  '/studio/talks/full/33a908af25b980849210fec32e7391fd/1b419e9869a0/page-0012.webp',
  '/studio/talks/full/18f908af25b980fdbc6dfa5830dc13bc/c87886495e28/page-0014.webp',
  '/studio/talks/full/1ec908af25b98051904fe502642a6389/4bf88662fdae/page-0011.webp',
  '/studio/talks/full/255908af25b9803990dac9fda2be6d71/73a8e9157c27/page-0021.webp',
  '/studio/talks/full/375908af25b9809bace8c400da57f817/4cacc0225e1b/page-0014.webp',
  '/studio/talks/full/375908af25b9809bace8c400da57f817/4cacc0225e1b/page-0022.webp',
  '/studio/talks/full/37b908af25b980e2bcaaf32b9487ba87/20a38f2b3f9d/page-0005.webp',
  '/studio/talks/full/37b908af25b980e2bcaaf32b9487ba87/20a38f2b3f9d/page-0011.webp',
  ...reviewedDecks.flatMap(([path, pages]) =>
    pages.map(page => `/studio/talks/full/${path}/page-${String(page).padStart(4, '0')}.webp`)),
] as const;

test('every manifest slide resolves to an existing public image', () => {
  const slides = records.flatMap(record => record.slides);
  for (const slide of slides) {
    const source = publicHighResolutionSlide(slide) ?? slide.src;
    assert(existsSync(fileURLToPath(new URL(`../public${source}`, import.meta.url))), source);
  }
});

test('protected pages always retain their approved standard source without HD', () => {
  assert.equal(new Set(protectedSources).size, 124);
  const slides = records.flatMap(record => record.slides);
  for (const source of protectedSources) {
    const slide = slides.find(candidate => candidate.src === source);
    assert(slide, `Protected source missing from manifest: ${source}`);
    const thumbnail = source.replace('/page-', '/thumb-');
    assert.equal(slide.thumbnail, thumbnail);
    assert(existsSync(fileURLToPath(new URL(`../public${thumbnail}`, import.meta.url))), thumbnail);
    const selected = publicHighResolutionSlide(slide);
    assert.equal(selected, undefined, source);
    assert(existsSync(fileURLToPath(new URL(`../public${source}`, import.meta.url))), source);
    assert(!existsSync(fileURLToPath(new URL(`../public${source.replace('.webp', '.hd.webp')}`, import.meta.url))), source);
  }
});

test('every unprotected complete-deck page retains its available HD image', () => {
  const protectedSet: ReadonlySet<string> = new Set(protectedSources);
  const slides = records.filter(record => record.kind === 'full').flatMap(record => record.slides);
  for (const slide of slides.filter(candidate => !protectedSet.has(candidate.src))) {
    const source = publicHighResolutionSlide(slide);
    assert.equal(source, slide.src.replace('.webp', '.hd.webp'));
    assert(existsSync(fileURLToPath(new URL(`../public${source}`, import.meta.url))), source);
  }
});

test('photo collections use their original public image instead of an invented HD path', () => {
  const photos = records.filter(record => record.kind === 'photos').flatMap(record => record.slides);
  assert(photos.length > 0);
  for (const photo of photos) assert.equal(publicHighResolutionSlide(photo), undefined, photo.src);
});
