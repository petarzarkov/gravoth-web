import { sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  heroBuild,
  type Hero,
  type LeaderboardEntry,
} from '../database/schema.js';
import { toBuildRef } from '../heroes/builds.service.js';
import type { CurrentBuild } from '@gravoth/contracts';

/**
 * A board row's hero as he is now (2026-12-20): his newest build, joined beside the record's (`hero_builds` itself) on
 * `Builds.newestId`, so every read names the build he has then. The row's own columns (rank, score, time) and its
 * `build` stay the record's.
 */
export const currentBuild = alias(heroBuild, 'current_build');

/** What a row reads of the newest build: its numbers, its border, and whether the rules checker read its save. */
export const currentColumns = {
  id: currentBuild.id,
  revision: currentBuild.revision,
  gameVersion: currentBuild.gameVersion,
  level: currentBuild.level,
  ascendancy: currentBuild.ascendancy,
  dps: currentBuild.dps,
  clearDps: currentBuild.clearDps,
  ehp: currentBuild.ehp,
  life: currentBuild.life,
  energyShield: currentBuild.energyShield,
  createdAt: currentBuild.createdAt,
  border: sql<
    string | null
  >`CASE WHEN jsonb_typeof(${currentBuild.extras} -> 'border') = 'string' THEN ${currentBuild.extras} ->> 'border' END`,
  /** The build carries the rules checker's card: it read the build's save. */
  carded: sql<boolean>`(${currentBuild.card} IS NOT NULL)`,
};

/** A row's `currentColumns` as read. */
interface CurrentRow {
  readonly id: string;
  readonly revision: number;
  readonly gameVersion: string;
  readonly level: number;
  readonly ascendancy: string | null;
  readonly dps: number;
  readonly clearDps: number;
  readonly ehp: number;
  readonly life: number;
  readonly energyShield: number;
  readonly createdAt: Date;
  readonly border: string | null;
  readonly carded: boolean;
}

/**
 * The row's hero as he is now. His newest build is the record's until he uploads another, and then has the record's
 * verdict; a later one is `verified` when the rules checker made it (an online hero's builds are its reads of his
 * realm) or read its save, else `pending`.
 */
export const currentBuildOf = (row: {
  readonly entry: Pick<LeaderboardEntry, 'buildId' | 'verdict'>;
  readonly hero: Pick<Hero, 'online'>;
  readonly current: CurrentRow;
}): CurrentBuild => {
  const { carded, border, ...build } = row.current;
  const verdict =
    build.id === row.entry.buildId
      ? row.entry.verdict === 'verified'
        ? 'verified'
        : 'pending'
      : row.hero.online || carded
        ? 'verified'
        : 'pending';
  return {
    ...toBuildRef(build),
    ascendancy: build.ascendancy,
    dps: build.dps,
    clearDps: build.clearDps,
    ehp: build.ehp,
    life: build.life,
    energyShield: build.energyShield,
    border,
    verdict,
  };
};
