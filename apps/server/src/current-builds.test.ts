import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { provide } from '@dunx/core';
import type {
  BoardPage,
  BuildCard,
  BuildSnapshot,
  EntryView,
  HeroBuildPosted,
  Neighbourhood,
  PlayerPage,
  SubmitResult,
} from '@gravoth/contracts';
import { eq } from 'drizzle-orm';
import { AppConfigService } from './config.js';
import { Db } from './database/db.js';
import { hero } from './database/schema.js';
import {
  ValidatorClient,
  type CardPage,
  type SaveReport,
} from './gravoth/validator.client.js';
import { startTestApp, type TestApp } from './testing/app.js';
import { call, signUp, type Player } from './testing/http.js';

/**
 * The boards show the hero as he is now (2026-12-20, the developer: "we keep snapshots of builds in leaderboards
 * instead of showing the current values of the player heros build"). A row keeps its record (score, rank, time, the
 * build that set it as `build`) and carries the hero's newest build as `current`, read with the row; a build card
 * names the hero's newest build when it is not that one; a player page's records name the build that set them.
 *
 * Scores go in through the score route while the heroes are offline and later builds through the hero builds route;
 * the heroes are then made online straight in the database, as boards.test.ts does (a stand-in for their realm).
 */
class StandInValidator extends ValidatorClient {
  override async up(): Promise<boolean> {
    return true;
  }
  override async check(save: string): Promise<SaveReport> {
    return JSON.parse(save) as SaveReport;
  }
  override async card(): Promise<CardPage[]> {
    return [{ title: 'Build', sections: [] }];
  }
}

const buildAt = (
  revision: number,
  level: number,
  dps: number,
  border = 'pit_30',
): BuildSnapshot => ({
  revision,
  gameVersion: '0.15.4',
  level,
  ascendancy: null,
  skills: [{ id: 'cleave', level: 40, slot: 0, supports: [] }],
  gear: [],
  talents: {},
  atlas: {},
  auras: [],
  extras: { border, uncapped: { skills: { cleave: level } } },
  summary: { dps, clearDps: dps / 2, ehp: 9_000, life: 2_000, energyShield: 0 },
});

let started: TestApp;
let base = '';
let db: Db;
let ana: Player;
let bo: Player;
let cy: Player;
const ids: Record<string, string> = {};
/** The build each hero's record was set with. */
const records: Record<string, string> = {};

const post = <T>(path: string, who: Player | undefined, body: unknown) =>
  call<T>(base, 'POST', path, { token: who?.token, body });
const get = <T>(path: string, who?: Player) =>
  call<T>(base, 'GET', path, { token: who?.token });
