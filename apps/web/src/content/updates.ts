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
  version: '0.18.4',
  points: [
    'New heroes find their feet sooner: every start says how it plays, and an early find fits your weakest spot.',
    'The stone soldiers of Act 4 are statues in helmet and cape, and the Bone Champion has a body of his own.',
    'The bosses of the summit, Ser Lucan and Vaelgrim stand in their own colours.',
    'A curse no longer paints your hero: the outline shows which one it is.',
    'The character page explains everything that protects you.',
    'Blue groups on maps ask more of you, and leapers can be seen and heard coming.',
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
