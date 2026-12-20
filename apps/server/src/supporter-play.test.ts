import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import { generateKeyPairSync, verify as verifySignature } from 'node:crypto';
import { tmpdir } from 'node:os';
import {
  SUPPORTER_SUBSCRIPTION,
  type SupporterStatus,
} from '@gravoth/contracts';
import { validate } from './config.js';
import { PLAY_API_BASE } from './supporter/play-developer-api.js';
import { tokenHash } from './supporter/supporters.service.js';
import { startTestApp, type TestApp } from './testing/app.js';
import { call, signUp, type Player } from './testing/http.js';

/**
 * The real Play client (`GooglePlayDeveloperApi`) against Google stood in for at `fetch`: the service account's signed
 * assertion traded for an access token, `purchases.subscriptionsv2.get` asked with it for the configured package, and
 * Google's refusals answered as 503 `PLAY_UNAVAILABLE`. Every log line the app writes, request and response bodies
 * included, is read for the purchase tokens: none may carry one. Without a service account the route is 503
 * `NOT_CONFIGURED`.
 *
 * The service account is a key pair made here for this run (never written anywhere); it signs in to nothing.
 */
const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const CLIENT_EMAIL = 'verify@gravoth-test.iam.gserviceaccount.com';
const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const serviceAccount = JSON.stringify({
  type: 'service_account',
  project_id: 'gravoth-test',
  private_key_id: 'test-key-1',
  private_key: keys.privateKey,
  client_email: CLIENT_EMAIL,
  token_uri: TOKEN_URI,
});

/** Purchase tokens and what Google answers for each: a status, and a body for 200. */
const google = new Map<string, { status: number; body?: unknown }>();
const seen: { assertions: Record<string, unknown>[]; paths: string[] } = {
  assertions: [],
  paths: [],
};
const ACCESS_TOKEN = 'ya29.stand-in-access';

const decode = (part: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >;

/** Google's token endpoint and the Play Developer API, answered here; anything else goes out as it would. */
const standInGoogle = (realFetch: typeof fetch): typeof fetch =>
  (async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url;
    if (url === TOKEN_URI) {
      const form = new URLSearchParams(
        init?.body instanceof URLSearchParams ? init.body : '',
      );
      const [header = '', claims = '', signature = ''] = (
        form.get('assertion') ?? ''
      ).split('.');
      const signed = verifySignature(
        'RSA-SHA256',
        Buffer.from(`${header}.${claims}`),
        keys.publicKey,
        Buffer.from(signature, 'base64url'),
      );
      seen.assertions.push({
        grant: form.get('grant_type'),
        header: decode(header),
        claims: decode(claims),
        signed,
      });
      return signed
        ? Response.json({
            access_token: ACCESS_TOKEN,
            expires_in: 3599,
            token_type: 'Bearer',
          })
        : Response.json({ error: 'invalid_grant' }, { status: 400 });
    }
    if (url.startsWith(`${PLAY_API_BASE}/`)) {
      const path = url.slice(PLAY_API_BASE.length);
      seen.paths.push(path);
      const authorized =
        new Headers(init?.headers).get('authorization') ===
        `Bearer ${ACCESS_TOKEN}`;
      if (!authorized)
        return Response.json(
          { error: { code: 401, status: 'UNAUTHENTICATED' } },
          { status: 401 },
        );
      const token = decodeURIComponent(path.split('/tokens/')[1] ?? '');
      const answer = google.get(token) ?? { status: 404 };
      return answer.status === 200
        ? Response.json(answer.body)
        : Response.json(
            {
              error: {
                code: answer.status,
                // Google's own message can name what it was asked; the server must not log it.
                message: `The purchase token ${token} was refused.`,
                status: answer.status === 403 ? 'PERMISSION_DENIED' : 'X',
              },
            },
            { status: answer.status },
          );
    }
    return realFetch(input, init);
  }) as typeof fetch;

