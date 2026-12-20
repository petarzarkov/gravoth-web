import { sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { supporterEntitlement } from '../database/schema.js';

/**
 * Play's subscription states that are paid up: active, in its grace period (a renewal payment is being retried, and
 * Play keeps the benefits), and cancelled with time left (it ends at its expiry). On hold, paused, expired and pending
 * are not.
 */
export const PAID_UP_STATES = [
  'ACTIVE',
  'IN_GRACE_PERIOD',
  'CANCELED',
] as const;

/** Whether an entitlement is active at `now`: a paid-up state, and its expiry ahead. */
export const isActiveAt = (
  entitlement: { readonly state: string; readonly expiresAt: Date | null },
  now: Date,
): boolean =>
  (PAID_UP_STATES as readonly string[]).includes(entitlement.state) &&
  entitlement.expiresAt !== null &&
  entitlement.expiresAt.getTime() > now.getTime();

const s = supporterEntitlement;

/**
 * Whether the account in `userId` (a column of the outer query) holds an active entitlement **now**, the badge's
 * rule, as a boolean in a select. The expiry is compared in the read itself, so a row nobody re-checked still stops
 * counting the moment it runs out.
 */
export const supporterNow = (userId: AnyColumn | SQL): SQL<boolean> =>
  sql<boolean>`EXISTS (SELECT 1 FROM ${s} WHERE ${s.userId} = ${userId} AND ${s.expiresAt} > now() AND ${s.state} IN (${sql.join(
    PAID_UP_STATES.map((state) => sql`${state}`),
    sql`, `,
  )}))`;

/** `{ supporter: true }` to spread into a view, or nothing: the field is absent unless it is true. */
export const supporterField = (
  supporter: boolean | null | undefined,
): { supporter?: true } => (supporter === true ? { supporter: true } : {});
