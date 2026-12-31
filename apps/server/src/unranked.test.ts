import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { provide } from '@dunx/core';
import type {
  BoardPage,
  PlayerPage,
  RealmView,
  RealmWritten,
} from '@gravoth/contracts';
import { SQL } from 'bun';
import { AppConfigService } from './config.js';
import { ValidatorClient } from './gravoth/validator.client.js';
import { RealmSync } from './realm/realm-sync.js';
import { startTestApp, type TestApp } from './testing/app.js';
import { call, signUp, type Player } from './testing/http.js';
import {
  heroOf,
  realmOf,
  record,
  StandInValidator,
} from './testing/realm-checker.js';

/**
 * `heroes.unranked` over HTTP: a hero marked by hand in the database is on no public page (boards, his player's page,
 * his build card) while his player and the game see him as always, and no upload of his realm takes the mark off or
 * makes him a record. The rules checker is testing/realm-checker.ts's stand-in; boards-online-flag.test.ts has the
 * offline hero's score, shown.test.ts the rule itself.
 */

let started: TestApp;
let base = '';
let sql: SQL;
let sync: RealmSync;
/** Holds Ashgrove, an ordinary hero on the Marks board. */
let ana: Player;
/** Cyra's friend. */
let bo: Player;
let cyra: Player;

const page = async (who?: Player) =>
  (
    await call<PlayerPage>(base, 'GET', `/api/players/${cyra.id}`, {
      token: who?.token,
    })
  ).body.heroes;
const names = async (who?: Player) =>
  (await page(who)).map((h) => h.hero.name).sort();
const card = (id: string, who?: Player) =>
  call<{ error?: string; hero?: { name: string } }>(
    base,
    'GET',
    `/api/builds/${id}`,
    { token: who?.token },
  );
const entries = async (name: string) => {
  const [row] =
    await sql`SELECT count(*)::int AS n FROM leaderboard_entries e JOIN heroes h ON h.id = e.hero_id WHERE h.user_id = ${cyra.id} AND h.name = ${name}`;
  return row.n;
};

/** An upload of the player's realm from his phone, and its checks waited for. */
const upload = async (who: Player, baseRevision: number, data: string) => {
  const reply = await call<RealmWritten>(base, 'PUT', '/api/realm', {
    token: who.token,
    headers: { 'x-gravoth-client': 'game/0.18.2' },
    body: { deviceId: 'phone', baseRevision, data, reason: 'checkpoint' },
  });
  await sync.settled(who.id);
  return reply;
};
const lease = (who: Player) =>
  call(base, 'POST', '/api/realm/lease', {
    token: who.token,
    body: { deviceId: 'phone' },
  });
const board = async (key: string) =>
  (await call<BoardPage>(base, 'GET', `/api/leaderboards/${key}`)).body.entries
    .data;

beforeAll(async () => {
  started = await startTestApp({
    overrides: [
      provide(ValidatorClient, {
        useFactory: (config: AppConfigService) => new StandInValidator(config),
        inject: [AppConfigService],
      }),
    ],
  });
  base = started.base;
  sql = new SQL(started.database.url, { max: 1 });
  sync = started.app.get(RealmSync);
  ana = await signUp(base, 'Ana', 'ana@unranked.test');
  bo = await signUp(base, 'Bodhi', 'bo@unranked.test');
  cyra = await signUp(base, 'Cyra', 'cyra@unranked.test');
  await sql`INSERT INTO friendships (requester_id, addressee_id, status, responded_at) VALUES (${bo.id}, ${cyra.id}, 'accepted', now())`;
  await lease(ana);
  await upload(
    ana,
    0,
    realmOf(heroOf(1, 'Ashgrove', 59, { records: [record('marks', 75, 1)] })),
  );
});

afterAll(async () => {
  await sql.close();
  await started.close();
});