const register = async (who: Player, name: string) => {
  const reply = await post<{ hero: { id: string } }>('/api/heroes', who, {
    name,
    class: 'barbarian',
  });
  expect(reply.status).toBe(200);
  ids[name] = reply.body.hero.id;
};
const record = async (
  who: Player,
  name: string,
  score: number,
  build: BuildSnapshot,
) => {
  const reply = await post<SubmitResult>(
    '/api/leaderboards/pit_floor/scores',
    who,
    { heroId: ids[name], score, build, achievedAt: '2026-12-01T10:00:00Z' },
  );
  expect(reply.status).toBe(200);
  records[name] = reply.body.entry.buildId;
};
const later = async (who: Player, name: string, build: BuildSnapshot) => {
  const reply = await post<HeroBuildPosted>(
    `/api/heroes/${ids[name]}/builds`,
    who,
    { build },
  );
  expect(reply.status).toBe(200);
  return reply.body.build.id;
};
const rows = async (who?: Player): Promise<EntryView[]> => {
  const page = await get<BoardPage>('/api/leaderboards/pit_floor', who);
  expect(page.status).toBe(200);
  return [...page.body.entries.data];
};
const rowOf = async (name: string, who?: Player) => {
  const row = (await rows(who)).find((r) => r.hero.name === name);
  if (row === undefined) throw new Error(`${name} is not on the board`);
  return row;
};
/** The heroes' realm, stood in for: online (on the boards) or offline (builds accepted from the hero builds route). */
const setOnline = async (online: boolean, ...names: string[]) => {
  for (const name of names)
    await db
      .update(hero)
      .set({ online })
      .where(eq(hero.id, ids[name] ?? ''));
};
const cardOf = async (id: string) => {
  const card = await get<BuildCard>(`/api/builds/${id}`);
  expect(card.status).toBe(200);
  return card.body;
};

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
  db = started.app.get(Db);
  ana = await signUp(base, 'Ana', 'ana@current.test');
  bo = await signUp(base, 'Bodhi', 'bo@current.test');
  cy = await signUp(base, 'Cyra', 'cy@current.test');

  await register(ana, 'Kriso');
  await record(ana, 'Kriso', 40, buildAt(1, 58, 1_000));
  ids['Kriso.now'] = await later(ana, 'Kriso', buildAt(2, 70, 5_000, 'pit_50'));

  await register(bo, 'Mott');
  await record(bo, 'Mott', 35, buildAt(1, 55, 2_000));

  await register(cy, 'Vex');
  await record(cy, 'Vex', 30, buildAt(1, 50, 1_500));
  ids['Vex.now'] = await later(cy, 'Vex', buildAt(2, 64, 3_000));
  await call(base, 'PATCH', '/api/profile', {
    token: cy.token,
    body: { publicProfile: false },
  });

  // Lyra set her record at level 80, then started over (a reset hero: the same hero, a new level-1 build).
  await register(ana, 'Lyra');
  await record(ana, 'Lyra', 20, buildAt(1, 80, 9_000));
  ids['Lyra.now'] = await later(ana, 'Lyra', buildAt(2, 1, 10));

  await setOnline(true, 'Kriso', 'Mott', 'Vex', 'Lyra');
});

afterAll(async () => {
  await started.close();
});

