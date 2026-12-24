import { describe, it, expect } from 'bun:test';
import { existsSync } from 'node:fs';
import { ALBUM_IDS, MUSIC_ALBUMS } from './MusicAlbums';
import { firstPlayableTrack, TRACK_AUDIO, trackAudio } from './MusicTracks';

describe('AR-XA record collection', () => {
  it('keeps all ten releases and the original track numbering', () => {
    expect(new Set(ALBUM_IDS).size).toBe(10);
    expect(MUSIC_ALBUMS[7].album).toBe('Separation Anxiety');
    expect(MUSIC_ALBUMS[8].tracks).toHaveLength(16);
    expect(MUSIC_ALBUMS[9].tracks).toHaveLength(12);
    for (const id of ALBUM_IDS) {
      const { tracks } = MUSIC_ALBUMS[id];
      expect(tracks.length).toBeGreaterThan(1);
      expect(tracks.map(t => t.number)).toEqual(tracks.map((_, i) => i + 1));
      expect(firstPlayableTrack(id)).toBe(tracks.find(t => trackAudio(id, t.number))?.number);
      expect(firstPlayableTrack(id)).toBeDefined();
    }
  });

  it('maps only available recordings to playable tracks', () => {
    expect(new Set(Object.values(TRACK_AUDIO)).size).toBe(27);
    expect(trackAudio(2, 1)).toBeUndefined();
    expect(trackAudio(2, 2)).toBe('/audio/giriboy-all-day-band.m4a');
    for (const [key, url] of Object.entries(TRACK_AUDIO)) {
      const [album, track] = key.split(':').map(Number);
      expect(trackAudio(album, track)).toBe(url);
      expect(existsSync('public' + url)).toBe(true);
    }
  });
});