describe('an unranked hero (marked by hand in the database)', () => {
  it('made before the save that holds him goes up, is never public, and no upload takes the mark off', async () => {
    await lease(cyra);
    await upload(cyra, 0, realmOf(heroOf(1, 'Sable', 60)));
    // How a ready-made hero is put on an account: his row first, marked, then the save.
    await sql`INSERT INTO heroes (user_id, realm_character_id, name, class, hardcore, online, level, unranked) VALUES (${cyra.id}, 2, 'Vesper', 'barbarian', false, true, 59, true)`;
    expect(await names(), 'before the save').toEqual(['Sable']);

    for (const revision of [1, 2]) {
      const written = await upload(
        cyra,
        revision,
        realmOf(
          heroOf(1, 'Sable', 60),
          heroOf(2, 'Vesper', 58 + revision, {
            records: [record('marks', 500 + revision, 2)],
          }),
        ),
      );
      expect(written.status).toBe(200);
      const rows =
        await sql`SELECT level, unranked, flagged FROM heroes WHERE user_id = ${cyra.id} AND realm_character_id = 2`;
      expect([...rows], `upload ${revision}`).toEqual([
        { level: 58 + revision, unranked: true, flagged: false },
      ]);
      expect(await entries('Vesper'), 'no record is made').toBe(0);
      expect((await board('marks')).map((row) => row.hero.name)).toEqual([
        'Ashgrove',
      ]);
    }

    expect(await names(), 'a visitor').toEqual(['Sable']);
    expect(await names(ana), 'another player').toEqual(['Sable']);
    expect(await names(bo), 'a friend').toEqual(['Sable']);
    expect(await names(cyra), 'his own player').toEqual(['Sable', 'Vesper']);
    expect(
      (
        await call<RealmView>(base, 'GET', '/api/realm', { token: cyra.token })
      ).body.heroes.map((h) => [h.name, h.flagged]),
      'the game',
    ).toEqual([
      ['Sable', false],
      ['Vesper', false],
    ]);
  });

  it('opens his build for his own player only', async () => {
    const own = (await page(cyra)).find((h) => h.hero.name === 'Vesper');
    const id = own?.build?.id ?? '';
    expect(own?.build?.level).toBe(60);
    for (const who of [undefined, ana, bo]) {
      const reply = await card(id, who);
      expect([reply.status, reply.body.error]).toEqual([
        404,
        'BUILD_NOT_FOUND',
      ]);
    }
    const opened = await card(id, cyra);
    expect([opened.status, opened.body.hero?.name]).toEqual([200, 'Vesper']);
    const sable = (await page()).find((h) => h.hero.name === 'Sable');
    expect((await card(sable?.build?.id ?? '')).status, 'the others’').toBe(
      200,
    );
  });

  it('marked later, leaves the boards at once; the mark taken off, the next upload ranks him', async () => {
    const both = (...sable: ReturnType<typeof record>[]) =>
      realmOf(
        heroOf(1, 'Sable', 60, { records: sable }),
        heroOf(2, 'Vesper', 60, { records: [record('marks', 502, 2)] }),
      );
    await upload(cyra, 3, both(record('marks', 300, 1)));
    const shown = async () => (await board('marks')).map((r) => r.hero.name);
    expect(await shown()).toEqual(['Sable', 'Ashgrove']);

    await sql`UPDATE heroes SET unranked = true WHERE user_id = ${cyra.id} AND name = 'Sable'`;
    expect(await shown()).toEqual(['Ashgrove']);
    expect((await board('marks'))[0]?.rank).toBe(1);
    const mine = await call<{ entry: unknown }>(
      base,
      'GET',
      '/api/leaderboards/marks/me',
      { token: cyra.token },
    );
    expect(mine.body.entry).toBeNull();
    expect(await names()).toEqual([]);
    await upload(cyra, 4, both(record('marks', 310, 1)));
    expect(await shown()).toEqual(['Ashgrove']);

    await sql`UPDATE heroes SET unranked = false WHERE user_id = ${cyra.id}`;
    await upload(cyra, 5, both(record('marks', 310, 1)));
    expect((await board('marks')).map((r) => [r.hero.name, r.score])).toEqual([
      ['Vesper', 502],
      ['Sable', 310],
      ['Ashgrove', 75],
    ]);
  });
});
