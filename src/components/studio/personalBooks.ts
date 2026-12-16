import { awardBay } from './scene/shelfLayout';
import { RHOTON_SURFACES } from './rhotonSurfaces';
import { BOOK_SURFACES } from './personalBookSurfaces';
import type { BookQuad, BookSurface, BookUv } from './personalBookSurfaces';

export type PersonalBookId = 'benzel-1' | 'benzel-2' | 'emory' | 'csrs' | 'consciousness' | 'memoir' | 'woodpecker' | 'rhoton';
export type BookPage = {
  readonly label: string;
  readonly right?: BookSurface;
  readonly left?: BookSurface;
  readonly leftLeaves?: number;
};
export type PersonalBook = {
  readonly id: PersonalBookId;
  readonly title: string;
  readonly author: string;
  readonly width: number;
  readonly height: number;
  readonly thickness: number;
  readonly coverThickness?: number;
  readonly binding: string;
  readonly spine: BookSurface;
  readonly cover: BookSurface;
  readonly back: BookSurface;
  readonly pages: readonly BookPage[];
};

function spine(quad: BookQuad): BookSurface {
  const uv = ([x, y]: BookUv): BookUv => [(x - 373) / 525, (y - 82) / 740];
  return { src: '/models/books/spines.webp', quad: [uv(quad[0]), uv(quad[1]), uv(quad[2]), uv(quad[3])] };
}

export const PERSONAL_BOOKS = [
  { id: 'rhoton', title: 'Rhoton: Cranial Anatomy and Surgical Approaches', author: 'Albert L. Rhoton, Jr.',
    width: .227, height: .31, thickness: .028, binding: '#aeb8bb',
    spine: RHOTON_SURFACES.spine, cover: RHOTON_SURFACES.cover, back: RHOTON_SURFACES.back,
    pages: [
      { label: 'Chapter 9 · pp. 402–403', left: RHOTON_SURFACES['402'], right: RHOTON_SURFACES['403'], leftLeaves: 201 },
      { label: 'Cavernous sinus · pp. 404–405', left: RHOTON_SURFACES['404'], right: RHOTON_SURFACES['405'], leftLeaves: 202 },
      { label: 'Cavernous sinus · pp. 406–407', left: RHOTON_SURFACES['406'], right: RHOTON_SURFACES['407'], leftLeaves: 203 },
      { label: 'Cranial base · pp. 408–409', left: RHOTON_SURFACES['408'], right: RHOTON_SURFACES['409'], leftLeaves: 204 },
      { label: 'Cavernous sinus roof · p. 410', left: RHOTON_SURFACES['410'], leftLeaves: 205 },
    ] },
  { id: 'benzel-1', title: 'Benzel’s Spine Surgery · Volume 1', author: 'Michael P. Steinmetz · Sigurd H. Berven · Edward C. Benzel',
    width: .217, height: .286, thickness: .038, binding: '#d6c8ac',
    spine: spine([[384,94],[472,94],[464,802],[380,803]]),
    cover: BOOK_SURFACES['benzel-1-cover'], back: BOOK_SURFACES['benzel-1-back'], pages: [] },
  { id: 'benzel-2', title: 'Benzel’s Spine Surgery · Volume 2', author: 'Michael P. Steinmetz · Sigurd H. Berven · Edward C. Benzel',
    width: .217, height: .286, thickness: .038, binding: '#d6c8ac',
    spine: spine([[493,95],[573,91],[562,804],[480,804]]),
    cover: BOOK_SURFACES['benzel-2-cover'], back: BOOK_SURFACES['benzel-2-back'], pages: [] },
  { id: 'emory', title: 'Emory University Spine: Illustrated Tips and Tricks in Spine Surgery', author: 'Edited by John M. Rhee · Series editor M. Bradford Henley',
    width: .218, height: .285, thickness: .025, binding: '#173d63',
    spine: spine([[594,94],[645,95],[627,800],[578,800]]),
    cover: BOOK_SURFACES['emory-cover'], back: BOOK_SURFACES['emory-back'], pages: [] },
  { id: 'csrs', title: 'CSRS 50th Annual Meeting · Abstract Book 2022', author: 'Cervical Spine Research Society',
    width: .16, height: .238, thickness: .019, coverThickness: .0005, binding: '#eee9df',
    spine: spine([[658,226],[695,226],[683,813],[644,812]]),
    cover: BOOK_SURFACES['csrs-cover'], back: BOOK_SURFACES['csrs-back'],
    pages: [
      { label: 'Program · p. 11', right: BOOK_SURFACES['csrs-program'], leftLeaves: 5 },
      { label: 'Paper 23 · pp. 86–87', left: BOOK_SURFACES['csrs-paper-left'], right: BOOK_SURFACES['csrs-paper-right'], leftLeaves: 43 },
    ] },
  { id: 'consciousness', title: 'Consciousness: Confessions of a Romantic Reductionist', author: 'Christof Koch · translated by Lee Jeong-jin',
    width: .163, height: .226, thickness: .026, binding: '#e5ded1',
    spine: spine([[708,257],[759,256],[748,812],[697,812]]),
    cover: BOOK_SURFACES['consciousness-cover'], back: BOOK_SURFACES['consciousness-back'], pages: [] },
  { id: 'memoir', title: 'Maeum Noko Kkwineun Banggwi · Essays on Life After Retirement', author: 'Dong-Gyu Kim',
    width: .138, height: .195, thickness: .03, binding: '#e8e0cd',
    spine: spine([[776,338],[834,338],[827,812],[764,812]]),
    cover: BOOK_SURFACES['memoir-cover'], back: BOOK_SURFACES['memoir-back'], pages: [] },
  { id: 'woodpecker', title: 'Sanchaekgire Mannan Ttakttagurireul Beot Samda · A Woodpecker on My Walk', author: 'Dong-Gyu Kim',
    width: .159, height: .218, thickness: .02, binding: '#e5e6d8',
    spine: spine([[853,279],[890,278],[879,811],[844,811]]),
    cover: BOOK_SURFACES['woodpecker-cover'], back: BOOK_SURFACES['woodpecker-back'],
    pages: [{ label: 'Signed by the author · 8 September 2026', right: BOOK_SURFACES['woodpecker-dedication'] }] },

] as const satisfies readonly PersonalBook[];

export function personalBook(id: PersonalBookId): PersonalBook {
  return BOOK_BY_ID[id];
}

const BOOK_BY_ID = {
  'benzel-1': PERSONAL_BOOKS[1], 'benzel-2': PERSONAL_BOOKS[2], emory: PERSONAL_BOOKS[3],
  csrs: PERSONAL_BOOKS[4], consciousness: PERSONAL_BOOKS[5], memoir: PERSONAL_BOOKS[6], woodpecker: PERSONAL_BOOKS[7], rhoton: PERSONAL_BOOKS[0],
} as const satisfies Readonly<Record<PersonalBookId, PersonalBook>>;

export const BOOK_READING_CENTER = [awardBay, 1.25, 2.15] as const;
export const BOOK_SHELF_TOP = 1.302;
