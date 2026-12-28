import list from './updates.json' with { type: 'json' };

/** One release, as Google Play's "What's new" told it (`updates.json`, written by scripts/updates.ts). */
export interface Update {
  readonly version: string;
  /** The day it was released, `2026-12-27`. */
  readonly date: string;
  readonly name?: string;
  readonly text: string;
}

/** Every release, newest first. */
export const UPDATES: readonly Update[] = list;

/** The newest release in points, for the home page: the same facts as its text, one a line. */
export const NEWEST = {
  version: '0.17.0',
  points: [
    'Thirty talents come in two versions, and ten main skills grow in one of two ways, three times.',
    'Fourteen new skills, five of them channelled, and uniques that are worn for their power.',
    'Monsters stand together as teams with a plan. Heavy blows stagger you, and you can freeze or break a boss.',
    'A big atlas tree, encounters on the maps, four guardians and two new last bosses.',
    'Every act ends with a choice of three gifts and holds an optional fight for a talent point.',
    'Wells in the towns, search in the stash and the talents, and a dummy that measures your damage.',
  ],
} as const;

/** `27 December 2026`, the same on a server and in every browser. */
export const releaseDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
