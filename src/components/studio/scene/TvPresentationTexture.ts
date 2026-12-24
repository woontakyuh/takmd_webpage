import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useRenderTier } from './Device';
import { cameraMoving, whenMotionIdle } from './motionIdle';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Presentation, StudioSceneProps } from '../types';
import { featuredPresentation, talkMedia } from '../collection';
import { containPhoto, photoPageIndex, TV_PHOTO_BOARD, tvPhotoPages } from '../tvPhotoGallery';
import { setWallTvContentEdges } from './hoverReactions';
import { sampleTvImageEdges, TV_DARK_EDGES } from './tvBacklightColor';
import { drawTvEventRecord, eventRecord } from './tvEventRecordModel';

type Props = {
  readonly ready: boolean;
  readonly compact: boolean;
  readonly cover: string | null;
  readonly talk: Presentation | null;
  readonly presentations: readonly Presentation[];
  readonly treeScrollOffset?: number;
};

export function tvProgram({ collection, presentations }: Pick<StudioSceneProps, 'collection' | 'presentations'>) {
  const talk = collection.presentation ?? featuredPresentation(presentations);
  const cover = collection.talkSlide?.src ?? null;
  return { talk, cover };
}

const TREE_WIDTH = 480;
const FOOTER_HEIGHT = 80;

function fittedText(context: CanvasRenderingContext2D, text: string, width: number): string {
  if (context.measureText(text).width <= width) return text;
  let value = text;
  while (value.length > 1 && context.measureText(`${value}…`).width > width) value = value.slice(0, -1);
  return `${value}…`;
}

function wrappedText(context: CanvasRenderingContext2D, text: string, width: number): readonly string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  for (const word of words) {
    const candidate = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (!lines.length || context.measureText(candidate).width > width) lines.push(word);
    else lines[lines.length - 1] = candidate;
  }
  if (lines.length <= 3) return lines;
  return [lines[0] ?? '', lines[1] ?? '', fittedText(context, lines.slice(2).join(' '), width)];
}

