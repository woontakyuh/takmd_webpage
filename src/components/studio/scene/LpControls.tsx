import { Html } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef, type KeyboardEvent, type SyntheticEvent } from 'react';
import { OfficeIcon } from '../OfficeIcon';
import { ALBUM_IDS, MUSIC_ALBUMS, type AlbumId } from './MusicAlbums';
import { PlaybackGlyph } from './PlaybackGlyph';
import { coverFlow } from './LpRack';
import { stereoTracks, type useStereo } from './useStereo';
import './lp.css';

type Props = {
  readonly album: AlbumId;
  readonly pendingCover?: HTMLImageElement;
  readonly hovered: AlbumId | null;
  readonly selected: boolean;
  readonly player: ReturnType<typeof useStereo>;
  readonly flip: (delta: number) => void;
  readonly preview: (id: AlbumId | null) => void;
  readonly pick: (id: AlbumId) => void;
  readonly select: () => void;
  readonly back: () => void;
  readonly close: () => void;
  readonly play: (trackIndex: number) => void;
};

const stop = (event: SyntheticEvent) => event.stopPropagation();
const digits = (n: number) => String(n).padStart(2, '0');

function Arrow({ forward = false }: { readonly forward?: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={forward ? 'm9 5 7 7-7 7' : 'm15 5-7 7 7 7'} />
  </svg>;
}

function keepFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== 'Tab') return;
  const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled');
  const first = buttons[0], last = buttons[buttons.length - 1];
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

type Layout = { readonly layout: ReturnType<typeof coverFlow> };

function PendingFace({ image, index, active, layout }: { image: HTMLImageElement; index: number; active: boolean } & Layout) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const draw = () => canvas.current?.getContext('2d')?.drawImage(image,
      index % 4 * 112, Math.floor(index / 4) * 112, 112, 112, 0, 0, 112, 112);
    if (image.naturalWidth) draw();
    else image.addEventListener('load', draw, { once: true });
    return () => image.removeEventListener('load', draw);
  }, [image, index]);
  const { angle, size } = layout[index];
  return <canvas ref={canvas} width={112} height={112} aria-hidden="true"
    style={{ width: size, height: size, transform: active ? 'scale(1.1)' : `rotate(${angle}rad)` }} />;
}

function AlbumIndex({ album, player, preview, pick, layout, pendingCover }: Pick<Props, 'album' | 'player' | 'preview' | 'pick' | 'pendingCover'> & Layout) {
  return <div className="lp-index" role="group" aria-label="Albums">
    {ALBUM_IDS.map((id, index) => {
      const { album: title, artist } = MUSIC_ALBUMS[id];
      const { x, y, size, pitch } = layout[index];
      return <button key={id} data-lp-id={id} type="button" aria-current={id === album || undefined}
        style={{ left: x - (pitch - 4) / 2, top: y - size / 2, width: pitch - 4, height: size }}
        data-playing={player.active && stereoTracks[player.index].albumId === id || undefined}
        aria-label={`${title} · ${artist}`} onClick={() => pick(id)}
        onPointerEnter={event => { if (event.pointerType === 'mouse' && !event.buttons) preview(id); }}
        onPointerLeave={() => preview(null)}
        onFocus={event => { if (event.currentTarget.matches(':focus-visible')) preview(id); }} onBlur={() => preview(null)}>
        {pendingCover && <PendingFace image={pendingCover} index={index} active={album === id} layout={layout} />}
        <span>
          <strong>{title.replace(/ (?:\(Deluxe Edition\)|\[Special Repackage\])$/, '')}</strong>
          <small>{artist}</small>
        </span>
      </button>;
    })}
  </div>;
}

