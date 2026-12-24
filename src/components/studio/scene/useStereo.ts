import { useEffect, useRef, useState } from 'react';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import { clampDial, readSettings, receiverGraph, storageKey, type Dial, type Settings } from './receiver';
import { RecordCue } from './recordCue';
import { speakerBass } from './speakerBass';
import { trackAudio } from './MusicTracks';

export const stereoTracks = ALBUM_IDS.flatMap(id => {
  const album = MUSIC_ALBUMS[id];
  return album.tracks.flatMap(track => {
    const src = trackAudio(id, track.number);
    return src ? [{ src, albumId: id, number: track.number, title: track.title, artist: album.artist, album: album.album }] : [];
  });
});

type Playback = 'paused' | 'fading' | 'cueing' | 'needle-down' | 'playing' | 'error';

function createPlayer(settings: Settings) {
  const context = typeof AudioContext === 'undefined' ? null : new AudioContext();
  const envelope = context?.createGain();
  const volume = context?.createGain();
  const fisher = context && volume ? receiverGraph(context, volume) : null;
  fisher?.tune(settings, true);
  let bass: ReturnType<typeof speakerBass> | undefined;
  let level = settings.volume / 90;

  // Both media elements feed the same Fisher and analyser. The spare input is
  // created only for overlap: it primes at zero gain while the old one fades.
  function input(gate = context?.createGain()) {
    const audio = document.createElement('audio');
    audio.hidden = true;
    audio.preload = 'auto';
    document.body.append(audio);
    if (context && gate && fisher) {
      gate.gain.value = 0;
      context.createMediaElementSource(audio).connect(gate).connect(fisher.input);
    } else audio.muted = true;
    function ramp(to: number, seconds: number) {
      if (!gate || !context) {
        audio.muted = !to;
        audio.volume = level;
        return;
      }
      const now = context.currentTime;
      const value = gate.gain.value;
      gate.gain.cancelScheduledValues(now);
      gate.gain.setValueAtTime(seconds ? value : to, now);
      if (seconds) gate.gain.linearRampToValueAtTime(to, now + seconds);
    }
    function silence() {
      audio.onpause = audio.onended = audio.onerror = null;
      ramp(0, 0);
      audio.pause();
    }
    return { audio, gate, ramp, silence };
  }

  let current = input(envelope);
  let spare: typeof current | undefined;
  let fading = false;
  let open = false;
  function finishFade() {
    if (fading) spare?.silence();
    fading = false;
  }
  return {
    get audio() { return current.audio; },
    get fading() { return fading; },
    // AudioParam advances on the audio thread. Wait for its zero crossing
    // before lifting the stylus, even if the render clock is one block ahead.
    get tailSilent() {
      return !fading || context?.state !== 'running' || !spare?.gate?.gain.value;
    },
    readBass(channel: number) {
      const audio = fading ? spare!.audio : current.audio;
      if (!volume || context?.state !== 'running' || audio.paused || audio.muted || !audio.volume) return null;
      bass ??= speakerBass(volume);
      return bass(channel);
    },
    prepare(src: string, resume: boolean, valid: () => boolean, fail: (reason?: unknown) => void, ended: () => void, started: () => void) {
      if (open && !current.audio.paused && !current.audio.ended) {
        current.audio.onpause = current.audio.onended = current.audio.onerror = null;
        current.ramp(0, .25);
        delete current.audio.dataset.officeMusic;
        const next = spare ?? input();
        spare = current;
        current = next;
        fading = true;
      }
      open = false;
      current.silence();
      const { audio } = current;
      audio.dataset.officeMusic = 'true';
      audio.onerror = () => { if (audio.error && valid()) fail(); };
      const offset = resume && audio.getAttribute('src') === src ? audio.currentTime : 0;
      if (audio.getAttribute('src') !== src || audio.error) audio.src = src;
      if (audio.currentTime !== offset) audio.currentTime = offset;
      // Keep both unlock calls synchronous with the gesture on iOS. The
      // second play is gated by readiness AND the current stylus contact.
      const ready = context?.resume();
      const primed = audio.play().then(() => {
        if (!valid()) return;
        audio.pause();
        audio.currentTime = offset;
      });
      const loaded = Promise.all([ready, primed]);
      void loaded.catch(fail);
      return () => {
        void loaded.then(async () => {
          if (!valid()) return;
          audio.currentTime = offset;
          await audio.play();
          if (!valid()) return;
          if (audio.paused) return fail();
          audio.onpause = () => {
            if (audio.paused && !audio.ended && !audio.error && valid()) fail('paused');
          };
          audio.onended = () => { if (audio.ended && valid()) ended(); };
          current.ramp(1, .2);
          open = true;
          started();
        }).catch(fail);
      };
    },
    finishFade,
    apply(next: Settings) {
      level = next.volume / 90;
      if (fisher) fisher.tune(next);
      else current.audio.volume = level;
    },
    stop() {
      finishFade();
      current.silence();
      open = false;
    },
    dispose() {
      for (const source of [current, spare]) {
        if (!source) continue;
        source.silence();
        source.audio.removeAttribute('src');
        source.audio.load();
        source.audio.remove();
      }
      void context?.close();
    },
  };
}

export function useStereo() {
  const media = useRef<ReturnType<typeof createPlayer> | null>(null);
  const [cue] = useState(() => new RecordCue());
  const landing = useRef<(() => void) | null>(null);
  const [index, setIndex] = useState(0);
  const [settings, setSettings] = useState(readSettings);
  const current = useRef(settings);
  const [status, setStatus] = useState<Playback>('paused');
  const active = status !== 'paused' && status !== 'error';

  function stop(reason: 'paused' | 'error' = 'paused') {
    cue.request(null, performance.now());
    landing.current = null;
    media.current?.stop();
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
      cue.id++;
      landing.current = null;
      media.current?.dispose();
      media.current = null;
    };
  }, [cue]);

  function advance(now: number, reduced: boolean) {
    const previous = cue.phase;
    cue.advance(now, reduced, media.current?.tailSilent);
    if (previous === 'fade' && cue.phase !== 'fade') {
      media.current?.finishFade();
      setStatus('cueing');
    }
    if (cue.phase === 'contact' && landing.current) {
      setStatus('needle-down');
      landing.current();
      landing.current = null;
    }
  }

  function play(next: number, fromRack = false, resume = false) {
    const selected = (next + stereoTracks.length) % stereoTracks.length;
    const { src, albumId } = stereoTracks[selected];
    const player = media.current ??= createPlayer(current.current);
    const id = cue.id + 1;
    const valid = () => cue.id === id;
    const fail = (reason?: unknown) => { if (valid()) stop(reason === 'paused' ? 'paused' : 'error'); };
    const now = performance.now();
    landing.current = player.prepare(src, resume, valid, fail, () => play(selected + 1), () => setStatus('playing'));
    cue.request(albumId, now, player.fading && cue.phase !== 'fade', fromRack);
    setIndex(selected);
    setStatus(player.fading ? 'fading' : 'cueing');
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

  const readBass = (status === 'playing' || status === 'fading') && settings.volume ? media.current?.readBass : undefined;
  return { readBass, status, active, cue, advance, index, play, toggle, settings, tune,
    toggleLoudness: () => update({ loudness: !current.current.loudness }),
    volume: settings.volume, changeVolume: (value: number) => tune('volume', value) };
}
