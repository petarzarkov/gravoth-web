import { sign } from 'node:crypto';
import { Logger } from '@dunx/core';
import { AppConfigService } from '../config.js';
import type { ServiceAccount } from './service-account.js';

/**
 * A subscription purchase as the Google Play Developer API's `purchases.subscriptionsv2.get` answers it
 * (`SubscriptionPurchaseV2`), the fields the supporter check reads. Every one may be missing from an answer.
 */
export interface SubscriptionPurchaseV2 {
  /** `SUBSCRIPTION_STATE_ACTIVE`, `_IN_GRACE_PERIOD`, `_CANCELED`, `_ON_HOLD`, `_PAUSED`, `_EXPIRED`, `_PENDING`, ... */
  readonly subscriptionState?: string;
  readonly lineItems?: readonly {
    readonly productId?: string;
    /** RFC 3339. */
    readonly expiryTime?: string;
    readonly offerDetails?: { readonly basePlanId?: string };
  }[];
  /** The purchase this one replaced (an upgrade, a downgrade, a re-subscription). */
  readonly linkedPurchaseToken?: string;
  /** Set (an empty object) for a license tester's purchase. */
  readonly testPurchase?: object;
}

/** Google Play could not be asked: unreachable, an error, or it refused the service account. Never carries the token. */
export class PlayUnavailable extends Error {
  override readonly name = 'PlayUnavailable';
}

/**
 * What the server asks Google Play about the game's purchases. An abstract class so a suite stands it in (the real one
 * needs Google's credentials and a real purchase); `GooglePlayDeveloperApi` is the one the app binds.
 */
export abstract class PlayDeveloperApi {
  /** False while the server has no service account: the verify route answers 503 `NOT_CONFIGURED`. */
  abstract get configured(): boolean;
  /**
   * `purchases.subscriptionsv2.get` for the configured package. Null when Google Play does not know the token (404,
   * 410, or 400 for a malformed one). Throws `PlayUnavailable` for anything else.
   */
  abstract subscription(
    purchaseToken: string,
  ): Promise<SubscriptionPurchaseV2 | null>;
}

const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
export const PLAY_API_BASE =
  'https://androidpublisher.googleapis.com/androidpublisher/v3';
/** How long a call to Google waits. */
const TIMEOUT_MS = 10_000;
/** An access token is used until this long before Google says it ends. */
const TOKEN_MARGIN_MS = 60_000;

const base64url = (value: string | Uint8Array): string =>
  Buffer.from(value).toString('base64url');

/** Google's own error status (`PERMISSION_DENIED`), from an error body, if it has one. Never the message. */
const googleStatus = async (response: Response): Promise<string> => {
  try {
    const body = (await response.json()) as {
      error?: { status?: unknown } | string;
    };
    if (typeof body.error === 'string') return body.error;
    if (typeof body.error?.status === 'string') return body.error.status;
  } catch {
    // Not JSON: the HTTP status says enough.
  }
  return 'unknown';
};

/**
 * The Google Play Developer API over plain `fetch`: a service account's signed assertion (RS256, the
 * `androidpublisher` scope) is traded at Google's token endpoint for an access token, kept until a minute before it
 * ends, and `purchases.subscriptionsv2.get` is asked with it. The purchase token travels only in the request's path:
 * no error, and no log line, carries it or the URL.
 */
export class GooglePlayDeveloperApi extends PlayDeveloperApi {
  private readonly account: ServiceAccount | undefined;
  private readonly packageName: string;
  private access: { token: string; until: number } | undefined;

  constructor(
    config: AppConfigService,
    private readonly logger: Logger,
  ) {
    super();
    const { serviceAccount, packageName } = config.get('googlePlay');
    this.account = serviceAccount;
    this.packageName = packageName;
  }

  get configured(): boolean {
    return this.account !== undefined;
  }

  async subscription(
    purchaseToken: string,
  ): Promise<SubscriptionPurchaseV2 | null> {
    const url = `${PLAY_API_BASE}/applications/${encodeURIComponent(this.packageName)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;
    const ask = async (token: string) =>
      this.fetch(url, { headers: { authorization: `Bearer ${token}` } });
    let response = await ask(await this.accessToken());
    if (response.status === 401) {
      // The access token was revoked or rotated early: one fresh one.
      this.access = undefined;
      response = await ask(await this.accessToken());
    }
    if (response.ok) return (await response.json()) as SubscriptionPurchaseV2;
    if ([400, 404, 410].includes(response.status)) return null;
    const status = await googleStatus(response);
    throw new PlayUnavailable(
      response.status === 401 || response.status === 403
        ? `Google Play refused the service account (${response.status} ${status}): check that the Google Play Android Developer API is enabled and the account is invited in Play Console with access to financial data`
        : `Google Play answered ${response.status} ${status}`,
    );
  }

  /** The cached access token, or a new one from Google's token endpoint. */
  private async accessToken(): Promise<string> {
    const account = this.account;
    if (account === undefined)
      throw new PlayUnavailable('no service account configured');
    const now = Date.now();
    if (this.access !== undefined && this.access.until > now)
      return this.access.token;
    const issued = Math.floor(now / 1000);
    const header = base64url(
      JSON.stringify({
        alg: 'RS256',
        typ: 'JWT',
        ...(account.keyId === undefined ? {} : { kid: account.keyId }),
      }),
    );
    const claims = base64url(
      JSON.stringify({
        iss: account.clientEmail,
        scope: SCOPE,
        aud: account.tokenUri,
        iat: issued,
        exp: issued + 3600,
      }),
    );
    const signature = base64url(
      sign(
        'RSA-SHA256',
        Buffer.from(`${header}.${claims}`),
        account.privateKey,
      ),
    );
    const response = await this.fetch(account.tokenUri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${header}.${claims}.${signature}`,
      }),
    });
    if (!response.ok)
      throw new PlayUnavailable(
        `Google's token endpoint refused the service account (${response.status} ${await googleStatus(response)}): check the key in GOOGLE_PLAY_SERVICE_ACCOUNT_JSON or _FILE`,
      );
    const body = (await response.json()) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
    if (typeof body.access_token !== 'string')
      throw new PlayUnavailable("Google's token endpoint gave no access token");
    const seconds =
      typeof body.expires_in === 'number' ? body.expires_in : 3600;
    this.access = {
      token: body.access_token,
      until: now + Math.max(0, seconds * 1000 - TOKEN_MARGIN_MS),
    };
    this.logger.debug('google play access token', { expiresIn: seconds });
    return body.access_token;
  }

  /** `fetch` with a timeout, its own failure (which can name the URL) replaced by one that does not. */
  private async fetch(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const reason =
        error instanceof Error && error.name === 'TimeoutError'
          ? `no answer in ${TIMEOUT_MS / 1000} s`
          : 'unreachable';
      throw new PlayUnavailable(`Google Play is ${reason}`);
    }
  }
}