function RackPanel({ album, hovered, selected, player, flip, preview, pick, select, back, close, play, layout, pendingCover }: Props & Layout) {
  const primary = useRef<HTMLButtonElement>(null);
  const currentAlbum = selected ? album : hovered ?? album;
  const record = MUSIC_ALBUMS[currentAlbum];
  const currentAlbumLoaded = stereoTracks[player.index]?.albumId === album;
  const first = currentAlbumLoaded ? player.index : stereoTracks.findIndex(track => track.albumId === album);
  const playing = player.active && currentAlbumLoaded;
  const counter = `${digits(ALBUM_IDS.indexOf(currentAlbum) + 1)} / ${digits(ALBUM_IDS.length)}`;

  useLayoutEffect(() => {
    const previous = document.activeElement;
    return () => {
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        const trigger = previous instanceof HTMLElement && previous.isConnected && previous !== document.body
          ? previous : document.querySelector<HTMLElement>('[aria-label="Inspect LP rack"]');
        trigger?.focus({ preventScroll: true });
      });
    };
  }, []);
  useLayoutEffect(() => { primary.current?.focus({ preventScroll: true }); }, [selected]);

  return <div className="lp-rack" data-selected={selected} data-album={album} role="dialog" aria-label="LP rack"
    aria-modal="true" onPointerDown={stop} onPointerUp={stop} onPointerMove={stop} onWheel={stop}
    onClick={event => {
      stop(event);
      if (event.target === event.currentTarget) close();
    }} onDoubleClick={stop} onKeyDown={keepFocus}>
    <button className="lp-close" type="button" aria-label="Close LP rack" onClick={close}><OfficeIcon name="close" /></button>
    {!selected && <AlbumIndex player={player} album={currentAlbum} preview={preview} pick={pick} layout={layout} pendingCover={pendingCover} />}
    {selected ? <section className="lp-booklet" aria-label={record.album}>
      <header>
        <button className="lp-back" type="button" aria-label="Back to albums" onClick={back}><Arrow />Albums</button>
        <span className="lp-count">LP &nbsp;{counter}</span>
      </header>
      <div className="lp-release">
        <img key={record.cover} className="lp-cover" src={record.cover} alt={`${record.album} album cover`} decoding="async" />
        <div className="lp-meta">
          <h2>{record.album}</h2>
          <p>{record.artist} · {record.year}</p>
          <button ref={primary} className="lp-action" type="button" disabled={first < 0}
            aria-label={playing ? 'Pause album' : 'Play album'} onClick={() => playing ? player.toggle() : play(first)}>
            <PlaybackGlyph playing={playing} />{playing ? 'Pause' : 'Play album'}
          </button>
          {player.status === 'error' && stereoTracks[player.index]?.albumId === album &&
            <span role="alert">Couldn’t play. Press play to retry.</span>}
        </div>
      </div>
      <ol key={album} className="lp-tracks" aria-label="Album tracks">
        {record.tracks.map(track => {
          const index = stereoTracks.findIndex(item => item.albumId === album && item.number === track.number);
          const current = playing && player.index === index;
          const label = index < 0 ? `${track.title}, unavailable` : `${current ? 'Pause' : 'Play'} ${track.title}`;
          return <li key={track.number}>
            <button type="button" disabled={index < 0} data-track={track.number} aria-label={label}
              aria-current={current || undefined} onClick={() => current ? player.toggle() : play(index)}>
              <span className="lp-number">{digits(track.number)}</span>
              <span>{track.title}</span>
              {index >= 0 && <PlaybackGlyph playing={current} />}
            </button>
          </li>;
        })}
      </ol>
    </section> : <div className="lp-strip">
      <button type="button" aria-label="Previous album" onClick={() => flip(-1)}><Arrow /></button>
      <div className="lp-caption" aria-live="polite" aria-atomic="true">
        <span className="lp-count">{counter}</span>
        <strong>{record.album}</strong>
        <small>{record.artist} · {record.year}</small>
      </div>
      <button type="button" aria-label="Next album" onClick={() => flip(1)}><Arrow forward /></button>
      <button ref={primary} className="lp-action" type="button" aria-label="Select album" onClick={select}>View tracks</button>
    </div>}
  </div>;
}

export function LpControls(props: Props) {
  const { width, height } = useThree(state => state.size);
  return <Html fullscreen zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}
    calculatePosition={(_object, _camera, size) => [size.width / 2, size.height / 2]}>
    <RackPanel {...props} layout={coverFlow(width, height)} />
  </Html>;
}
