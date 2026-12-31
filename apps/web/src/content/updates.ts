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
  version: '0.18.2',
  points: [
    "Danger marks are quieter and the same on every floor, and life bars have the rank's colour.",
    'Champions come in two kinds: blue groups who fight together, and yellow leaders with their pack.',
    'The forge is new: your item on the anvil, and every job shows its price and its risk before you pay.',
    'Rares carry up to six lines, and jewels go into Jewel Sockets.',
    'Kriso the Gravelord fights with moves of his own.',
    'New ground in four places of Act 1, lighter towns, and new effects for the most used skills.',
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
