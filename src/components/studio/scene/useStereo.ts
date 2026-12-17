import { useEffect, useRef, useState } from 'react';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import { clampDial, readSettings, receiverGraph, storageKey, type Dial, type Settings } from './receiver';
import { speakerBass } from './speakerBass';
import { trackAudio } from './MusicTracks';

export const stereoTracks = ALBUM_IDS.flatMap(id => {
  const album = MUSIC_ALBUMS[id];
  return album.tracks.flatMap(track => {
    const src = trackAudio(id, track.number);
    return src ? [{ src, albumId: id, number: track.number, title: track.title, artist: album.artist, album: album.album }] : [];
  });
});

type Playback = 'paused' | 'cueing' | 'needle-down' | 'playing' | 'error';

function createPlayer() {
  const audio = document.createElement('audio');
  audio.hidden = true;
  audio.dataset.officeMusic = 'true';
  document.body.append(audio);
  // A gain node keeps the slider usable on phones that ignore media element volume.
  const context = typeof AudioContext === 'undefined' ? null : new AudioContext();
  const envelope = context?.createGain();
  const gain = context?.createGain();
  if (envelope) envelope.gain.value = 0;
  const tune = context && envelope && gain ? receiverGraph(context, audio, envelope, gain) : null;
  let bass: ReturnType<typeof speakerBass> | undefined;
  return {
    audio, context,
    readBass(channel: number) {
      if (!gain || context?.state !== 'running' || audio.paused || audio.muted || !audio.volume) return null;
      bass ??= speakerBass(gain);
      return bass(channel);
    },
    output(open: boolean) {
      if (!envelope || !context) {
        audio.muted = !open;
        return;
      }
      const now = context.currentTime;
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.value = 0;
      envelope.gain.setValueAtTime(0, now);
      if (open) envelope.gain.linearRampToValueAtTime(1, now + .2);
    },
    apply(settings: Settings, initial = false) {
      if (tune) tune(settings, initial);
      else audio.volume = settings.volume / 90;
    },
    dispose() {
      audio.onpause = audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.remove();
      void context?.close();
    },
  };
}

export type RecordCue = { id: number; transfer: boolean; resume: boolean };

export function useStereo() {
  const media = useRef<ReturnType<typeof createPlayer> | null>(null);
  const request = useRef(0);
  const onDeck = useRef<typeof stereoTracks[number]['albumId'] | null>(stereoTracks[0].albumId);
  const landing = useRef<(() => void) | null>(null);
  const [cue, setCue] = useState<RecordCue>({ id: 0, transfer: false, resume: false });
  const [index, setIndex] = useState(0);
  const [settings, setSettings] = useState(readSettings);
  const current = useRef(settings);
  const [status, setStatus] = useState<Playback>('paused');
  const active = status === 'cueing' || status === 'needle-down' || status === 'playing';

  function stop(reason: 'paused' | 'error' = 'paused') {
    request.current++;
    landing.current = null;
    media.current?.output(false);
    media.current?.audio.pause();
    setStatus(reason);
  }

  useEffect(() => {
    const pause = () => stop();
    const pauseForVideo = (event: Event) => {
      if (event.target instanceof HTMLVideoElement && event.target.dataset.officeMemory === 'proposal') pause();
    };
    window.addEventListener('pagehide', pause);
    document.addEventListener('play', pauseForVideo, true);
    return () => {
      window.removeEventListener('pagehide', pause);
      document.removeEventListener('play', pauseForVideo, true);
      request.current++;
      landing.current = null;
      media.current?.dispose();
      media.current = null;
    };
  }, []);

  function needleDown(id: number) {
    if (id !== request.current || !landing.current) return;
    setStatus('needle-down');
    landing.current();
    landing.current = null;
  }

  function play(next: number, fromRack = false, resume = false) {
    const id = ++request.current;
    const selected = (next + stereoTracks.length) % stereoTracks.length;
    const { src, albumId } = stereoTracks[selected];
    const transfer = fromRack || onDeck.current !== albumId;
    if (transfer) onDeck.current = null;
    setIndex(selected);
    setCue({ id, transfer, resume });
    setStatus('cueing');
    if (!media.current) {
      media.current = createPlayer();
      media.current.apply(current.current, true);
    }
    const player = media.current;
    const { audio, context } = player;
    const fail = () => { if (id === request.current) stop('error'); };
    player.output(false);
    audio.onpause = null;
    audio.pause();
    audio.onerror = () => { if (audio.error) fail(); };
    audio.onended = () => {
      if (id === request.current && audio.ended) play(selected + 1);
    };
    if (audio.getAttribute('src') !== src || audio.error) audio.src = src;
    const offset = resume ? audio.currentTime : 0;
    if (audio.currentTime !== offset) audio.currentTime = offset;
    const ready = context?.resume();
    const primed = audio.play().then(() => {
      if (id !== request.current) return;
      audio.pause();
      audio.currentTime = offset;
    });
    const landed = new Promise<void>(resolve => {
      landing.current = () => {
        onDeck.current = albumId;
        resolve();
      };
    });
    void Promise.all([ready, primed, landed]).then(async () => {
      if (id !== request.current) return;
      audio.currentTime = offset;
      await audio.play();
      if (id !== request.current) return;
      if (audio.paused) return stop();
      audio.onpause = () => {
        if (audio.paused && !audio.ended && !audio.error && id === request.current) stop();
      };
      player.output(true);
      setStatus('playing');
    }).catch(fail);
  }

  function toggle() {
    if (active) return stop();
    play(index, false, status === 'paused' && (media.current?.audio.currentTime ?? 0) > 0);
  }

  function update(patch: Partial<Settings>) {
    const next = { ...current.current, ...patch };
    current.current = next;
    media.current?.apply(next);
    setSettings(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { return; }
  }

  function tune(name: Dial, value: number) {
    const clamped = clampDial(name, value);
    if (current.current[name] !== clamped) update({ [name]: clamped });
  }

  const readBass = status === 'playing' && settings.volume ? media.current?.readBass : undefined;
  return { readBass, status, active, cue, needleDown, index, play, toggle, settings, tune,
    toggleLoudness: () => update({ loudness: !current.current.loudness }),
    volume: settings.volume, changeVolume: (value: number) => tune('volume', value) };
}
