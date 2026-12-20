import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { provide } from '@dunx/core';
import {
  SUPPORTER_SUBSCRIPTION,
  type BuildCard,
  type BuildSnapshot,
  type EntryView,
  type Page,
  type PlayerPage,
  type SupporterStatus,
} from '@gravoth/contracts';
import { eq } from 'drizzle-orm';
import { Db } from './database/db.js';
import { supporterEntitlement } from './database/schema.js';
import {
  PlayDeveloperApi,
  PlayUnavailable,
  type SubscriptionPurchaseV2,
} from './supporter/play-developer-api.js';
import { tokenHash } from './supporter/supporters.service.js';
import { startTestApp, type TestApp } from './testing/app.js';
import { call, guest, signUp, type Player } from './testing/http.js';

/**
 * The supporter subscription online (game 0.15.5) with Google Play stood in for: `POST /api/supporter/verify` for every
 * subscription state Play has, a token another account holds, an unknown product, no credentials and Google not
 * answering; then the lantern badge's flag on board rows, build cards and player pages, compared at read time.
 * supporter-play.test.ts drives the real Play client against a stubbed Google.
 */
class StandInPlay extends PlayDeveloperApi {
  isConfigured = true;
  readonly purchases = new Map<
    string,
    SubscriptionPurchaseV2 | 'unavailable'
  >();
  readonly asked: string[] = [];

  get configured(): boolean {
    return this.isConfigured;
  }

  async subscription(token: string): Promise<SubscriptionPurchaseV2 | null> {
    this.asked.push(token);
    const found = this.purchases.get(token);
    if (found === 'unavailable')
      throw new PlayUnavailable('Google Play answered 500 INTERNAL');
    return found ?? null;
  }
}

const DAY = 86_400_000;
const purchase = (
  state: string,
  expiresInDays: number,
  basePlanId = 'monthly',
  productId: string = SUPPORTER_SUBSCRIPTION,
): SubscriptionPurchaseV2 => ({
  subscriptionState: `SUBSCRIPTION_STATE_${state}`,
  lineItems: [
    {
      productId,
      expiryTime: new Date(Date.now() + expiresInDays * DAY).toISOString(),
      offerDetails: { basePlanId },
    },
  ],
});

const play = new StandInPlay();
let started: TestApp;
let base = '';
let db: Db;
let ana: Player;
let bo: Player;
let cy: Player;

const verify = (who: Player | undefined, body: Record<string, unknown>) =>
  call<SupporterStatus & { error?: string }>(
    base,
    'POST',
    '/api/supporter/verify',
    { token: who?.token, body },
  );
const subscribe = (who: Player, token: string) =>
  verify(who, { productId: SUPPORTER_SUBSCRIPTION, purchaseToken: token });

const build: BuildSnapshot = {
  revision: 1,
  gameVersion: '0.15.5',
  level: 40,
  ascendancy: null,
  skills: [],
  gear: [],
  talents: {},
  atlas: {},
  auras: [],
  extras: {},
  summary: {
    dps: 900,
    clearDps: 700,
    ehp: 8_000,
    life: 2_000,
    energyShield: 0,
  },
};

/** A hero with a score on the Pit floor board, and its build's id. */
const onBoard = async (who: Player, name: string, score: number) => {
  const hero = await call<{ hero: { id: string } }>(
    base,
    'POST',
    '/api/heroes',
    {
      token: who.token,
      body: { name, class: 'barbarian' },
    },
  );
  const posted = await call<{ entry: { buildId: string } }>(
    base,
    'POST',
    '/api/leaderboards/pit_floor/scores',
    { token: who.token, body: { heroId: hero.body.hero.id, score, build } },
  );
  expect(posted.status).toBe(200);
  return posted.body.entry.buildId;
};

const board = async () =>
  (
    await call<{ entries: Page<EntryView> }>(
      base,
      'GET',
      '/api/leaderboards/pit_floor',
    )
  ).body.entries.data;
const rowOf = async (name: string) =>
  (await board()).find((entry) => entry.hero.name === name);

beforeAll(async () => {
  started = await startTestApp({
    overrides: [provide(PlayDeveloperApi, { useValue: play })],
    // Offline heroes on the boards (v0.13.0's), so a score is a row without a realm.
    config: { BOARDS_ONLINE_ONLY: 'false' },
  });
  base = started.base;
  db = started.app.get(Db);
  ana = await signUp(base, 'Ana', 'ana@supporter.test');
  bo = await signUp(base, 'Bodhi', 'bo@supporter.test');
  cy = await signUp(base, 'Cyra', 'cy@supporter.test');
});

afterAll(async () => {
  await started.close();
});

