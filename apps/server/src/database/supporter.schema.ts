import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.schema.js';

/**
 * The supporter subscription (game 0.15.5): an account's entitlement, as Google Play last told it for the purchase
 * token the game sent (`POST /api/supporter/verify`). One row per account, gone with its user; one account per
 * token (`token_sha256` is unique, so a second account claiming it gets 409 `PURCHASE_CLAIMED`). The token itself is
 * never kept, only its SHA-256: a later check comes from the game sending the token again (or, later, Play's real-time
 * notifications, which carry it).
 *
 * Active, for the badge, while `expires_at` is ahead **at read time** and `state` is ACTIVE, IN_GRACE_PERIOD or
 * CANCELED (cancelled but paid up): `supporter/supporter-sql.ts` compares it in every read, so nothing goes stale.
 */
export const supporterEntitlement = pgTable(
  'supporter_entitlements',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The Play product (`monthly_sub`, the Lantern-bearer subscription). */
    productId: text('product_id').notNull(),
    /** The base plan, `monthly` or `yearly`; null for one Gravoth does not know. */
    plan: text('plan'),
    /** Play's `subscriptionState` without its `SUBSCRIPTION_STATE_` prefix: ACTIVE, IN_GRACE_PERIOD, CANCELED, ON_HOLD, PAUSED, EXPIRED, ... */
    state: text('state').notNull(),
    /** The line item's `expiryTime`; null when Play gave none (a pending purchase). */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    /** SHA-256 of the purchase token, hex. */
    tokenSha256: text('token_sha256').notNull().unique(),
    /** SHA-256 of Play's `linkedPurchaseToken` (the purchase this one replaced: an upgrade, a re-subscription), hex. */
    linkedTokenSha256: text('linked_token_sha256'),
    /** Play's `testPurchase` was set: a license tester's purchase. */
    testPurchase: boolean('test_purchase').notNull().default(false),
    /** When Google Play last answered for this token. */
    verifiedAt: timestamp('verified_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'supporter_entitlements_token_sha256',
      sql`${t.tokenSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      'supporter_entitlements_linked_sha256',
      sql`${t.linkedTokenSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    check(
      'supporter_entitlements_plan',
      sql`${t.plan} IN ('monthly', 'yearly')`,
    ),
    check('supporter_entitlements_state', sql`${t.state} ~ '^[A-Z_]{1,40}$'`),
  ],
);

export type SupporterEntitlement = typeof supporterEntitlement.$inferSelect;
