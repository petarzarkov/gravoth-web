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
  version: '0.18.1',
  points: [
    'Heroes and monsters run straight, with their knees over their feet, and a shield stays upright on the arm.',
    'Packs are more dangerous from level 6: they run in, strike sooner and shake off a stun.',
    'Hounds, wolves, rats, crabs and other beasts face the way they run, and their skin no longer tears.',
    "Lucan and the Keeper last longer. In Lucan's hall people of ice turn after him, and his water moves.",
    'Walls and floors have their full relief again in the towns, the crypts and the dens.',
    'Two champions of one pack can no longer keep each other immortal.',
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
