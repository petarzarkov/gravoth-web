import type { EntryView, ShownVerdict } from '@gravoth/contracts';

/**
 * The hero as he is now (2026-12-20, the developer: "we keep snapshots of builds in leaderboards instead of showing the
 * current values of the player heros build"). A board row keeps its record (rank, score, time) and the build that set
 * it; the hero's own columns and the row's link are his newest build's (`current`). A server before it sends no
 * `current`, and the row reads as it always did.
 */
export interface HeroNow {
  readonly id: string;
  readonly level: number;
  readonly dps: number;
  readonly ehp: number;
  /** `extras.border` of the newest build: `avatarBorderOf` reads it. */
  readonly border: unknown;
  readonly verdict: ShownVerdict;
  /** He has uploaded a build since the record: its build is no longer his current one. */
  readonly changed: boolean;
}

export const heroNow = (entry: EntryView): HeroNow => {
  const { current, build } = entry;
  if (current === undefined)
    return {
      id: build.id,
      level: build.level,
      dps: build.dps,
      ehp: build.ehp,
      border: build.extras['border'] ?? null,
      verdict: entry.verdict,
      changed: false,
    };
  return {
    id: current.id,
    level: current.level,
    dps: current.dps,
    ehp: current.ehp,
    border: current.border,
    verdict: current.verdict,
    changed: current.id !== build.id,
  };
};

/** A build's page; with the record's build when it is another, so the page offers "As it was for this record". */
export const buildHref = (id: string, record?: string): string =>
  record === undefined || record === id
    ? `/builds/${encodeURIComponent(id)}`
    : `/builds/${encodeURIComponent(id)}?record=${encodeURIComponent(record)}`;

/** Where a board row opens: the hero's current build, naming the record's. */
export const entryHref = (entry: EntryView): string =>
  buildHref(heroNow(entry).id, entry.build.id);

/** Which of the two a build page shows: the build it opened (`now`) or the record's (`record`). */
export type BuildShown = 'now' | 'record';

/** The build page's query: the record's build (`?record=`) and which is shown (`?as=record`). */
export const recordQuery = (
  query: URLSearchParams,
  id: string,
): { record: string | null; shown: BuildShown } => {
  const record = query.get('record');
  const usable = record !== null && record !== '' && record !== id;
  return {
    record: usable ? record : null,
    shown: usable && query.get('as') === 'record' ? 'record' : 'now',
  };
};
