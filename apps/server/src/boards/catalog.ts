import { Logger, type OnInit } from '@dunx/core';
import { sql } from 'drizzle-orm';
import { Db } from '../database/db.js';
import { leaderboard } from '../database/schema.js';
import {
  BOARDS,
  HARDCORE_PREFIX,
  hardcoreTitle,
  type BoardDefinition,
} from '@gravoth/contracts';

export { BOARDS, HARDCORE_PREFIX, type BoardDefinition };

/**
 * Every board row: each definition, normal and hardcore, in its season (0 for the permanent and the pre-revamp
 * boards; decision 313's Ruin boards in `RUIN_SEASON`). A season's rows stay when the next season opens: its board
 * keeps showing, read-only, under its season.
 */
export const boardRows = () =>
  BOARDS.flatMap(({ key, title, sort, format, minScore, maxScore, season }) => {
    const row = {
      key,
      sort,
      format,
      minScore,
      maxScore,
      season: season ?? 0,
    };
    return [
      { ...row, title, hardcore: false },
      { ...row, title: hardcoreTitle(title), hardcore: true },
    ];
  });

/** Writes the catalog at boot (after the migrations), so the boards in the database are the ones in the code. */
export class BoardCatalog implements OnInit {
  constructor(
    private readonly db: Db,
    private readonly logger: Logger,
  ) {}

  async onInit(): Promise<void> {
    const rows = boardRows();
    await this.db
      .insert(leaderboard)
      .values(rows)
      .onConflictDoUpdate({
        target: [leaderboard.key, leaderboard.hardcore, leaderboard.season],
        set: {
          title: sql`excluded.title`,
          minScore: sql`excluded.min_score`,
          maxScore: sql`excluded.max_score`,
        },
      });
    this.logger.info('boards ready', { boards: rows.length });
  }
}
