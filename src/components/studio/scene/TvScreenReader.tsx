import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { talkMedia } from '../collection';
import { publicHighResolutionSlide } from '../publicSlideSource';
import { OfficeIcon } from '../OfficeIcon';
import type { Presentation, TalkSlide } from '../types';
import { photoPageIndex, tvPhotoPages } from '../tvPhotoGallery';
import { useRenderTier } from './Device';
import { tvReadingSize, WALL_TV } from './config';
import { TvLectureTree } from './TvLectureTree';
import { TvPhotoGallery } from './TvPhotoGallery';
import { TvEventRecord } from './TvEventRecord';
import { eventRecord } from './tvEventRecordModel';
import '../tv-screen-reader.css';

type Props = {
  readonly active: boolean;
  readonly compact: boolean;
  readonly hovered: boolean;
  readonly talk: Presentation | null;
  readonly slide: TalkSlide | null;
  readonly presentations: readonly Presentation[];
  readonly onTalk: (id: string | null) => void;
  readonly onSlide: (index: number) => void;
  readonly onClose: () => void;
  readonly treeScrollOffset?: number;
  readonly onTreeScrollOffset?: (offset: number) => void;
};

export function TvScreenReader({ active, compact, hovered, talk, slide, presentations, onTalk, onSlide, onClose, treeScrollOffset, onTreeScrollOffset }: Props) {
  const size = useThree(state => state.size);
  const width = tvReadingSize(size.width, size.height);
  const small = compact;
  const contentStyle: CSSProperties & { readonly '--tv-control-scale': number } = {
    width: 1600, height: 900, transform: `scale(${width / 1600})`, transformOrigin: 'top left', '--tv-control-scale': 1600 / width,
  };
  const [railOpen, setRailOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  // A phone screen is too narrow to keep the archive beside the slide, so it opens over the slide instead.
  const [treeOpen, setTreeOpen] = useState(false);
  const [loadedSource, setLoadedSource] = useState('');
  const [failedSource, setFailedSource] = useState('');
  const reader = useRef<HTMLElement>(null);
  const focusClose = useCallback((button: HTMLButtonElement | null) => {
    if (!button || !active) return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      button.focus({ preventScroll: true });
      observer.disconnect();
    });
    observer.observe(button);
    return () => observer.disconnect();
  }, [active]);
  const media = talkMedia.find(item => item.id === talk?.id);
  const slides = media?.slides ?? [];
  const gallery = tvPhotoPages(media);
  const sourceIndex = Math.max(0, slides.findIndex(item => item.src === slide?.src));
  const current = gallery.length ? photoPageIndex(gallery, slide?.src) : sourceIndex;
  const currentPage = gallery[current];
  const count = gallery.length || slides.length;
  const activeSlide = slides[sourceIndex];
  const showPage = (index: number) => {
    if (!slide && talk) onTalk(talk.id);
    onSlide(gallery[index]?.sourceIndex ?? index);
  };
  // Avoid decoding a 4K page on a software renderer when the regular
  // slide already covers the physical width of the entire TV.
  const low = useRenderTier() === 'low';
  const useHD = !small && (!low || (activeSlide?.width ?? 0) < width * window.devicePixelRatio);
  const source = activeSlide && (useHD && media?.kind === 'full' ? publicHighResolutionSlide(activeSlide) ?? activeSlide.src : activeSlide.src);
  const photos = media?.kind === 'photos';
  const record = eventRecord(talk, media?.role);
  const close = onClose;

  useEffect(() => {
    if (!active) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [active, onClose]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'Escape') { event.preventDefault(); close(); return; }
      if (event.target instanceof HTMLElement && event.target.closest('select, input, textarea, .tv-lecture-tree')) return;
      const next = event.key === 'ArrowRight' ? current + 1 : event.key === 'ArrowLeft' ? current - 1
        : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
      if (next === null) return;
      event.preventDefault();
      if (next >= 0 && next < count) showPage(next);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, close, current, showPage, count]);

  useEffect(() => {
    if (!active) return;
    reader.current?.querySelector('.tv-screen-thumbnails [aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [active, current, railOpen, talk?.id]);

  // Keep the prepared reader out of view until the camera faces the TV head-on.
  // Drei's CSS 3D transform mode is avoided: WebKit rasterises its metre-scaled layer at that tiny scale, leaving Safari a blank screen.
  return <Html wrapperClass="tv-screen-portal" center pointerEvents={active ? 'auto' : 'none'} style={{ visibility: active ? 'visible' : 'hidden', pointerEvents: active ? 'auto' : 'none' }}
    distanceFactor={WALL_TV.screenWidth * size.height / width} position={[0, .003, WALL_TV.depth / 2 + .0012]} zIndexRange={[20, 16]} occlude={active}>
    <section ref={reader} className="tv-screen-reader" aria-label="Wall TV reader" data-small={small} data-rail={railOpen} data-active={active} data-hovered={hovered} inert={!active} data-info={infoOpen} data-short-wide={size.width > size.height && size.height < 560}
      data-talk={talk?.id} data-tree={treeOpen} style={{ width, height: width * WALL_TV.screenHeight / WALL_TV.screenWidth }}
      onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
      {active && <header className="tv-screen-header">
        <button ref={focusClose} onClick={close} aria-label="Close and return to office"><OfficeIcon name="close" /></button>
        {small
          ? <button className="tv-screen-title tv-screen-archive-toggle" aria-controls="tv-lecture-archive" aria-expanded={treeOpen}
            onClick={() => { setTreeOpen(value => !value); setRailOpen(false); setInfoOpen(false); }}>
            {talk?.title || 'Talks & teaching'}<span aria-hidden="true">{treeOpen ? ' ▴' : ' ▾'}</span>
          </button>
          : <span className="tv-screen-title">{talk?.title || 'Talks & teaching'}</span>}
        {small && count > 1 && <button aria-label="Toggle slide thumbnails" aria-expanded={railOpen} onClick={() => { setRailOpen(value => !value); setInfoOpen(false); setTreeOpen(false); }}>Slides</button>}
        <button aria-label="Show lecture information" aria-expanded={infoOpen} onClick={() => { setInfoOpen(value => !value); setRailOpen(false); setTreeOpen(false); }}>About</button>
      </header>}
      <div className="tv-screen-content" style={contentStyle}>
        <TvLectureTree id="tv-lecture-archive" presentations={presentations} selected={talk?.id} scrollOffset={treeScrollOffset} onScrollOffset={onTreeScrollOffset}
          onSelect={id => { onTalk(id); setRailOpen(false); setInfoOpen(false); setTreeOpen(false); }} />
        <div className="tv-screen-stage">
        <div className="tv-screen-image" data-photos={photos}>
          {currentPage ? <TvPhotoGallery key={`${talk?.id}-${current}`} page={currentPage} /> : activeSlide && source ? <>
            <img key={source} src={source} alt={activeSlide.caption} width={activeSlide.width ?? 1920} height={activeSlide.height ?? 1080}
              draggable={false} decoding="async" fetchPriority="high" onLoad={() => setLoadedSource(source)} onError={() => setFailedSource(source)} />
            {loadedSource !== source && <span className="tv-screen-loading" role="status">{failedSource === source ? 'Image unavailable. Please try another slide.' : 'Loading image…'}</span>}
          </> : <TvEventRecord record={record} compact={small} />}
          {count > 1 && <>
            <button className="tv-page-arrow tv-page-arrow-previous" aria-label={currentPage ? 'Previous gallery slide' : photos ? 'Previous event photo' : 'Previous presentation slide'}
              disabled={current === 0} onClick={() => showPage(current - 1)}>‹</button>
            <button className="tv-page-arrow tv-page-arrow-next" aria-label={currentPage ? 'Next gallery slide' : photos ? 'Next event photo' : 'Next presentation slide'}
              disabled={current >= count - 1} onClick={() => showPage(current + 1)}>›</button>
          </>}
        </div>
        {railOpen && count > 1 && <nav className="tv-screen-thumbnails" aria-label={currentPage ? 'Gallery slides' : photos ? 'Event photos' : 'Presentation slides'}>
          {gallery.length ? gallery.map((page, index) => <button key={page.sourceIndex} aria-label={`Show gallery slide ${index + 1}`}
            aria-current={index === current ? 'page' : undefined} onClick={() => { showPage(index); setRailOpen(false); }}>
            <TvPhotoGallery page={page} thumbnail /><span>{index + 1}</span>
          </button>) : slides.map((item, index) => <button key={item.src} aria-label={`${photos ? 'Show event photo' : 'Show presentation slide'} ${index + 1}`}
            aria-current={index === current ? 'page' : undefined} onClick={() => { showPage(index); setRailOpen(false); }}>
            <img src={item.thumbnail ?? item.src} alt="" width={160} height={90} loading="lazy" decoding="async" /><span>{index + 1}</span>
          </button>)}
        </nav>}
        {infoOpen && <article className="tv-screen-details" aria-label="Lecture information">
          <p>{[talk?.date, record.role].filter(Boolean).join(' · ')}</p>
          <h2>{talk?.topic || talk?.title}</h2><p>{talk?.title}</p><p>{talk?.venue}</p>
          {currentPage ? <p>{currentPage.caption}</p> : activeSlide && <p>{activeSlide.caption}</p>}
          {!slides.length && <p>{record.statusLabel} · {record.materials}</p>}
        </article>}
        <footer className="tv-screen-context">
          <div><strong>{talk?.topic || talk?.title}</strong><span>{talk?.date}</span></div>
          <button disabled={count < 2} aria-label="Toggle slide thumbnails" aria-expanded={railOpen}
            onClick={() => { setRailOpen(value => !value); setInfoOpen(false); setTreeOpen(false); }}>
            <span role="status">{count ? `${current + 1} / ${count}` : 'Record'}</span><small>{count ? currentPage ? `${slides.length} photos` : photos ? 'Photos' : 'Slides' : 'Event'}</small>
          </button>
        </footer>
        </div>
      </div>
    </section>
  </Html>;
}
