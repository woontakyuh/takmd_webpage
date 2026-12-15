import { useEffect, useRef, useState } from 'react';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import { trackAudio } from './MusicTracks';

export const stereoTracks = ALBUM_IDS.flatMap(id => {
  const album = MUSIC_ALBUMS[id];
  return album.tracks.flatMap(track => {
    const src = trackAudio(id, track.number);
    return src ? [{ src, albumId: id, number: track.number, title: track.title, artist: album.artist, album: album.album }] : [];
  });
});

type Playback = 'paused' | 'loading' | 'playing' | 'error';

function createPlayer() {
  const audio = document.createElement('audio');
  audio.hidden = true;
  audio.dataset.officeMusic = 'true';
  document.body.append(audio);
  // A gain node keeps the slider usable on phones that ignore media element volume.
  const context = typeof AudioContext === 'undefined' ? null : new AudioContext();
  const gain = context?.createGain();
  if (context && gain) context.createMediaElementSource(audio).connect(gain).connect(context.destination);
  return {
    audio, context,
    volume(level: number) {
      if (gain) gain.gain.value = level / 90;
      else audio.volume = level / 90;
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

export function useStereo() {
  const media = useRef<ReturnType<typeof createPlayer> | null>(null);
  const request = useRef(0);
  const [index, setIndex] = useState(0);
  const [volume, setVolume] = useState(32);
  const [status, setStatus] = useState<Playback>('paused');

  useEffect(() => {
    const pauseForVideo = (event: Event) => {
      if (event.target instanceof HTMLVideoElement && event.target.dataset.officeMemory === 'proposal') media.current?.audio.pause();
    };
    document.addEventListener('play', pauseForVideo, true);
    return () => {
      document.removeEventListener('play', pauseForVideo, true);
      request.current++;
      media.current?.dispose();
      media.current = null;
    };
  }, []);

  function play(next: number) {
    const id = ++request.current;
    const selected = (next + stereoTracks.length) % stereoTracks.length;
    const { src } = stereoTracks[selected];
    setIndex(selected);
    setStatus('loading');
    if (!media.current) {
      media.current = createPlayer();
      media.current.volume(volume);
    }
    const { audio, context } = media.current;
    audio.onpause = () => {
      if (audio.paused && !audio.ended && !audio.error) setStatus('paused');
    };
    audio.onerror = () => { if (audio.error) setStatus('error'); };
    audio.onended = () => { if (audio.ended) play(selected + 1); };
    if (audio.getAttribute('src') !== src || audio.error) audio.src = src;
    void Promise.all([context?.resume(), audio.play()]).then(() => {
      if (id === request.current && !audio.paused) setStatus('playing');
    }).catch(() => {
      if (id !== request.current) return;
      audio.pause();
      setStatus('error');
    });
  }

  function toggle() {
    if (!media.current || media.current.audio.paused) return play(index);
    request.current++;
    media.current.audio.pause();
    setStatus('paused');
  }

  function changeVolume(value: number) {
    const level = Math.max(0, Math.min(90, value));
    setVolume(level);
    media.current?.volume(level);
  }

  return { status, volume, index, play, toggle, changeVolume };
}
