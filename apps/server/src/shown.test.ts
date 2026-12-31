import { describe, expect, it } from 'bun:test';
import { PgDialect } from 'drizzle-orm/pg-core';
import { shownEntry } from './boards/shown.js';

/**
 * The one rule of which board entries show, as SQL (no database): every read of an entry goes through it, so what it
 * leaves out here is on no board, no player page and in no suggestion. realm.test.ts drives it over HTTP.
 */
describe('which board entries show', () => {
  it.each([
    ['online heroes only', true],
    ['offline heroes too', false],
  ])('is never a flagged or an unranked hero’s (%s)', (_, onlineOnly) => {
    const { sql, params } = new PgDialect().sqlToQuery(shownEntry(onlineOnly));
    const columns = sql
      .replaceAll(/^\(|\)$|"/g, '')
      .split(' and ')
      .map((rule) => rule.replace(/ \$\d+$/, ''));
    expect(columns).toEqual([
      'leaderboard_entries.verdict <>',
      ...(onlineOnly ? ['heroes.online ='] : []),
      'heroes.flagged =',
      'heroes.unranked =',
    ]);
    expect(params).toEqual([
      'flagged',
      ...(onlineOnly ? [true] : []),
      false,
      false,
    ]);
  });
});
