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
  version: '0.16.0',
  points: [
    "The dragon under the temple fights you himself: Act V's new last battle.",
    'The first levels are slower. Monsters hit harder and last longer, and boss fights are longer with far fewer pauses.',
    'Levels give life, damage and mana by themselves.',
    'Fourteen new supports let a skill cast itself, such as on a critical hit or on a block.',
    'Twice as many things to break, from a distance too.',
    'Clearer quests and maps, a longer opening film and an ending film.',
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
