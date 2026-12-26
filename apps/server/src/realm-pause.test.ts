import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { provide } from '@dunx/core';
import type { RealmLeaseView, RealmWritten } from '@gravoth/contracts';
import { SQL } from 'bun';
import { AppConfigService } from './config.js';
import { ValidatorClient } from './gravoth/validator.client.js';
import { RealmSync } from './realm/realm-sync.js';
import { startTestApp, type TestApp } from './testing/app.js';
import { call, signUp, type Player } from './testing/http.js';
import { heroOf, realmOf, StandInValidator } from './testing/realm-checker.js';

/**
 * A game that is swiped away: Android sends it no quit, so the upload it makes when it pauses is its last word and ends
 * the lease. The device stays the holder, so a game that was only paused goes on without noticing.
 */

let started: TestApp;
let base = '';
let sql: SQL;
let sync: RealmSync;
let ana: Player;

const heroes = realmOf(heroOf(1, 'Ashgrove', 59), heroOf(2, 'Wren', 44));

const lease = (deviceId: string, force = false) =>
  call<RealmLeaseView & { error?: string }>(base, 'POST', '/api/realm/lease', {
    token: ana.token,
    body: { deviceId, force },
  });
const upload = async (
  deviceId: string,
  baseRevision: number,
  reason: 'checkpoint' | 'pause',
) => {
  const reply = await call<RealmWritten & { error?: string }>(
    base,
    'PUT',
    '/api/realm',
    {
      token: ana.token,
      body: { deviceId, baseRevision, data: heroes, reason },
      headers: { 'x-gravoth-client': 'game/0.15.9' },
    },
  );
  await sync.settled(ana.id);
  return reply;
};
/** Whether a lease lives, and the device the realm names. */
const held = async () => {
  const [row] =
    await sql`SELECT lease_until > now() AS live, lease_device FROM realms WHERE user_id = ${ana.id}`;
  return [row.live, row.lease_device];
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
  sql = new SQL(started.database.url, { max: 1 });
  sync = started.app.get(RealmSync);
  ana = await signUp(base, 'Ana', 'ana@pause.test');
});

afterAll(async () => {
  await sql.close();
  await started.close();
});

describe('a game that is swiped away', () => {
  it('holds the realm with any other upload', async () => {
    expect((await lease('phone')).status).toBe(200);
    expect((await upload('phone', 0, 'checkpoint')).body.revision).toBe(1);
    expect(await held()).toEqual([true, 'phone']);
    expect((await lease('tablet')).status).toBe(409);
  });

  it('gives the realm back with its pause upload, and goes on as before when it returns', async () => {
    const paused = await upload('phone', 1, 'pause');
    expect([paused.status, paused.body.revision]).toEqual([200, 2]);
    expect(await held()).toEqual([false, 'phone']);

    // The phone comes back: its next upload lands without a new lease call, and holds the realm again.
    expect((await upload('phone', 2, 'checkpoint')).body.revision).toBe(3);
    expect(await held()).toEqual([true, 'phone']);
  });

  it('leaves the realm to another device without force, which then holds it', async () => {
    await upload('phone', 3, 'pause');
    const tablet = await lease('tablet');
    expect([tablet.status, tablet.body.revision]).toEqual([200, 4]);
    const late = await upload('phone', 4, 'checkpoint');
    expect([late.status, late.body.error]).toEqual([409, 'LEASE_LOST']);
    expect((await lease('phone')).status).toBe(409);
  });

  it('ends no other device’s lease with a late pause', async () => {
    const late = await upload('phone', 4, 'pause');
    expect([late.status, late.body.error]).toEqual([409, 'LEASE_LOST']);
    expect(await held()).toEqual([true, 'tablet']);
  });
});
