import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { startTestApp, type TestApp } from './testing/app.js';

/**
 * The app as it boots: Gravoth's own routes answer, and the scaffold's example routes
 * (ledger, catalog, reports, trace, limits, the cache sessions, the chat lobby, the
 * profile demo) are gone, so nothing but what the game needs faces the tunnel.
 */
let started: TestApp;
let base = '';

beforeAll(async () => {
  started = await startTestApp();
  base = started.base;
});

afterAll(async () => {
  await started.close();
});

const getJson = async <T>(path: string) => {
  const response = await fetch(`${base}${path}`);
  return { status: response.status, body: (await response.json()) as T };
};

describe('Gravoth routes', () => {
  it('answers /api/health while the process serves: Postgres up, the rules checker down', async () => {
    const response = await fetch(`${base}/api/health`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      status: string;
      database: string;
      validator: string;
      uptimeSeconds: number;
    };
    expect(body.status).toBe('ok');
    // No validator runs beside a test.
    expect(body.validator).toBe('down');
    expect(body.database).toBe('up');
    expect(body.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('answers /api/meta with the service name and the oldest game it serves', async () => {
    const response = await fetch(`${base}/api/meta`);

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      service: string;
      minGameVersion: string;
    };
    expect(body.service).toBe('gravoth');
    expect(body.minGameVersion).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe('accounts with nothing configured', () => {
  it('offers guest and email sign-in only, with no OAuth client set', async () => {
    const response = await fetch(`${base}/api/account/methods`);

    expect(await response.json()).toEqual({ methods: ['guest', 'email'] });
  });
});

describe('the scaffold examples are gone', () => {
  const removed = [
    'ledger',
    'ledger/page',
    'catalog',
    'catalog/dunx',
    'reports',
    'reports/health',
    'trace',
    'limits/burst',
    'limits/exempt',
    'cache',
    'cache/demo',
    // `/api/profile` is the player's own profile now (social/); the demo's sub-routes stay gone.
    'profile/audit',
    'profile/anonymous',
    // The scaffold's chat lobby; decision 228's chat lives under /api/chat/global, /direct and the rest.
    'chat',
    'chat/lobby',
  ];

  for (const path of removed) {
    it(`/api/${path} is not found`, async () => {
      const response = await fetch(`${base}/api/${path}`);

      expect(response.status).toBe(404);
    });
  }

  it('documents exactly the game, account, profile, friends (suggestions too), heroes, player, board, cloud save, realm, chat, moderation and supporter routes', async () => {
    const response = await fetch(`${base}/api/openapi.json`);
    expect(response.status).toBe(200);
    const document = (await response.json()) as {
      paths: Record<string, unknown>;
    };

    // better-auth's own endpoints are contributed under /api/auth; everything else is ours.
    const ours = Object.keys(document.paths)
      .filter((path) => !path.startsWith('/api/auth/'))
      .sort();
    expect(ours).toEqual([
      '/api/account',
      '/api/account/delete',
      '/api/account/email-verified',
      '/api/account/game-sign-in',
      '/api/account/game-sign-in/done',
      '/api/account/game-sign-in/exchange',
      '/api/account/methods',
      '/api/account/reset-password',
      '/api/admin/chat/messages',
      '/api/admin/chat/messages/{id}/hide',
      '/api/admin/chat/mutes',
      '/api/admin/chat/mutes/{userId}/remove',
      '/api/admin/chat/reports',
      '/api/admin/chat/reports/{id}/resolve',
      '/api/blocks',
      '/api/blocks/{userId}/remove',
      '/api/builds/{id}',
      '/api/chat/direct',
      '/api/chat/direct/{userId}',
      '/api/chat/direct/{userId}/read',
      '/api/chat/global',
      '/api/chat/messages/{id}/report',
      '/api/chat/rules/accept',
      '/api/chat/unread',
      '/api/friends',
      '/api/friends/requests',
      '/api/friends/requests/incoming',
      '/api/friends/requests/outgoing',
      '/api/friends/requests/{id}/accept',
      '/api/friends/requests/{id}/cancel',
      '/api/friends/requests/{id}/decline',
      '/api/friends/suggestions',
      '/api/friends/suggestions/{userId}/dismiss',
      '/api/friends/{userId}/remove',
      '/api/health',
      '/api/heroes',
      '/api/heroes/active',
      '/api/heroes/name-check',
      '/api/heroes/{id}/builds',
      '/api/leaderboards',
      '/api/leaderboards/{key}',
      '/api/leaderboards/{key}/me',
      '/api/leaderboards/{key}/scores',
      '/api/meta',
      '/api/players/{userId}',
      '/api/profile',
      '/api/realm',
      '/api/realm/lease',
      '/api/realm/release',
      '/api/saves/me',
      '/api/supporter/verify',
    ]);
  });
});

describe('the board catalog', () => {
  it('has the game boards, each with a hardcore twin', async () => {
    const all = await getJson<{
      boards: {
        key: string;
        title: string;
        hardcore: boolean;
        sort: string;
        format: string;
        season: number;
        frozen: boolean;
      }[];
    }>('/api/leaderboards');

    expect(all.status).toBe(200);
    expect(all.body.boards).toHaveLength(14);
    expect(
      all.body.boards.find((b) => b.key === 'map_s16' && !b.hardcore),
    ).toMatchObject({
      title: 'Fastest S16 map clear',
      sort: 'asc',
      format: 'time_ms',
      season: 0,
      frozen: true,
    });
    // Decision 313: the Ruin's boards, in their season, by the game's seasonal key too.
    expect(
      all.body.boards.find((b) => b.key === 'ruin' && !b.hardcore),
    ).toMatchObject({
      title: 'Highest Ruin',
      sort: 'desc',
      format: 'number',
      season: 1,
      frozen: false,
    });
    const byGameKey = await getJson<{
      board: { key: string; season: number; hardcore: boolean };
    }>('/api/leaderboards/hc_ruin25_s1');
    expect(byGameKey.status).toBe(200);
    expect(byGameKey.body.board).toMatchObject({
      key: 'ruin25',
      season: 1,
      hardcore: true,
    });
    const hardcore = await getJson<{
      boards: { title: string; hardcore: boolean }[];
    }>('/api/leaderboards?hardcore=true');
    expect(hardcore.body.boards.map((b) => b.title)).toContain(
      'Hardcore deepest Bone Pit floor',
    );
    expect(hardcore.body.boards.every((b) => b.hardcore)).toBe(true);
    expect((await fetch(`${base}/api/leaderboards/no_such_board`)).status).toBe(
      404,
    );
  });

  it('gives the game every board under its game key (a season in the key)', async () => {
    const response = await fetch(`${base}/api/leaderboards`, {
      headers: { 'x-gravoth-client': 'game/0.15.3' },
    });
    const body = (await response.json()) as {
      boards: { key: string; hardcore: boolean; season: number }[];
    };
    expect(response.status).toBe(200);
    const keys = body.boards.map((b) => b.key);
    expect(keys).toContain('ruin_s1');
    expect(keys).toContain('ruin25_s1');
    expect(keys).toContain('pit_floor');
    expect(keys).not.toContain('ruin');
    expect(
      body.boards.find((b) => b.key === 'ruin_s1' && b.hardcore),
    ).toMatchObject({ season: 1 });
  });
});
