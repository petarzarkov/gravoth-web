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
  version: '0.18.6',
  points: [
    'Enemy warnings have no red outline: the ground darkens and breaks where a blow will land, and shows if it is fire, frost, bile or stone.',
    "You see on a monster's body when it bleeds, is poisoned, frostbitten or shocked.",
    'Twelve skills look like steel, bronze and lightning.',
    "Bosses' waves are dust, ice, bone and coal, no longer rings of light.",
    'New level, quest, chest and loot effects without the glare.',
    'Grey smoke over Ashfall, and no post hides your hero.',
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