describe('a board row', () => {
  it("keeps its record and shows the hero as he is now, the record's build kept beside it", async () => {
    const all = await rows();
    expect(all.map((r) => [r.rank, r.hero.name, r.score])).toEqual([
      [1, 'Kriso', 40],
      [2, 'Mott', 35],
      [3, 'Vex', 30],
      [4, 'Lyra', 20],
    ]);
    const kriso = all[0];
    expect(kriso?.achievedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(kriso?.verdict).toBe('pending');
    // The record's build, whole, as the game's BOARDS opens it.
    expect(kriso?.build).toMatchObject({
      id: records['Kriso'],
      revision: 1,
      level: 58,
      dps: 1_000,
    });
    expect(kriso?.build.skills).toHaveLength(1);
    // The hero now: his newest build's numbers and border, checked since the checker makes an online hero's builds.
    expect(kriso?.current).toEqual({
      id: ids['Kriso.now'] ?? '',
      revision: 2,
      gameVersion: '0.15.4',
      level: 70,
      ascendancy: null,
      dps: 5_000,
      clearDps: 2_500,
      ehp: 9_000,
      life: 2_000,
      energyShield: 0,
      border: 'pit_50',
      verdict: 'verified',
      createdAt: expect.any(String),
    });
  });

  it("is its record's build when the hero has one build, with the record's verdict", async () => {
    const mott = await rowOf('Mott');
    expect(mott.current).toMatchObject({
      id: records['Mott'],
      revision: 1,
      level: 55,
      dps: 2_000,
      border: 'pit_30',
      verdict: 'pending',
    });
    expect(mott.current?.createdAt).toBe(mott.build.createdAt);
  });

  it('reads the newest build with every request, never a stale one', async () => {
    // An online hero's builds come from his realm; the hero builds route stands in for it while he is offline.
    await setOnline(false, 'Kriso');
    const third = await later(ana, 'Kriso', buildAt(3, 70, 6_500));
    await setOnline(true, 'Kriso');
    const kriso = await rowOf('Kriso');
    expect(kriso.current).toMatchObject({ id: third, revision: 3, dps: 6_500 });
    expect(kriso.score).toBe(40);
    expect(kriso.build.id).toBe(records['Kriso'] ?? '');
    ids['Kriso.now'] = third;
  });

  it("keeps a hidden player hidden, his hero's current build shown", async () => {
    const vex = await rowOf('Vex', bo);
    expect(vex.player).toEqual({
      userId: null,
      displayName: 'A hidden player',
      avatar: null,
      hidden: true,
    });
    expect(vex.supporter).toBeUndefined();
    expect(vex.current).toMatchObject({ id: ids['Vex.now'], level: 64 });
    expect((await cardOf(ids['Vex.now'] ?? '')).player).toBeNull();
    const old = await cardOf(records['Vex'] ?? '');
    expect(old.player).toBeNull();
    expect(old.current?.id).toBe(ids['Vex.now'] ?? '');
    // The player sees their own name on the row.
    expect((await rowOf('Vex', cy)).player).toMatchObject({
      displayName: 'Cyra',
      hidden: false,
    });
  });

  it('keeps a reset hero on the board with his record, and shows him as he is now', async () => {
    const lyra = await rowOf('Lyra');
    expect(lyra).toMatchObject({ rank: 4, score: 20 });
    expect(lyra.build).toMatchObject({ level: 80, dps: 9_000 });
    expect(lyra.current).toMatchObject({ id: ids['Lyra.now'], level: 1 });
  });

  it('keeps a deleted hero on the board with his last build, and off his player page', async () => {
    // Gone from his realm: retired, his builds and records kept (realm-sync.ts).
    await db
      .update(hero)
      .set({ retiredAt: new Date() })
      .where(eq(hero.id, ids['Lyra'] ?? ''));
    const lyra = await rowOf('Lyra');
    expect(lyra.score).toBe(20);
    expect(lyra.current?.id).toBe(ids['Lyra.now'] ?? '');
    const page = await get<PlayerPage>(`/api/players/${ana.id}`);
    expect(page.body.heroes.map((h) => h.hero.name)).toEqual(['Kriso']);
  });

  it("gives the caller's place the same way", async () => {
    const mine = await get<Neighbourhood>(
      '/api/leaderboards/pit_floor/me?around=1',
      ana,
    );
    expect(mine.status).toBe(200);
    expect(mine.body.entry?.build.id).toBe(records['Kriso'] ?? '');
    expect(mine.body.entry?.current?.id).toBe(ids['Kriso.now'] ?? '');
    expect(mine.body.neighbours.map((r) => r.current?.level)).toEqual([70, 55]);
  });

  it("is gone with its player's account", async () => {
    expect(
      (
        await post('/api/account/delete', bo, {
          password: 'a long enough password',
        })
      ).status,
    ).toBe(200);
    expect((await rows()).map((r) => r.hero.name)).toEqual([
      'Kriso',
      'Vex',
      'Lyra',
    ]);
    expect((await get(`/api/builds/${records['Mott']}`)).status).toBe(404);
  });
});

describe('a build card', () => {
  it("names the hero's newest build when it is not this one", async () => {
    const old = await cardOf(records['Kriso'] ?? '');
    expect(old).toMatchObject({ revision: 1, level: 58 });
    expect(old.current).toEqual({
      id: ids['Kriso.now'] ?? '',
      revision: 3,
      gameVersion: '0.15.4',
      level: 70,
      createdAt: expect.any(String),
    });
    expect('current' in (await cardOf(ids['Kriso.now'] ?? ''))).toBe(false);
  });
});

describe('a player page', () => {
  it("opens each hero's newest build, and names the build each record was set with", async () => {
    const page = await get<PlayerPage>(`/api/players/${ana.id}`);
    const kriso = page.body.heroes.find((h) => h.hero.name === 'Kriso');
    expect(kriso?.build?.id).toBe(ids['Kriso.now'] ?? '');
    expect(kriso?.records).toEqual([
      {
        board: 'pit_floor',
        score: 40,
        rank: 1,
        buildId: records['Kriso'] ?? '',
      },
    ]);
  });
});