const ACTIVE_TOKEN = 'gp-SECRET-active-0001.AO-J1Oz';
const REFUSED_TOKEN = 'gp-SECRET-refused-0002.AO-J1Oz';
const BROKEN_TOKEN = 'gp-SECRET-broken-0003.AO-J1Oz';
const CLAIMED_TOKEN = ACTIVE_TOKEN;
const UNKNOWN_TOKEN = 'gp-SECRET-unknown-0004.AO-J1Oz';
const SECRETS = [ACTIVE_TOKEN, REFUSED_TOKEN, BROKEN_TOKEN, UNKNOWN_TOKEN];

describe('the real Play client, against a stood-in Google', () => {
  let started: TestApp;
  let ana: Player;
  let bo: Player;
  const written: string[] = [];
  const spies: { mockRestore(): void }[] = [];
  const realFetch = globalThis.fetch;

  const subscribe = (who: Player, token: string) =>
    call<SupporterStatus & { error?: string }>(
      started.base,
      'POST',
      '/api/supporter/verify',
      {
        token: who.token,
        body: { productId: SUPPORTER_SUBSCRIPTION, purchaseToken: token },
      },
    );

  beforeAll(async () => {
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const)
      spies.push(
        spyOn(console, method).mockImplementation((...args: unknown[]) => {
          written.push(args.map(String).join(' '));
        }),
      );
    globalThis.fetch = standInGoogle(realFetch);
    started = await startTestApp({
      config: {
        LOG_LEVEL: 'debug',
        LOG_REQUEST_BODY: 'true',
        LOG_RESPONSE_BODY: 'true',
        // As server/.env holds it on the Pi: the key file's base64 on one line.
        GOOGLE_PLAY_SERVICE_ACCOUNT_JSON:
          Buffer.from(serviceAccount).toString('base64'),
      },
    });
    ana = await signUp(started.base, 'Ana', 'ana@play.test');
    bo = await signUp(started.base, 'Bodhi', 'bo@play.test');
  });

  afterAll(async () => {
    await started.close();
    globalThis.fetch = realFetch;
    for (const spy of spies) spy.mockRestore();
  });

  it('signs in as the service account and asks subscriptionsv2 for the package', async () => {
    const expiry = new Date(Date.now() + 30 * 86_400_000).toISOString();
    google.set(ACTIVE_TOKEN, {
      status: 200,
      body: {
        kind: 'androidpublisher#subscriptionPurchaseV2',
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
        lineItems: [
          {
            productId: SUPPORTER_SUBSCRIPTION,
            expiryTime: expiry,
            autoRenewingPlan: { autoRenewEnabled: true },
            offerDetails: { basePlanId: 'monthly' },
          },
        ],
      },
    });
    const reply = await subscribe(ana, ACTIVE_TOKEN);
    expect(reply).toMatchObject({
      status: 200,
      body: { active: true, plan: 'monthly', expiresAt: expiry },
    });

    expect(seen.assertions).toHaveLength(1);
    const now = Math.floor(Date.now() / 1000);
    const [assertion] = seen.assertions;
    expect(assertion).toMatchObject({
      grant: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      header: { alg: 'RS256', typ: 'JWT', kid: 'test-key-1' },
      claims: {
        iss: CLIENT_EMAIL,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: TOKEN_URI,
      },
      signed: true,
    });
    const claims = assertion?.['claims'] as { iat: number; exp: number };
    expect(Math.abs(claims.iat - now)).toBeLessThan(60);
    expect(claims.exp - claims.iat).toBe(3600);
    expect(seen.paths).toEqual([
      `/applications/com.petarzarkov.gravoth/purchases/subscriptionsv2/tokens/${encodeURIComponent(ACTIVE_TOKEN)}`,
    ]);
  });

  it('keeps its access token for the next call', async () => {
    expect((await subscribe(ana, ACTIVE_TOKEN)).status).toBe(200);
    expect(seen.assertions).toHaveLength(1);
    expect(seen.paths).toHaveLength(2);
  });

  it('answers 409 for a token another account holds, and inactive for one Google does not know', async () => {
    expect(await subscribe(bo, CLAIMED_TOKEN)).toMatchObject({
      status: 409,
      body: { error: 'PURCHASE_CLAIMED' },
    });
    expect(await subscribe(bo, UNKNOWN_TOKEN)).toMatchObject({
      status: 200,
      body: { active: false, expiresAt: null, plan: null },
    });
  });

  it('answers 503 PLAY_UNAVAILABLE when Google refuses the service account or fails', async () => {
    google.set(REFUSED_TOKEN, { status: 403 });
    google.set(BROKEN_TOKEN, { status: 500 });
    for (const token of [REFUSED_TOKEN, BROKEN_TOKEN])
      expect(await subscribe(bo, token)).toMatchObject({
        status: 503,
        body: { error: 'PLAY_UNAVAILABLE' },
      });
  });

  it('never writes a purchase token to the log, bodies and failures included', async () => {
    await Bun.sleep(50);
    const all = written.join('\n');
    // The lines are there: the request lines, the checks, the failure with Google's own status.
    expect(all).toContain('/api/supporter/verify');
    expect(all).toContain('supporter verified');
    expect(all).toContain(tokenHash(ACTIVE_TOKEN).slice(0, 12));
    expect(all).toContain('PERMISSION_DENIED');
    expect(all).toContain('supporter token held by another account');
    for (const secret of SECRETS) {
      expect(all).not.toContain(secret);
      expect(all).not.toContain(encodeURIComponent(secret));
    }
    expect(all).not.toContain(ACCESS_TOKEN);
    expect(all).not.toContain('PRIVATE KEY');
  });
});

