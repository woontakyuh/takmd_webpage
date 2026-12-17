import { Html } from '@react-three/drei';
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { OfficeIcon } from '../OfficeIcon';
import { PlaybackGlyph } from './PlaybackGlyph';
import { stereoTracks, type useStereo } from './useStereo';
import './stereo.css';

const TonePanel = lazy(() => import('./ReceiverControls').then(module => ({ default: module.TonePanel })));

type Player = ReturnType<typeof useStereo>;

function Transport({ player }: { readonly player: Player }) {
  const [volumeOpen, setVolumeOpen] = useState(false);
  const volumeControl = useRef<HTMLDivElement>(null);
  const volumeId = useId();
  useEffect(() => {
    if (!volumeOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !volumeControl.current?.contains(event.target)) setVolumeOpen(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    return () => document.removeEventListener('pointerdown', dismiss, true);
  }, [volumeOpen]);
  const canPause = player.active;
  const label = canPause ? 'Pause music' : 'Play music';
  const level = Math.round(player.volume / 90 * 100) + '%';
  return <>
    <button className="office-music-toggle" type="button" title={label} aria-label={label}
      onClick={player.toggle}><PlaybackGlyph playing={canPause} /></button>
    <div ref={volumeControl} className="office-music-volume"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setVolumeOpen(false); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && volumeOpen) {
          event.stopPropagation();
          setVolumeOpen(false);
          volumeControl.current?.querySelector('button')?.focus();
        }
      }}>
      <button className="office-music-toggle" type="button" aria-label="Music volume controls" title="Volume"
        aria-expanded={volumeOpen} aria-controls={volumeId} onClick={() => setVolumeOpen(value => !value)}>
        <OfficeIcon name={player.volume === 0 ? 'muted' : 'volume'} />
      </button>
      {volumeOpen && <div id={volumeId} className="office-music-volume-popup" role="group" aria-label="Music volume">
        <input style={{ '--volume-level': level } as CSSProperties} type="range" min="0" max="90" step="1"
          aria-label="Music volume" aria-orientation="vertical" aria-valuetext={level} value={player.volume}
          onChange={event => player.changeVolume(event.currentTarget.valueAsNumber)}
          onKeyDown={event => {
            if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
              event.preventDefault();
              player.changeVolume(player.volume + (event.key === 'ArrowUp' ? 1 : -1));
            }
          }} />
      </div>}
    </div>
    {canPause && player.status !== 'playing' && <span className="stereo-error" role="status">
      {player.status === 'needle-down' ? 'Loading music…' : 'Cueing record…'}
    </span>}
    {player.status === 'error' && <span className="stereo-error" role="alert">Couldn’t play. Press play to retry.</span>}
  </>;
}

export function StereoControls({ player, focused, close, browse, equalizing, toggleEQ }: {
  readonly equalizing: boolean; readonly toggleEQ: () => void;
  readonly browse: () => void;
  readonly player: Player; readonly focused: boolean; readonly close: () => void;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => { setHost(document.getElementById('office-music-control')); }, []);
  const portal = useMemo(() => ({ current: host! }), [host]);
  const track = stereoTracks[player.index];
  const title = [track.title, track.artist].join(' · ');
  if (focused) return <Html key="inspection" fullscreen zIndexRange={[35, 30]} style={{ pointerEvents: 'none' }}
    calculatePosition={(_object, _camera, viewport) => [viewport.width / 2, viewport.height / 2]}>
    <button className="whisky-lecture-close" type="button" aria-label="Close stereo" onClick={close}><OfficeIcon name="close" /></button>
    <div className="stereo-panel" role="group" aria-label="Vintage stereo" onPointerDown={event => event.stopPropagation()}
      onPointerUp={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      <button type="button" aria-label="Browse LPs" title="Browse LPs" onClick={browse}>LPs</button>
      <select aria-label="Choose track" value={player.index} onChange={event => player.play(Number(event.currentTarget.value))}>
        {stereoTracks.map((item, index) => <option key={item.src} value={index}>{item.title} · {item.artist}</option>)}
      </select>
      <button type="button" aria-label="Previous track" onClick={() => player.play(player.index - 1)}>
        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M6 5v14m12-14L8 12l10 7Z" /></svg>
      </button>
      <Transport player={player} />
      <Suspense fallback={null}><TonePanel player={player} open={equalizing} toggle={toggleEQ} /></Suspense>
      <button type="button" aria-label="Next track" onClick={() => player.play(player.index + 1)}>
        <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true"><path d="M18 5v14M6 5l10 7-10 7Z" /></svg>
      </button>
    </div>
  </Html>;
  if (!host) return null;
  return <Html key="toolbar" portal={portal} wrapperClass="office-music-portal" calculatePosition={() => [0, 0]}
    onOcclude={() => undefined} zIndexRange={[2, 1]}>
    <div className="office-music" onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}>
      <Transport player={player} />
      {player.status === 'playing' && <div className="office-music-title" role="status" aria-label={`Now playing: ${title}`}>
        <div className="office-music-marquee" key={title} style={{ '--track-duration': `${Math.max(12, title.length * .28)}s` } as CSSProperties} aria-hidden="true">
          <span>{title}</span><span>{title}</span>
        </div>
      </div>}
    </div>
  </Html>;
}
