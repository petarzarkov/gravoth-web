import { Logger } from '@dunx/core';
import { eq } from 'drizzle-orm';
import { Db } from '../database/db.js';
import { hero, profile, supporterEntitlement } from '../database/schema.js';
import { isActiveAt } from '../supporter/supporter-sql.js';

/**
 * A guest who signs up or signs in (email, Google, Discord) becomes that account, and better-auth then deletes the
 * guest. Before it does, this moves what the guest made: its heroes, with their builds and board entries (the entries
 * follow their hero through `ON UPDATE CASCADE` on `(hero_id, user_id)`), renaming a hero whose name the account
 * already uses; its chosen display name, when the account's own is still the one made at sign-up; and its chosen
 * picture (a portrait: a guest has no photo), when the account's is still the one made at sign-up. Guests have no
 * friends (friends need an account), so there is nothing else to move. Step 3 moves the cloud saves here too. The
 * supporter subscription's entitlement (game 0.15.5) moves too, unless the account holds an active one of its own.
 */
export class GuestUpgrade {
  constructor(
    private readonly db: Db,
    private readonly logger: Logger,
  ) {}

  async move(guestId: string, userId: string): Promise<void> {
    if (guestId === userId) return;
    const moved = await this.db.transaction(async (tx) => {
      const taken = new Set(
        (
          await tx
            .select({ name: hero.name })
            .from(hero)
            .where(eq(hero.userId, userId))
        ).map((row) => row.name.toLowerCase()),
      );
      const heroes = await tx
        .select({ id: hero.id, name: hero.name })
        .from(hero)
        .where(eq(hero.userId, guestId));
      for (const { id, name } of heroes) {
        let free = name;
        for (let n = 2; taken.has(free.toLowerCase()); n++)
          free = `${name.slice(0, 20).trimEnd()} ${n}`;
        taken.add(free.toLowerCase());
        await tx
          .update(hero)
          .set({ userId, name: free, updatedAt: new Date() })
          .where(eq(hero.id, id));
      }

      const [guestProfile] = await tx
        .select()
        .from(profile)
        .where(eq(profile.userId, guestId))
        .limit(1);
      const [ownProfile] = await tx
        .select()
        .from(profile)
        .where(eq(profile.userId, userId))
        .limit(1);
      const name =
        guestProfile?.nameChosen === true &&
        ownProfile !== undefined &&
        !ownProfile.nameChosen;
      const picture =
        guestProfile?.avatarChosen === true &&
        ownProfile !== undefined &&
        !ownProfile.avatarChosen;
      if (guestProfile !== undefined && (name || picture)) {
        // The guest's row goes first, so the name is free for the unique index.
        await tx.delete(profile).where(eq(profile.userId, guestId));
        await tx
          .update(profile)
          .set({
            ...(name
              ? { displayName: guestProfile.displayName, nameChosen: true }
              : {}),
            ...(picture
              ? {
                  avatarKind: guestProfile.avatarKind,
                  avatarPortrait: guestProfile.avatarPortrait,
                  avatarChosen: true,
                }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(profile.userId, userId));
      }

      // The supporter subscription's entitlement goes with the guest, unless the account's own is active.
      const [guestEntitlement] = await tx
        .select()
        .from(supporterEntitlement)
        .where(eq(supporterEntitlement.userId, guestId))
        .limit(1);
      if (guestEntitlement !== undefined) {
        const [own] = await tx
          .select()
          .from(supporterEntitlement)
          .where(eq(supporterEntitlement.userId, userId))
          .limit(1);
        if (own === undefined || !isActiveAt(own, new Date())) {
          await tx
            .delete(supporterEntitlement)
            .where(eq(supporterEntitlement.userId, userId));
          await tx
            .update(supporterEntitlement)
            .set({ userId, updatedAt: new Date() })
            .where(eq(supporterEntitlement.userId, guestId));
        }
      }
      return heroes.length;
    });
    this.logger.info('guest account upgraded', {
      guestId,
      userId,
      heroes: moved,
    });
  }
}
