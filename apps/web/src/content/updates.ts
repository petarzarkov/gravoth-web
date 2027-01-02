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
  version: '0.18.5',
  points: [
    'The game saves by itself on long hunts, and quest rewards are paid before the film.',
    'Selling and salvaging ask first when a piece is locked, holds gems or is better than yours.',
    'The green arrow no longer sends archers to a maul that stops their skills.',
    'A phone call opens the menu instead of leaving you in the fight.',
    'The Drowned Choir can be beaten again.',
    'Low graphics show the first wild places in their right colours.',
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
