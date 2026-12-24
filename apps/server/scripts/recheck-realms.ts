/**
 * `bun run realms:recheck` (in the image: `docker exec gravoth-api bun scripts/recheck-realms.ts`): the rules checker
 * reads every stored realm once more, so the heroes' builds carry the numbers of the checker that runs now. For after a
 * deploy whose checker works them out differently (game v0.15.7: one damage per second everywhere); take a backup first
 * (`scripts/backup-now.ts`). Boots the app without serving it, prints two counts (never a player's name or id), and exits
 * non-zero when a realm was left unchecked: those follow at their next upload, or run it again.
 */
import { createApp } from '../src/main.js';
import { RealmSync } from '../src/realm/realm-sync.js';

const app = await createApp();
let ok = false;
try {
  const result = await app.get(RealmSync).recheckAll();
  console.log(JSON.stringify(result));
  ok = result.left === 0;
} finally {
  await app.shutdown();
}
process.exit(ok ? 0 : 1);