describe('POST /api/supporter/verify', () => {
  it('needs a session', async () => {
    expect(
      (
        await verify(undefined, {
          productId: SUPPORTER_SUBSCRIPTION,
          purchaseToken: 'x',
        })
      ).status,
    ).toBe(401);
  });

  it('refuses a product it does not know with 400 UNKNOWN_PRODUCT, before asking Google', async () => {
    const asked = play.asked.length;
    for (const productId of ['supporter_bundle_all', 'gold_pack'])
      expect(
        await verify(ana, { productId, purchaseToken: 'tok-unknown' }),
      ).toMatchObject({ status: 400, body: { error: 'UNKNOWN_PRODUCT' } });
    expect(play.asked.length).toBe(asked);
  });

  it('answers each of Play’s states: paid up is active, the rest is not', async () => {
    const cases: [string, number, boolean][] = [
      ['ACTIVE', 30, true],
      ['IN_GRACE_PERIOD', 3, true],
      // Cancelled, but paid up until its expiry.
      ['CANCELED', 12, true],
      ['CANCELED', -1, false],
      ['EXPIRED', -2, false],
      // On hold and paused keep an expiry ahead and still are not paid up.
      ['ON_HOLD', 5, false],
      ['PAUSED', 20, false],
      ['PENDING', 30, false],
      // Paid-up state, expiry behind: what a late answer can say.
      ['ACTIVE', -1, false],
    ];
    for (const [i, [state, days, active]] of cases.entries()) {
      const token = `tok-state-${i}`;
      const bought = purchase(state, days, 'yearly');
      play.purchases.set(token, bought);
      // Each on its own account: one entitlement per account, so one would keep another's active one.
      const who = await signUp(base, `State${i}`, `state${i}@supporter.test`);
      const reply = await subscribe(who, token);
      expect(reply.status).toBe(200);
      expect(reply.body).toEqual({
        active,
        expiresAt: bought.lineItems?.[0]?.expiryTime ?? null,
        plan: 'yearly',
      });
      const [row] = await db
        .select()
        .from(supporterEntitlement)
        .where(eq(supporterEntitlement.userId, who.id));
      expect(row?.state).toBe(state);
    }
  });

  it('keeps the token’s SHA-256, never the token, and the plan and expiry Play gave', async () => {
    play.purchases.set('tok-ana-monthly', purchase('ACTIVE', 30, 'monthly'));
    const reply = await subscribe(ana, 'tok-ana-monthly');
    expect(reply.body).toMatchObject({ active: true, plan: 'monthly' });

    const [row] = await db
      .select()
      .from(supporterEntitlement)
      .where(eq(supporterEntitlement.userId, ana.id));
    expect(row).toMatchObject({
      productId: SUPPORTER_SUBSCRIPTION,
      plan: 'monthly',
      state: 'ACTIVE',
      tokenSha256: tokenHash('tok-ana-monthly'),
      linkedTokenSha256: null,
      testPurchase: false,
    });
    // Nothing in the table is a token (each starts `tok-` here).
    expect(
      JSON.stringify(await db.select().from(supporterEntitlement)),
    ).not.toContain('tok-');
  });

  it('refuses a token another account holds with 409 PURCHASE_CLAIMED, without asking Google', async () => {
    const asked = play.asked.length;
    expect(await subscribe(bo, 'tok-ana-monthly')).toMatchObject({
      status: 409,
      body: { error: 'PURCHASE_CLAIMED' },
    });
    expect(play.asked.length).toBe(asked);
    // The holder may send it again, as the game does at launch.
    expect((await subscribe(ana, 'tok-ana-monthly')).status).toBe(200);
  });

  it('answers a token Play does not know, or one of another product, as inactive and keeps nothing', async () => {
    play.purchases.set(
      'tok-other-product',
      purchase('ACTIVE', 30, 'monthly', 'some_other_sub'),
    );
    for (const token of ['tok-nobody-knows', 'tok-other-product'])
      expect(await subscribe(cy, token)).toMatchObject({
        status: 200,
        body: { active: false, expiresAt: null, plan: null },
      });
    expect(
      await db
        .select()
        .from(supporterEntitlement)
        .where(eq(supporterEntitlement.userId, cy.id)),
    ).toEqual([]);
  });

  it('keeps an active entitlement when an old purchase comes in, and takes a newer one', async () => {
    play.purchases.set('tok-ana-old', purchase('EXPIRED', -40));
    expect((await subscribe(ana, 'tok-ana-old')).body.active).toBe(false);
    const [kept] = await db
      .select()
      .from(supporterEntitlement)
      .where(eq(supporterEntitlement.userId, ana.id));
    expect(kept?.tokenSha256).toBe(tokenHash('tok-ana-monthly'));

    // An upgrade to yearly: a new token, linked to the old one.
    play.purchases.set('tok-ana-yearly', {
      ...purchase('ACTIVE', 365, 'yearly'),
      linkedPurchaseToken: 'tok-ana-monthly',
      testPurchase: {},
    });
    expect((await subscribe(ana, 'tok-ana-yearly')).body).toMatchObject({
      active: true,
      plan: 'yearly',
    });
    const [upgraded] = await db
      .select()
      .from(supporterEntitlement)
      .where(eq(supporterEntitlement.userId, ana.id));
    expect(upgraded).toMatchObject({
      tokenSha256: tokenHash('tok-ana-yearly'),
      linkedTokenSha256: tokenHash('tok-ana-monthly'),
      plan: 'yearly',
      testPurchase: true,
    });
    // The monthly token is no one's now.
    play.purchases.set('tok-ana-monthly', purchase('EXPIRED', -1));
    expect((await subscribe(cy, 'tok-ana-monthly')).status).toBe(200);
  });

  it('answers 503 PLAY_UNAVAILABLE when Google fails, and 503 NOT_CONFIGURED without credentials', async () => {
    play.purchases.set('tok-flaky', 'unavailable');
    expect(await subscribe(bo, 'tok-flaky')).toMatchObject({
      status: 503,
      body: { error: 'PLAY_UNAVAILABLE' },
    });
    play.isConfigured = false;
    try {
      const asked = play.asked.length;
      expect(await subscribe(bo, 'tok-anything')).toMatchObject({
        status: 503,
        body: { error: 'NOT_CONFIGURED' },
      });
      expect(play.asked.length).toBe(asked);
    } finally {
      play.isConfigured = true;
    }
  });
});

