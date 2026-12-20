import { z } from 'zod';
import {
  SUPPORTER_PRODUCTS,
  type SupporterPlan,
  type SupporterProduct,
} from './constants.js';

/**
 * The supporter subscription online (game 0.15.5): the game sends the Play purchase token of the Lantern-bearer
 * subscription, and the server asks Google Play (`purchases.subscriptionsv2.get`) what it is. The account's
 * entitlement is kept (its state, expiry and plan, and the token's SHA-256, never the token), and while it is active
 * the account's board rows, player page and build pages carry `supporter: true`.
 *
 * The game sends it right after a purchase is acknowledged, and at launch while the subscription is active and the
 * player is signed in, at most once a day; any failure is silent and retried at the next launch.
 */

/**
 * `POST /api/supporter/verify`. `productId` is checked against `SUPPORTER_PRODUCTS` by the route (400
 * `UNKNOWN_PRODUCT`), not here, so an unknown product has its own code. The server holds the package name.
 */
export const VerifySupporter = z
  .object({
    productId: z.string().trim().min(1).max(100),
    /** Play's purchase token, as `Purchase.getPurchaseToken()` gives it. */
    purchaseToken: z.string().trim().min(1).max(4096),
  })
  .meta({
    id: 'VerifySupporter',
    description:
      "A Play purchase token of the supporter subscription, checked with Google Play and kept as the account's entitlement",
  });

export type VerifySupporter = z.infer<typeof VerifySupporter>;

export const isSupporterProduct = (value: unknown): value is SupporterProduct =>
  typeof value === 'string' &&
  (SUPPORTER_PRODUCTS as readonly string[]).includes(value);

/**
 * `POST /api/supporter/verify`: the purchase as Google Play tells it now. `active` while it is paid up (Play says
 * ACTIVE, IN_GRACE_PERIOD, or CANCELED with time left) and its expiry is ahead; `plan` is the base plan (`monthly`,
 * `yearly`), null for one Gravoth does not know. The account keeps one entitlement: this purchase replaces the one it
 * had, unless that one is active and this one is not.
 *
 * Other answers: 400 `UNKNOWN_PRODUCT`; 409 `PURCHASE_CLAIMED` (another account holds the token); 503 `NOT_CONFIGURED`
 * (the server has no Google credentials yet: the game just shows no online badge); 503 `PLAY_UNAVAILABLE` (Google
 * Play did not answer). A token Google Play does not know, or one of another product, answers `active: false` and
 * changes nothing.
 */
export interface SupporterStatus {
  readonly active: boolean;
  readonly expiresAt: string | null;
  readonly plan: SupporterPlan | null;
}
