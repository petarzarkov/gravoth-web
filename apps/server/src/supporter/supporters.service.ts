import { Logger } from '@dunx/core';
import { HttpError, HttpStatusCode } from '@dunx/http';
import {
  SUPPORTER_PLANS,
  isSupporterProduct,
  type SupporterPlan,
  type SupporterStatus,
  type VerifySupporter,
} from '@gravoth/contracts';
import { eq } from 'drizzle-orm';
import { Db } from '../database/db.js';
import { isUniqueViolation } from '../database/errors.js';
import {
  supporterEntitlement,
  type SupporterEntitlement,
} from '../database/schema.js';
import {
  PlayDeveloperApi,
  PlayUnavailable,
  type SubscriptionPurchaseV2,
} from './play-developer-api.js';
import { isActiveAt } from './supporter-sql.js';

export type { SupporterStatus };

/** SHA-256 of a purchase token, hex: what is stored and logged (its first 12 characters), never the token. */
export const tokenHash = (token: string): string =>
  new Bun.CryptoHasher('sha256').update(token).digest('hex');

const STATE_PREFIX = 'SUBSCRIPTION_STATE_';
const INACTIVE: SupporterStatus = {
  active: false,
  expiresAt: null,
  plan: null,
};

const planOf = (basePlanId: string | undefined): SupporterPlan | null =>
  (SUPPORTER_PLANS as readonly string[]).includes(basePlanId ?? '')
    ? (basePlanId as SupporterPlan)
    : null;

/** A purchase as the account's entitlement would keep it, or null when it is not a purchase of `productId`. */
const entitlementOf = (
  purchase: SubscriptionPurchaseV2,
  productId: string,
): Pick<
  SupporterEntitlement,
  'productId' | 'plan' | 'state' | 'expiresAt' | 'testPurchase'
> | null => {
  const item = purchase.lineItems?.find((line) => line.productId === productId);
  if (item === undefined) return null;
  const rawState = purchase.subscriptionState ?? 'UNSPECIFIED';
  const state = (
    rawState.startsWith(STATE_PREFIX)
      ? rawState.slice(STATE_PREFIX.length)
      : rawState
  )
    .toUpperCase()
    .replace(/[^A-Z_]/g, '_')
    .slice(0, 40);
  const expiry =
    item.expiryTime === undefined ? null : new Date(item.expiryTime);
  return {
    productId,
    plan: planOf(item.offerDetails?.basePlanId),
    state: state === '' ? 'UNSPECIFIED' : state,
    expiresAt:
      expiry === null || Number.isNaN(expiry.getTime()) ? null : expiry,
    testPurchase: purchase.testPurchase !== undefined,
  };
};

const statusOf = (
  entitlement: Pick<SupporterEntitlement, 'state' | 'expiresAt' | 'plan'>,
  now: Date,
): SupporterStatus => ({
  active: isActiveAt(entitlement, now),
  expiresAt: entitlement.expiresAt?.toISOString() ?? null,
  plan: planOf(entitlement.plan ?? undefined),
});

/**
 * The supporter subscription's entitlements (game 0.15.5): the game sends a purchase token, Google Play says what it
 * is, and the account keeps it. One entitlement per account, one account per token: a token another account holds is
 * 409 `PURCHASE_CLAIMED` (checked here, and by the unique index when two accounts race). The account's entitlement is
 * replaced by the purchase just checked, unless it is active and the new one is not (an old purchase sent from another
 * phone never takes a paid-up badge away).
 */
export class Supporters {
  constructor(
    private readonly db: Db,
    private readonly play: PlayDeveloperApi,
    private readonly logger: Logger,
  ) {}

  async verify(
    userId: string,
    body: VerifySupporter,
  ): Promise<SupporterStatus> {
    if (!isSupporterProduct(body.productId))
      throw new HttpError(HttpStatusCode.BAD_REQUEST, 'UNKNOWN_PRODUCT');
    if (!this.play.configured)
      throw new HttpError(HttpStatusCode.SERVICE_UNAVAILABLE, 'NOT_CONFIGURED');
    const hash = tokenHash(body.purchaseToken);
    const ref = hash.slice(0, 12);

    // Before Google is asked: a token another account holds is refused without spending a call on it.
    const [holder] = await this.db
      .select({ userId: supporterEntitlement.userId })
      .from(supporterEntitlement)
      .where(eq(supporterEntitlement.tokenSha256, hash))
      .limit(1);
    if (holder !== undefined && holder.userId !== userId)
      return this.claimed(userId, ref);

    let purchase: SubscriptionPurchaseV2 | null;
    try {
      purchase = await this.play.subscription(body.purchaseToken);
    } catch (error) {
      this.logger.error('supporter check failed', {
        userId,
        ref,
        reason:
          error instanceof PlayUnavailable ? error.message : 'unexpected error',
      });
      throw new HttpError(
        HttpStatusCode.SERVICE_UNAVAILABLE,
        'PLAY_UNAVAILABLE',
      );
    }
    const found =
      purchase === null ? null : entitlementOf(purchase, body.productId);
    if (purchase === null || found === null) {
      this.logger.warn('supporter token not a purchase of the product', {
        userId,
        ref,
        productId: body.productId,
        known: purchase !== null,
      });
      return INACTIVE;
    }

    const now = new Date();
    const linked =
      purchase.linkedPurchaseToken === undefined ||
      purchase.linkedPurchaseToken === ''
        ? null
        : tokenHash(purchase.linkedPurchaseToken);
    const row = {
      userId,
      ...found,
      tokenSha256: hash,
      linkedTokenSha256: linked,
      verifiedAt: now,
      updatedAt: now,
    };
    let kept: 'stored' | 'kept';
    try {
      kept = await this.db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(supporterEntitlement)
          .where(eq(supporterEntitlement.userId, userId))
          .for('update')
          .limit(1);
        if (
          current !== undefined &&
          current.tokenSha256 !== hash &&
          isActiveAt(current, now) &&
          !isActiveAt(found, now)
        )
          return 'kept';
        await tx
          .insert(supporterEntitlement)
          .values(row)
          .onConflictDoUpdate({
            target: supporterEntitlement.userId,
            set: {
              productId: row.productId,
              plan: row.plan,
              state: row.state,
              expiresAt: row.expiresAt,
              tokenSha256: row.tokenSha256,
              linkedTokenSha256: row.linkedTokenSha256,
              testPurchase: row.testPurchase,
              verifiedAt: now,
              updatedAt: now,
            },
          });
        return 'stored';
      });
    } catch (error) {
      if (
        isUniqueViolation(error, 'supporter_entitlements_token_sha256_unique')
      )
        return this.claimed(userId, ref);
      throw error;
    }
    const status = statusOf(found, now);
    this.logger.info('supporter verified', {
      userId,
      ref,
      state: found.state,
      plan: found.plan,
      expiresAt: status.expiresAt,
      active: status.active,
      test: found.testPurchase,
      entitlement: kept,
    });
    return status;
  }

  private claimed(userId: string, ref: string): never {
    this.logger.warn('supporter token held by another account', {
      userId,
      ref,
    });
    throw new HttpError(HttpStatusCode.CONFLICT, 'PURCHASE_CLAIMED');
  }
}