function drawLectureTree(context: CanvasRenderingContext2D, talk: Presentation | null, presentations: readonly Presentation[], scrollOffset: number): void {
  const ordered = presentations.toSorted((a, b) => b.date.localeCompare(a.date));
  const selectedYear = talk?.date.slice(0, 4) ?? ordered[0]?.date.slice(0, 4);
  const years = [...new Set(ordered.map(item => item.date.slice(0, 4)))];
  const yearTalks = ordered.filter(item => item.date.startsWith(selectedYear ?? ''));

  context.fillStyle = '#182824';
  context.fillRect(0, 0, TREE_WIDTH, 900);
  context.save();
  context.beginPath();
  context.rect(0, 0, TREE_WIDTH, 900);
  context.clip();
  context.translate(0, -scrollOffset * 900);
  context.textBaseline = 'top';
  context.fillStyle = '#ADBEB3';
  context.font = '14px Arial';
  context.fillText('LECTURE ARCHIVE', 22, 22);
  const selectedYearIndex = Math.max(0, years.indexOf(selectedYear ?? ''));
  let yearTop = 50;
  for (const year of years.slice(0, selectedYearIndex)) {
    const count = ordered.filter(item => item.date.startsWith(year)).length;
    context.fillStyle = '#D3DED4';
    context.font = '17px Arial';
    context.fillText(`▸  ${year}`, 22, yearTop);
    context.fillStyle = '#93A399';
    context.font = '14px Arial';
    context.fillText(String(count), TREE_WIDTH - 34, yearTop + 2);
    yearTop += 40;
  }
  context.fillStyle = '#F6F3EA';
  context.font = '17px Arial';
  context.fillText(`▾  ${selectedYear ?? 'Talks'}`, 22, yearTop);
  context.fillStyle = '#93A399';
  context.font = '14px Arial';
  context.fillText(String(yearTalks.length), TREE_WIDTH - 34, yearTop + 2);

  let top = 90 + selectedYearIndex * 40;
  let previousMonth = '';
  for (const item of yearTalks) {
    const selected = item.id === talk?.id;
    const rowHeight = item.title.length > 65 ? 62 : 44;
    if (selected) {
      context.fillStyle = '#355A50'; context.fillRect(11, top, TREE_WIDTH - 22, rowHeight);
      context.fillStyle = '#D9C596'; context.fillRect(11, top, 3, rowHeight);
    }
    context.fillStyle = '#ADBEB3'; context.font = '13px Arial';
    const month = item.date.slice(0, 7);
    if (month !== previousMonth) {
      context.fillStyle = '#93A399'; context.font = '11px Arial';
      context.fillText(new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(new Date(`${item.date}T00:00:00Z`)), 19, top + (rowHeight - 32) / 2);
    }
    context.fillStyle = '#ADBEB3'; context.font = '14px Arial';
    context.fillText(String(Number(item.date.slice(8, 10))), 19, top + (rowHeight - (month !== previousMonth ? 32 : 18)) / 2 + (month !== previousMonth ? 14 : 0));
    previousMonth = month;
    context.fillStyle = selected ? '#FFFFFF' : '#D3DED4';
    context.font = `${selected ? '500 ' : ''}14px "Manrope Variable", "Avenir Next", sans-serif`;
    const titleLines = item.title.length > 65 ? wrappedText(context, item.title, TREE_WIDTH - 92) : [fittedText(context, item.title, TREE_WIDTH - 92)];
    titleLines.forEach((line, index) => context.fillText(line, 73, top + (item.venue ? 5 : 13) + index * 18));
    if (item.venue) {
      context.fillStyle = '#ADBEB3';
      context.font = '12px "Manrope Variable", "Avenir Next", sans-serif';
      context.fillText(fittedText(context, item.venue, TREE_WIDTH - 92), 73, top + 5 + titleLines.length * 18);
    }
    top += rowHeight;
  }

  const adjacentYears = years.slice(selectedYearIndex + 1, selectedYearIndex + 3);
  for (const year of adjacentYears) {
    if (top > 844) break;
    const count = ordered.filter(item => item.date.startsWith(year)).length;
    context.fillStyle = '#D3DED4';
    context.font = '17px Arial';
    context.fillText(`▸  ${year}`, 22, top);
    context.fillStyle = '#93A399';
    context.font = '14px Arial';
    context.fillText(String(count), TREE_WIDTH - 34, top + 2);
    top += 40;
  }
  context.restore();
}

