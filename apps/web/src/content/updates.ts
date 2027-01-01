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
  version: '0.18.3',
  points: [
    'More than fifty monsters and bosses wear bodies by real artists, shown whole.',
    'Castellan Voss fights with moves of his own: a long charge, a thrown shield and three cuts.',
    "The First King, the Oracle's Keeper, the First Cantor and Kriso the Gravelord look new.",
    'Monsters are harder from level 1: packs run in and strike sooner, and no single blow is held back.',
    'Only skills that say so push a monster, and bosses stand their ground.',
    "New cliffs on the Kings' Stair, and feet that stand on stairs as you see them.",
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
