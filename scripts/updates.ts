/**
 * The website's release notes (`/updates`, and the home page's newest one) from the game's own: every "What's new"
 * block of the store listing, with the day its version was tagged. The listing is what players read on Google Play, so
 * nothing is written twice.
 *
 *   bun scripts/updates.ts ~/repos/bloodline
 *
 * Re-run it after a release, and give the newest version its points on the home page (`NEWEST` in
 * `apps/web/src/content/updates.ts`).
 */
import { $ } from 'bun';
import { resolve } from 'node:path';

const game = process.argv[2];
if (game === undefined) {
  console.error("usage: bun scripts/updates.ts <the game's checkout>");
  process.exit(1);
}
const listing = await Bun.file(resolve(game, 'store/listing.md')).text();

/** A note that opens with a short name of its own ("Three Lamps. Light Lanternhold's ..."): the name, and the rest. */
const named = (text: string): { name?: string; text: string } => {
  const match = /^([A-Z][A-Za-z']*(?: [A-Za-z']+){0,3})\. (?=[A-Z])/.exec(text);
  return match === null
    ? { text }
    : { name: match[1] ?? '', text: text.slice(match[0].length) };
};

const updates = [];
for (const match of listing.matchAll(
  /^## What's new \(v([0-9.]+)\)\s+```\n([\s\S]*?)\n```/gm,
)) {
  const version = match[1] ?? '';
  const date = (
    await $`git -C ${game} log -1 --format=%as ${`v${version}`}`.quiet().text()
  ).trim();
  updates.push({
    version,
    date,
    ...named((match[2] ?? '').replace(/\s+/g, ' ').trim()),
  });
}
const out = resolve(import.meta.dir, '../apps/web/src/content/updates.json');
await Bun.write(out, `${JSON.stringify(updates, null, 2)}\n`);
console.log(`${updates.length} updates, newest ${updates[0]?.version}: ${out}`);