describe('without a service account', () => {
  let started: TestApp;

  beforeAll(async () => {
    started = await startTestApp();
  });

  afterAll(async () => {
    await started.close();
  });

  it('answers 503 NOT_CONFIGURED, and the rest of the server works', async () => {
    const player = await signUp(started.base, 'Cyra', 'cy@play.test');
    expect(
      await call(started.base, 'POST', '/api/supporter/verify', {
        token: player.token,
        body: {
          productId: SUPPORTER_SUBSCRIPTION,
          purchaseToken: 'anything',
        },
      }),
    ).toMatchObject({ status: 503, body: { error: 'NOT_CONFIGURED' } });
    expect((await call(started.base, 'GET', '/api/leaderboards')).status).toBe(
      200,
    );
  });
});

describe('the service account in the config', () => {
  const messageOf = (env: Record<string, string>): string => {
    try {
      validate(env);
    } catch (error) {
      return (error as Error).message;
    }
    return '';
  };

  it('is read from its JSON or its base64, and is optional', () => {
    expect(validate({}).googlePlay).toEqual({
      packageName: 'com.petarzarkov.gravoth',
      serviceAccount: undefined,
    });
    for (const value of [
      serviceAccount,
      Buffer.from(serviceAccount).toString('base64'),
    ])
      expect(
        validate({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: value }).googlePlay
          .serviceAccount,
      ).toMatchObject({
        clientEmail: CLIENT_EMAIL,
        tokenUri: TOKEN_URI,
        keyId: 'test-key-1',
      });
  });

  it('is read from its file', async () => {
    const path = `${tmpdir()}/gravoth-test-service-account-${process.pid}.json`;
    await Bun.write(path, serviceAccount);
    try {
      expect(
        validate({ GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: path }).googlePlay
          .serviceAccount?.clientEmail,
      ).toBe(CLIENT_EMAIL);
    } finally {
      await Bun.file(path).delete();
    }
    expect(
      messageOf({ GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: '/nowhere/key.json' }),
    ).toContain(
      'GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: cannot read /nowhere/key.json',
    );
  });

  it('refuses a broken key without echoing it, and both ways at once', () => {
    const broken = JSON.stringify({
      type: 'service_account',
      client_email: CLIENT_EMAIL,
      private_key: 'not-a-pem-SECRET',
    });
    const message = messageOf({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: broken });
    expect(message).toContain('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');
    expect(message).toContain('not a PEM private key');
    expect(message).not.toContain('SECRET');
    expect(
      messageOf({ GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: 'garbage-SECRET' }),
    ).not.toContain('SECRET');
    expect(
      messageOf({
        GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify({ type: 'user' }),
      }),
    ).toContain('lacks type: service_account, client_email, private_key');
    expect(
      messageOf({
        GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: serviceAccount,
        GOOGLE_PLAY_SERVICE_ACCOUNT_FILE: '/x.json',
      }),
    ).toContain('set one, not both');
  });
});
