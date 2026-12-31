import type { SqlTransaction } from '@dunx/infra/db';
import { HttpError, HttpStatusCode } from '@dunx/http';
import { and, desc, eq, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { Db } from '../database/db.js';
import {
  hero,
  heroBuild,
  profile,
  user,
  type Hero,
  type HeroBuild,
} from '../database/schema.js';
import { avatarView } from '../players/avatars.js';
import { supporterField, supporterNow } from '../supporter/supporter-sql.js';
import type * as schema from '../database/schema.js';
import type { BuildSnapshot, BuildSummary, CardPage } from '@gravoth/contracts';
import { toHeroView } from './heroes.service.js';
import type { BuildCard, BuildRef, BuildView } from '@gravoth/contracts';
export type { BuildCard, BuildRef, BuildView };

/** The `hero_builds` a newest-build subquery reads, apart from any `hero_builds` its outer query joins. */
const later = alias(heroBuild, 'later_build');
/** A build card's hero's newest build. */
const newest = alias(heroBuild, 'newest_build');

/** What the rules checker worked out for a build, laid over what the game sent. */
export interface CheckedNumbers {
  readonly summary?:
    | Partial<Pick<BuildSummary, 'dps' | 'clearDps' | 'ehp' | 'life'>>
    | undefined;
  readonly card?: CardPage[] | undefined;
}

export const toBuildView = (row: Omit<HeroBuild, 'card'>): BuildView => ({
  id: row.id,
  heroId: row.heroId,
  revision: row.revision,
  gameVersion: row.gameVersion,
  level: row.level,
  ascendancy: row.ascendancy,
  dps: row.dps,
  clearDps: row.clearDps,
  ehp: row.ehp,
  life: row.life,
  energyShield: row.energyShield,
  skills: row.skills,
  gear: row.gear,
  talents: row.talents,
  atlas: row.atlas,
  auras: row.auras,
  extras: row.extras,
  summary: row.summary,
  createdAt: row.createdAt.toISOString(),
});

export const toBuildRef = (row: {
  readonly id: string;
  readonly revision: number;
  readonly gameVersion: string;
  readonly level: number;
  readonly createdAt: Date;
}): BuildRef => ({
  id: row.id,
  revision: row.revision,
  gameVersion: row.gameVersion,
  level: row.level,
  createdAt: row.createdAt.toISOString(),
});

/** JSON with its keys sorted at every level, so one build always hashes the same. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
};

export const buildHash = (build: BuildSnapshot): string =>
  new Bun.CryptoHasher('sha256').update(canonical(build)).digest('hex');

/**
 * Hero builds: immutable snapshots (a trigger refuses every UPDATE), one per hero and revision. Posting the same
 * build at a revision again finds the row it made; a different build at a revision already stored is refused, since
 * a board row must keep showing the build that set it.
 */
export class Builds {
  constructor(private readonly db: Db) {}

  /** The hero's build at `build.revision`, stored now unless the same one already is. Inside the caller's transaction. */
  async snapshot(
    tx: SqlTransaction<typeof schema>,
    owner: Hero,
    build: BuildSnapshot,
    checked: CheckedNumbers,
  ): Promise<HeroBuild> {
    return (await this.store(tx, owner, build, checked)).build;
  }

  /**
   * The id of a hero's newest build (its highest revision; the later of two at one, which the unique key never lets
   * happen), as SQL a query joins on: read with the query, so a board row or a page always names the build the hero
   * has now.
   */
  newestId(heroId: AnyColumn | SQL): SQL {
    return sql`(${this.db
      .select({ id: later.id })
      .from(later)
      .where(eq(later.heroId, heroId))
      .orderBy(desc(later.revision), desc(later.createdAt))
      .limit(1)})`;
  }

  /** The hero's newest build (its highest revision), or undefined before the first. */
  async latest(
    heroId: string,
    tx: SqlTransaction<typeof schema> | Db = this.db,
  ): Promise<HeroBuild | undefined> {
    const [row] = await tx
      .select()
      .from(heroBuild)
      .where(eq(heroBuild.heroId, heroId))
      .orderBy(desc(heroBuild.revision), desc(heroBuild.createdAt))
      .limit(1);
    return row;
  }

  /** {@link snapshot}, saying whether this call stored the build (`created`) or found it stored. */
  async store(
    tx: SqlTransaction<typeof schema>,
    owner: Hero,
    build: BuildSnapshot,
    checked: CheckedNumbers,
  ): Promise<{ build: HeroBuild; created: boolean }> {
    const contentHash = buildHash(build);
    const [existing] = await tx
      .select()
      .from(heroBuild)
      .where(
        and(
          eq(heroBuild.heroId, owner.id),
          eq(heroBuild.revision, build.revision),
        ),
      )
      .limit(1);
    if (existing !== undefined) {
      if (existing.contentHash !== contentHash)
        throw new HttpError(HttpStatusCode.CONFLICT, 'BUILD_REVISION_TAKEN');
      return { build: existing, created: false };
    }
    const summary = { ...build.summary, ...checked.summary };
    const [row] = await tx
      .insert(heroBuild)
      .values({
        heroId: owner.id,
        revision: build.revision,
        gameVersion: build.gameVersion,
        level: build.level,
        ascendancy: build.ascendancy,
        dps: summary.dps,
        clearDps: summary.clearDps,
        ehp: summary.ehp,
        life: summary.life,
        energyShield: summary.energyShield,
        skills: build.skills,
        gear: build.gear,
        talents: build.talents,
        atlas: build.atlas,
        auras: build.auras,
        extras: build.extras,
        summary,
        card: checked.card ?? null,
        contentHash,
      })
      .onConflictDoNothing({ target: [heroBuild.heroId, heroBuild.revision] })
      .returning();
    if (row !== undefined) return { build: row, created: true };
    // The same revision arrived twice at once; the other one is stored.
    const [raced] = await tx
      .select()
      .from(heroBuild)
      .where(
        and(
          eq(heroBuild.heroId, owner.id),
          eq(heroBuild.revision, build.revision),
        ),
      )
      .limit(1);
    if (raced === undefined || raced.contentHash !== contentHash)
      throw new HttpError(HttpStatusCode.CONFLICT, 'BUILD_REVISION_TAKEN');
    return { build: raced, created: false };
  }

  /** The build card for `GET /api/builds/:id`. An `unranked` hero's opens for his owner only. */
  async card(id: string, caller?: string): Promise<BuildCard> {
    const [row] = await this.db
      .select({
        build: heroBuild,
        hero,
        profile,
        image: user.image,
        supporter: supporterNow(hero.userId),
        newest: {
          id: newest.id,
          revision: newest.revision,
          gameVersion: newest.gameVersion,
          level: newest.level,
          createdAt: newest.createdAt,
        },
      })
      .from(heroBuild)
      .innerJoin(hero, eq(hero.id, heroBuild.heroId))
      // The hero has this build, so he has a newest one.
      .innerJoin(newest, eq(newest.id, this.newestId(hero.id)))
      .innerJoin(user, eq(user.id, hero.userId))
      .leftJoin(profile, eq(profile.userId, hero.userId))
      .where(eq(heroBuild.id, id))
      .limit(1);
    if (row === undefined || (row.hero.unranked && row.hero.userId !== caller))
      throw new HttpError(HttpStatusCode.NOT_FOUND, 'BUILD_NOT_FOUND');
    const visible = row.profile?.publicProfile === true;
    return {
      ...toBuildView(row.build),
      card: row.build.card,
      hero: toHeroView(row.hero),
      player:
        row.profile?.publicProfile === true
          ? {
              displayName: row.profile.displayName,
              avatar: avatarView(row.profile, row.image),
            }
          : null,
      // A hidden player's card says nothing of the player, the badge included.
      ...supporterField(visible && row.supporter),
      ...(row.newest.id === row.build.id
        ? {}
        : { current: toBuildRef(row.newest) }),
    };
  }
}
