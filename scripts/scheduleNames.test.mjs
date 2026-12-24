import { describe, expect, it } from 'bun:test';
import { applyOverrides, conferenceEvent, publicPresentation, scheduleOverride } from './schedule-overrides';
import overrides from '../src/data/schedule-overrides.json';
import presentations from '../src/data/presentations.json';
import calendar from '../src/data/conference-calendar.json';

const { _comment, _calendarEvents, ...englishOverrides } = overrides;

const cases = [
  { date: '2026-12-05', rawName: 'TSESS 2026 Annual Meeting · 강의 16:55 "The KOMISS Registry"', name: 'TSESS 2026 Annual Meeting — The KOMISS Registry' },
  { date: '2026-11-27', rawName: 'WSC 2026 발표 · KOMISS Registry', name: 'World Spinoscopy Congress (WSC) 2026 — KOMISS Registry' },
  { date: '2026-05-08', rawName: 'WCMISST', name: '8th World Congress of Minimally Invasive Spine Surgery and Techniques (WCMISST 2026)' },
];

describe('verified schedule names', () => {
  for (const item of cases) {
    it(`keeps the verified event identity across sync and public snapshots for ${item.rawName}`, () => {
      // Given the live Notion name and the checked-in presentation metadata.
      const saved = presentations.presentations.find(record => record.date === item.date);
      if (!saved) throw new Error(`Missing presentation: ${item.date}`);
      const raw = { ...saved, name: item.rawName };
      // When the same override step as fetch-schedule runs.
      const output = applyOverrides(raw, englishOverrides);
      // Then every public event title uses the verified name and the talk metadata survives.
      expect(output.name).toBe(item.name);
      expect(saved.name).toBe(output.name);
      expect(calendar.events.find(event => event.id === saved.id)?.title).toBe(output.name);
      expect(output.topics).toEqual(raw.topics);
      expect(output.societies).toEqual(raw.societies);
      expect(raw.name).toBe(item.rawName);
    });
  }

  it('uses the verified organizer page when Notion still links to the redirected WCMISST domain', () => {
    // Given the original Notion link.
    const raw = { date: '2026-05-08', name: 'WCMISST', place: '', topics: [], url: 'https://wcmisst2026.org/' };
    // When the sync overrides run.
    const output = applyOverrides(raw, englishOverrides);
    // Then the public link points to the organizer source verified for this event.
    expect(output.url).toBe('https://unitedscientificgroup.org/wcmisst/about');
    expect(presentations.presentations.find(record => record.date === raw.date)?.url).toBe(output.url);
  });

  it('preserves an unverified acronym when no override exists', () => {
    // Given an unknown event with no source-backed expansion.
    const raw = { date: '2030-01-02', name: 'WSC', place: '', topics: ['Original topic'], url: '' };
    // When a future sync encounters it.
    const output = applyOverrides(raw, englishOverrides);
    // Then no expansion or other metadata is invented.
    expect(output).toEqual(raw);
  });
});

describe('public conference sync', () => {
  it('publishes the December talk and only its public title, venue and topic', () => {
    const talk = presentations.presentations.find(t => t.date === '2026-12-05');
    expect(talk.topics).toEqual(['The KOMISS Registry: Building Reliable Real-World Data for Endoscopic Spine Surgery']);
    expect(calendar.events.find(e => e.id === talk.id)).toEqual({
      id: talk.id, title: talk.name, startDate: talk.date,
      venue: 'National Palace Museum Southern Branch, Chiayi, Taiwan', participation: 'Speaker',
    });
    expect(calendar.generatedAt).toBe(presentations.generatedAt);
    expect(calendar.events).toEqual(expect.arrayContaining(_calendarEvents));
    expect(new Set(calendar.events.map(e => e.id)).size).toBe(calendar.events.length);
    expect(JSON.stringify([calendar, presentations])).not.toMatch(/불참|회의|식사|준비 페이지|@|dropbox|gala dinner/i);
  });

  it('rejects private entries before translation, including exceptions on a shared date', () => {
    const entry = { name: 'Annual Meeting', categories: ['Conference'] };
    expect(publicPresentation('불참', entry)).toBe(false);
    expect(publicPresentation(undefined, entry)).toBe(false);
    expect(publicPresentation('발표', { ...entry, categories: ['회의', 'AI'] })).toBe(false);
    expect(publicPresentation('발표', { ...entry, name: 'Gala Dinner' })).toBe(false);
    const override = scheduleOverride({ id: 'notes', date: '2026-11-27' }, {
      '2026-11-27': { name: 'Annual Meeting' }, notes: { exclude: true },
    });
    expect(publicPresentation('발표', entry, override)).toBe(false);
    expect(presentations.presentations.filter(t => t.date === '2026-11-27')).toHaveLength(1);
  });

  it('omits non-conference lectures and keeps multi-day dates and roles', () => {
    const talk = { id: 'example', date: '2027-01-14', name: 'Course', place: '', categories: ['Lecture'] };
    expect(conferenceEvent(talk)).toBeUndefined();
    expect(conferenceEvent({ ...talk, categories: ['Conference'] }, talk.date)).not.toHaveProperty('endDate');
    expect(conferenceEvent(talk, '2027-01-16T12:00:00', { calendar: 'Faculty' })).toEqual({
      id: talk.id, title: talk.name, startDate: talk.date, endDate: '2027-01-16', participation: 'Faculty',
    });
  });
});
