import type { TalkSlide } from './types';

type SlideList = { readonly slides: readonly TalkSlide[]; readonly slideCount?: number };

export function expandSlides({ slides, slideCount }: SlideList): readonly TalkSlide[] {
  if (!slideCount) return slides;
  const first = slides[0];
  return Array.from({ length: slideCount }, (_, index) => {
    const number = String(index + 1).padStart(4, '0');
    return {
      ...first,
      src: first.src.replace(/0001\.webp$/, `${number}.webp`),
      thumbnail: first.thumbnail?.replace(/0001\.webp$/, `${number}.webp`),
      caption: first.caption.replace(/ - Slide 1$/, ` - Slide ${index + 1}`),
    };
  });
}

export function compactDeck<T extends SlideList & { readonly kind?: string }>(record: T) {
  if (record.kind !== 'full' || record.slides.length < 2) return record;
  const compact = { ...record, slides: record.slides.slice(0, 1), slideCount: record.slides.length };
  return JSON.stringify(expandSlides(compact)) === JSON.stringify(record.slides) ? compact : record;
}
