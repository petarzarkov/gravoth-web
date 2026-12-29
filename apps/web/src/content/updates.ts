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
  version: '0.18.0',
  points: [
    'Monsters are harder from level 6 on, and a champion is a real fight.',
    'Monsters prowl round you, go down on a knee when they are stunned, and strong ones fall slowly.',
    'Real cuts from the right and the left, and weapons that lie in the hand.',
    'You hear what you hit and what you hit it with. The four shouts are new, for heroes and heroines.',
    'New menus in ember and plum. Every point of the atlas says plainly what it does.',
    'New bodies for Brann and Morak, and better ground and stone in Act 5.',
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