describe('the lantern badge', () => {
  let anaBuild = '';
  let boBuild = '';

  beforeAll(async () => {
    anaBuild = await onBoard(ana, 'Lumen', 500);
    boBuild = await onBoard(bo, 'Grist', 400);
  });

  it('is on a supporter’s board row, and on no one else’s', async () => {
    const lumen = await rowOf('Lumen');
    const grist = await rowOf('Grist');
    expect(lumen?.supporter).toBe(true);
    expect(grist).toBeDefined();
    expect(grist && 'supporter' in grist).toBe(false);
    const mine = await call<{ entry: EntryView | null }>(
      base,
      'GET',
      '/api/leaderboards/pit_floor/me',
      { token: ana.token },
    );
    expect(mine.body.entry?.supporter).toBe(true);
  });

  it('is on the build card and the player page', async () => {
    const card = await call<BuildCard>(base, 'GET', `/api/builds/${anaBuild}`);
    expect(card.body.supporter).toBe(true);
    const page = await call<PlayerPage>(base, 'GET', `/api/players/${ana.id}`);
    expect(page.body.supporter).toBe(true);

    const other = await call<BuildCard>(base, 'GET', `/api/builds/${boBuild}`);
    expect('supporter' in other.body).toBe(false);
    const otherPage = await call<PlayerPage>(
      base,
      'GET',
      `/api/players/${bo.id}`,
    );
    expect('supporter' in otherPage.body).toBe(false);
  });

  it('goes the moment the expiry passes, with no new check', async () => {
    await db
      .update(supporterEntitlement)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(supporterEntitlement.userId, ana.id));
    expect('supporter' in ((await rowOf('Lumen')) ?? {})).toBe(false);
    const card = await call<BuildCard>(base, 'GET', `/api/builds/${anaBuild}`);
    expect('supporter' in card.body).toBe(false);

    // Renewed: the game sends the token at launch and Play gives the next expiry.
    play.purchases.set('tok-ana-yearly', purchase('ACTIVE', 365, 'yearly'));
    expect((await subscribe(ana, 'tok-ana-yearly')).body.active).toBe(true);
    expect((await rowOf('Lumen'))?.supporter).toBe(true);
  });

  it('is not on a hidden player’s row or card', async () => {
    await call(base, 'PATCH', '/api/profile', {
      token: ana.token,
      body: { publicProfile: false },
    });
    try {
      const row = await rowOf('Lumen');
      expect(row?.player.hidden).toBe(true);
      expect(row && 'supporter' in row).toBe(false);
      const card = await call<BuildCard>(
        base,
        'GET',
        `/api/builds/${anaBuild}`,
      );
      expect(card.body.player).toBeNull();
      expect('supporter' in card.body).toBe(false);
      // The player sees their own page, badge and all.
      const own = await call<PlayerPage>(
        base,
        'GET',
        `/api/players/${ana.id}`,
        { token: ana.token },
      );
      expect(own.body.supporter).toBe(true);
    } finally {
      await call(base, 'PATCH', '/api/profile', {
        token: ana.token,
        body: { publicProfile: true },
      });
    }
  });

  it('follows a guest onto the account it signs up to', async () => {
    const visitor = await guest(base);
    play.purchases.set('tok-guest', purchase('ACTIVE', 30));
    expect((await subscribe(visitor, 'tok-guest')).body.active).toBe(true);

    const upgraded = await call<{ user: { id: string } }>(
      base,
      'POST',
      '/api/auth/sign-up/email',
      {
        token: visitor.token,
        body: {
          name: 'Wren',
          email: 'wren@supporter.test',
          password: 'a long enough password',
        },
      },
    );
    expect(upgraded.status).toBe(200);
    const page = await call<PlayerPage>(
      base,
      'GET',
      `/api/players/${upgraded.body.user.id}`,
    );
    expect(page.body.supporter).toBe(true);
    // Still one account's token: the guest is gone, the account holds it.
    expect(
      (
        await subscribe(
          { ...visitor, token: upgraded.token ?? '' },
          'tok-guest',
        )
      ).status,
    ).toBe(200);
  });
});
