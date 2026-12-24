import type { ConferenceEvent } from "../src/components/studio/scene/conferenceCalendarModel";

export interface ScheduleOverride {
  readonly calendar?: ConferenceEvent['participation'] | false;
  readonly exclude?: boolean;
  readonly name?: string;
  readonly place?: string;
  readonly topics?: readonly string[];
  readonly url?: string;
}

interface SchedulePresentation {
  readonly id?: string;
  readonly date: string;
  readonly name: string;
  readonly place: string;
  readonly topics: readonly string[];
  readonly url: string;
}

export function applyOverrides<T extends SchedulePresentation>(
  presentation: T,
  overrides: Readonly<Record<string, ScheduleOverride>>,
) {
  const override = scheduleOverride(presentation, overrides);
  return {
    ...presentation,
    name: override?.name ?? presentation.name,
    place: override?.place ?? presentation.place,
    topics: override?.topics ? [...override.topics] : presentation.topics,
    url: override?.url ?? presentation.url,
  };
}

export function scheduleOverride(
  entry: Pick<SchedulePresentation, "id" | "date">,
  overrides: Readonly<Record<string, ScheduleOverride>>,
) {
  return (entry.id && overrides[entry.id]) || overrides[entry.date];
}

export function publicPresentation(
  attendance: string | undefined,
  entry: { name: string; categories: readonly string[] },
  override?: ScheduleOverride,
) {
  return attendance === "발표" && !override?.exclude
    && !entry.categories.some(category => /회의|식사|불참|회식|비공개|미팅|dinner|private|^meeting$/i.test(category))
    && !/불참|회의(?!실)|식사|회식|미팅|비공개|준비 페이지|\b(?:dinner|lunch|private|committee meeting|board meeting|cancelled)\b/i.test(entry.name);
}

export function conferenceEvent(
  entry: SchedulePresentation & { id: string; categories: readonly string[] },
  end: string | undefined,
  override?: ScheduleOverride,
): ConferenceEvent | undefined {
  if (entry.date < "2025-01-01" || override?.calendar === false) return;
  const conference = entry.categories.some(category => /^(?:conf|conference|학회|해외학회|국내학회)$/i.test(category))
    || /\b(?:conference|congress|symposium|summit|annual meeting)\b/i.test(entry.name);
  if (!override?.calendar && !conference) return;
  const endDate = end?.slice(0, 10);
  return {
    id: entry.id,
    title: entry.name,
    startDate: entry.date,
    ...(endDate && endDate > entry.date ? { endDate } : {}),
    ...(entry.place ? { venue: entry.place } : {}),
    participation: override?.calendar ?? "Speaker",
  };
}