export function useTvPresentationTexture({ ready, compact, cover, talk, presentations, treeScrollOffset = 0 }: Props) {
  // The first frame never depends on the lecture archive. Use the existing
  // small reader thumbnail even on desktop, never the full presentation.
  const preview = ready && !cover ? talkMedia.find(m => m.id === talk?.id)?.slides[0]?.thumbnail : undefined;
  const invalidate = useThree(state => state.invalidate);
  const gl = useThree(state => state.gl);
  const anisotropy = useThree(state => Math.min(4, state.gl.capabilities.getMaxAnisotropy()));
  // A phone opens the archive over the slide, so the unopened screen must not show a column the reader will drop.
  // The same compact breakpoint drives the loading poster, so the poster agrees with the live screen.
  const resolution = useRenderTier() === 'low' ? .5 : 1;
  const treeWidth = compact ? 0 : TREE_WIDTH;
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600 * resolution; canvas.height = 900 * resolution;
    canvas.getContext('2d')?.scale(resolution, resolution);
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.anisotropy = anisotropy;
    return result;
  }, [anisotropy,resolution]);
  const painted = useRef<CanvasTexture | null>(null);
  const staged = useRef(false);
  useFrame(() => {
    // A gesture can start between idle painting and the next GPU fence.
    // Keep the previous slide on the GPU until the first stationary draw.
    if (!staged.current || cameraMoving()) return;
    staged.current = false;
    texture.needsUpdate = true;
    gl.initTexture(texture);
  });
  const paint = useCallback(() => {
    const canvas: unknown = texture.image;
    if (!(canvas instanceof HTMLCanvasElement)) return;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create TV canvas');
    const media = talkMedia.find(item => item.id === talk?.id);
    const gallery = tvPhotoPages(media);
    const current = gallery.length ? photoPageIndex(gallery, cover) : Math.max(0, media?.slides.findIndex(slide => slide.src === cover) ?? 0);
    const page = cover ? gallery[current] : undefined;
    let remainingPhotos = page?.photos.length ?? 0;
    const photoBounds = { left: Infinity, top: Infinity, right: 0, bottom: 0 };
    const count = gallery.length || media?.slides.length || 0;
    const photos = media?.kind === 'photos';
    const publish = () => {
      // The initial poster handoff needs the first image immediately.
      // Later paints coalesce, even when the reader hides the TV mesh.
      if (painted.current === texture) staged.current = true;
      else texture.needsUpdate = true;
      invalidate();
    };
    let cancelled = false;
    const jobs: Array<() => void> = [];
    const schedule = (work: () => void) => {
      if (!cancelled) jobs.push(whenMotionIdle(work));
    };
    if (treeWidth) {
      drawLectureTree(context, talk, presentations, treeScrollOffset);
      if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => schedule(() => {
        drawLectureTree(context, talk, presentations, treeScrollOffset);
        publish();
      }));
    }
    // Leave the current slide on screen until the next page has pixels to show.
    let cleared = false;
    const clearPage = () => {
      if (cleared) return;
      cleared = true;
      context.fillStyle = page ? TV_PHOTO_BOARD.paper : photos ? '#17241F' : '#F6F3EA';
      context.fillRect(treeWidth, 0, 1600 - treeWidth, 900 - FOOTER_HEIGHT);
    };
    context.fillStyle = '#22312B';
    context.fillRect(treeWidth, 900 - FOOTER_HEIGHT, 1600 - treeWidth, FOOTER_HEIGHT);
    const images: HTMLImageElement[] = [];
    const load = (src: string, draw: (image: HTMLImageElement) => void) => {
      const image = new Image(); images.push(image);
      image.decoding = 'async';
      image.onload = () => schedule(() => {
        clearPage();
        draw(image);
        publish();
      });
      schedule(() => { image.src = src; });
    };
    if (page) {
      const board = containPhoto(TV_PHOTO_BOARD.width, TV_PHOTO_BOARD.height,
        { x: treeWidth, y: 0, width: 1600 - treeWidth, height: 900 - FOOTER_HEIGHT });
      for (const photo of page.photos) load(photo.slide.src, image => {
        const frame = photo.frame;
        const fitted = containPhoto(image.naturalWidth, image.naturalHeight, {
          x: board.x + frame.x * board.width, y: board.y + frame.y * board.height,
          width: frame.width * board.width, height: frame.height * board.height,
        });
        context.drawImage(image, fitted.x, fitted.y, fitted.width, fitted.height);
        photoBounds.left = Math.min(photoBounds.left, fitted.x); photoBounds.top = Math.min(photoBounds.top, fitted.y);
        photoBounds.right = Math.max(photoBounds.right, fitted.x + fitted.width); photoBounds.bottom = Math.max(photoBounds.bottom, fitted.y + fitted.height);
        remainingPhotos -= 1;
        if (!remainingPhotos) setWallTvContentEdges(sampleTvImageEdges(canvas, page.photos.map(item => item.slide.src).join('|'), {
          x: resolution*photoBounds.left, y: resolution*photoBounds.top, width: resolution*(photoBounds.right - photoBounds.left), height: resolution*(photoBounds.bottom - photoBounds.top),
        }));
      });
    } else if (cover) load(media?.slides[current]?.thumbnail ?? cover, image => {
      const areaWidth = 1600 - treeWidth - (photos ? 48 : 0);
      const areaHeight = 900 - FOOTER_HEIGHT - (photos ? 48 : 0);
      const scale = Math.min(areaWidth / image.naturalWidth, areaHeight / image.naturalHeight);
      const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
      context.drawImage(image, treeWidth + (1600 - treeWidth - width) / 2, (900 - FOOTER_HEIGHT - height) / 2, width, height);
      setWallTvContentEdges(sampleTvImageEdges(image, image.src));
    });
    else {
      clearPage();
      let fading = false;
      const record = eventRecord(talk, media?.role);
      if (count) record.materials = photos ? 'View photos' : 'View slides';
      drawTvEventRecord(context, record, compact, treeWidth);
      if (document.fonts.status !== 'loaded') void document.fonts.ready.then(() => schedule(() => {
        if (fading) return;
        drawTvEventRecord(context, record, compact, treeWidth);
        publish();
      }));
      setWallTvContentEdges(TV_DARK_EDGES);
      if (preview) schedule(() => {
        const image = new Image();
        images.push(image);
        image.decoding = 'async';
        image.fetchPriority = 'low';
        image.onload = () => schedule(() => {
          fading = true;
          const width = 1600 - treeWidth, height = 900 - FOOTER_HEIGHT;
          const rect = containPhoto(image.naturalWidth, image.naturalHeight, { x: treeWidth, y: 0, width, height });
          const start = performance.now();
          const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220;
          const fade = () => {
            const alpha = duration ? Math.min(1, (performance.now()-start)/duration) : 1;
            if (alpha < 1) drawTvEventRecord(context, record, compact, treeWidth);
            context.save();
            context.globalAlpha = alpha;
            context.fillStyle = '#17241F';
            // Fade the letterbox and the picture independently, keeping the caption intact.
            const dx = rect.x-treeWidth, dy = rect.y;
            context.fillRect(treeWidth,0,width,dy);
            context.fillRect(treeWidth,height-dy,width,dy);
            context.fillRect(treeWidth,dy,dx,rect.height);
            context.fillRect(treeWidth+width-dx,dy,dx,rect.height);
            context.drawImage(image,rect.x,rect.y,rect.width,rect.height);
            context.restore();
            publish();
            if (alpha < 1) schedule(fade);
            else setWallTvContentEdges(sampleTvImageEdges(image, preview));
          };
          schedule(fade);
        });
        image.src = preview;
      });
    }
    context.textBaseline = 'top';
    context.fillStyle = '#F6F3EA';
    context.font = '500 17px "Manrope Variable", "Avenir Next", sans-serif';
    context.fillText(fittedText(context, talk?.topic || talk?.title || 'Talks & teaching', 1471 - treeWidth), treeWidth + 17, 827);
    context.fillStyle = '#C3D0C7';
    context.font = '14px "Manrope Variable", "Avenir Next", sans-serif';
    context.fillText(fittedText(context, talk?.date ?? '', 1471 - treeWidth), treeWidth + 17, 855);
    context.fillStyle = '#D3DED4';
    context.font = '17px "Manrope Variable", "Avenir Next", sans-serif';
    context.fillText(count ? `${current + 1} / ${count}` : 'Record', 1510, 836);
    context.font = '14px "Manrope Variable", "Avenir Next", sans-serif';
    context.fillText(count ? (page ? `${media?.slides.length} photos` : photos ? 'Photos' : 'Slides') : 'Event', 1510, 861);
    publish();
    return () => {
      cancelled = true;
      jobs.forEach(cancel => cancel());
      images.forEach(image => { image.onload = null; });
    };
  }, [texture, resolution, cover, preview, talk, presentations, treeScrollOffset, treeWidth, compact, invalidate]);
  useLayoutEffect(() => {
    if (painted.current !== texture) {
      const dispose = paint();
      painted.current = texture;
      return dispose;
    }
    let clean: (() => void) | undefined;
    const cancel = whenMotionIdle(() => { clean = paint(); });
    return () => { cancel(); clean?.(); };
  }, [texture, paint]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
