# How Gravoth Online fits together

The product plan (what each step gives players, the decisions behind it) is in
the game's repository: `docs/online-plan.md` and `docs/poc-decisions.md`
(decisions 171, 216, 218, 219, 225, 226, 227, 228 and 229). This page is the code's side.

```
 the game (Unity, Android)          the website (apps/web, Cloudflare Pages)
        │  bearer token                   │  session cookie, credentialed CORS
        └──────────────┬──────────────────┘
                       ▼
              apps/server (dunx on Bun)  ──►  validator (the game's Core, .NET)
               │        │        │
            Postgres   Redis   Resend, R2
```

## The three packages

- **`packages/contracts`** is every shape the API and a client agree on: the
  request schemas (zod, which the server's routes validate with and the OpenAPI
  document is built from), the response shapes (TypeScript), and the plain
  facts (the boards, classes, item slots, error codes, page limits) in
  `constants.ts`, which imports nothing so a browser bundle stays small. The
  game's C# client mirrors the same shapes by hand; the OpenAPI document at
  `/api/openapi.json` is the reference for it.
- **`apps/server`** is the API. Each feature is a dunx module (`auth`,
  `players`, `social`, `presence`, `heroes`, `boards`, `saves`, `realm`, `chat`, `supporter`, `mail`, `backup`) over one Postgres
  pool (drizzle over `Bun.SQL`). better-auth serves sign-in under `/api/auth`:
  the game sends `Authorization: Bearer`, the website a first-party cookie.
  `web/` serves the website's build.
- **`apps/web`** is the website: React 19 with Mantine 9 (`theme.ts`, the
  game's palette, always dark) on Bun's bundler, and a small history router
  (`router.tsx`). Pages: the boards
  (`/`, `/boards/:key`), a build card (`/builds/:id`), a player page
  (`/players/:userId`), sign-in, the account (with the cloud save and the "Show when online" switch), friends (a green
  dot on an online friend), and chat moderation
  for the `admin` role (`/admin/chat`). Every request goes through `api.ts`, typed by the contracts.

## The database

Everything a player has hangs off their user row, so deleting the user deletes
it all in one statement, and the database refuses data that does not fit
together. The tables (`apps/server/src/database/`):

| Table                       | What it holds                                                                                                                                                    |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`, `accounts`         | better-auth's user, and one row per linked sign-in (`credential`, `google`, `discord`)                                                                           |
| `sessions`, `verifications` | sessions (the bearer token) and mail-link codes                                                                                                                  |
| `profiles`                  | the display name (unique in any case, format-checked, word-filtered), the picture (a portrait or the sign-in's photo), the flags                                 |
| `friendships`, `blocks`     | one row per pair whichever asked (`pending` or `accepted`), never oneself; blocks one way                                                                        |
| `suggestion_dismissals`     | a player the caller hid from their friend suggestions, and when (30 days, again starts them over), never oneself, gone with either player                        |
| `heroes`                    | a hero the server knows: name (once per player among the offline ones), class, hardcore, `retired_at`; an online one's realm id, level and `flagged`; `unranked` |
| `hero_builds`               | an immutable snapshot of a hero's whole build at a revision (a trigger refuses any update); the sorted numbers lifted to columns                                 |
| `leaderboards`              | a board: the game's key, title, order, format, score range, hardcore, season; written from code at boot                                                          |
| `leaderboard_entries`       | a hero's best on a board with the build that set it; the database checks that build is the hero's and the hero the player's                                      |
| `cloud_saves`               | the game's cloud save, one per account (never a guest's): the decoded bytes (`bytea`), their size and SHA-256, the description, play time and game version       |
| `realms`                    | the online realm, one per account (never a guest's): the save's bytes, revision, size, SHA-256, the checked revision, the game version, the lease                |
| `realm_transfers`           | each offline hero moved online, by the rules checker's fingerprint (unique across accounts), with its realm id                                                   |
| `chat_messages`             | both channels in one table (one id orders them): `global` with no recipient, `direct` to one player; the filtered body; `hidden_at`/`hidden_by`                  |
| `chat_reads`                | how far a player has read each conversation (`last_read_id`, never past its newest message)                                                                      |
| `chat_reports`              | one per message and reporter: the reason, the note, a copy of the message (channel, sender, recipient, body, time), the outcome and who closed it                |
| `chat_mutes`                | one per player: until when, why, and the moderator; `profiles.chat_rules_at` is when the player accepted the chat rules                                          |
| `supporter_entitlements`    | the supporter subscription, one per account: Play's state, the expiry and plan, the purchase token's SHA-256 (unique: one account per token), never the token    |

Boards have seasons (decision 313 in the game's `docs/poc-decisions.md`). Season 0
holds the permanent boards (Marks, the First Voice) and the pre-revamp season's
frozen ones (`pit_floor`, `chart_tier`, `map_s16`: `frozen` in `BOARDS`). They
still show, but a realm's records no longer land on them. The Ruin's boards
(`ruin`, Highest Ruin; `ruin25`, Fastest Ruin 25 clear) are in `RUIN_SEASON`.
Their game key carries the season (`ruin_s1`, `hc_ruin25_s1`):
`boardOfGameKey` and `gameBoardKey` convert between the two forms, the routes
take either one, and the website links a season's board by its game key. The
catalogue (`GET /api/leaderboards`) gives a game client (`x-gravoth-client:
game/...`) every board under its game key, since the game knows a board by `key`
and `hardcore` alone (v0.15.3 read the Ruin's boards as not open, 2026-12-19);
the website gets `key` and `season` apart. A new season means bumping `RUIN_SEASON` here and `RuinRules.Season` in the game, in
the same release.

A player's picture is one of the game's 42 portraits (`AVATAR_PORTRAITS`, a
random one at sign-up) or their Google or Discord photo. The photo is linked,
never copied: `users.image` holds the provider's own address, which every
sign-in with that provider brings up to date (`auth/provider-photos.ts`, on the
providers' user-info step, so the redirect and Android's ID token both do it),
and the site's image policy allows those hosts (`AVATAR_IMAGE_SOURCES`). Only
an address on those hosts is ever shown (`players/avatars.ts`); a `provider`
picture whose photo is gone shows its portrait. On a board row and a build
card the picture wears the hero's avatar border, which the build carries
(`extras.border`, one of `AVATAR_BORDERS`; the game's frames are in
`apps/web/public/img/borders`).

A Google or Discord sign-in's access and refresh tokens are stored encrypted
with `AUTH_SECRET`, and its ID token not at all (`auth/oauth-tokens.ts`); the
server never calls a provider with them. Guests with no heroes and no use in
30 days are deleted every day at 04:15 (`players/guest-cleanup.ts`), and the
request logs never hold a sign-in's one-time `code` or `state`
(`http/log-redaction.ts`).

## The cloud save

The game keeps its heroes on the phone; since Google Play's cloud saves went
(decision 215), its cloud-save seam (`CloudSync.IProvider`, decision 87's rule:
compare fingerprints, upload at most once a minute and on pause, ask the player
when the two differ) has this server as its provider (decision 225).
`/api/saves/me` holds one copy per account: `GET` (with `?data=false` the
website reads everything but the bytes), `PUT` replacing it whole (base64 that
must encode back to itself, at most 3 MB decoded, 413 `SAVE_TOO_LARGE` over it,
240 writes an hour per caller) and `DELETE`. A guest gets 403 `GUEST_ACCOUNT`:
it has no way back in to read a copy, so its save stays on the phone, and a
guest that signs up has nothing to move. The bytes are stored decoded, as
`bytea` (`database/columns.ts`: `Bun.SQL` sends a `Uint8Array` as binary and
reads a `Buffer` back, so the column passes the value through), and a check
holds `size` to `octet_length(data)`. The copy goes with its user, and the
nightly dump carries it like every table.

## Players' heroes (decision 226)

The game sends every hero's build when it changes (`POST /api/heroes/:id/builds`,
the builds service the score route uses: one immutable row a revision, `created`
false when it is the hero's latest already; the rules checker's card from the save
sent or the account's cloud save), and the offline heroes still on the phone
(`POST /api/heroes/active`: the others get `retired_at`, their builds and records
kept). Decision 229: a hero belongs to the phone that last registered it, listed it
or posted its build (`heroes.device_id`, migration `0010_hero_device`: the game's
install id, the realm lease's `DeviceId`, sent as the optional `deviceId` of `POST
/api/heroes`, `POST /api/heroes/active` and `POST /api/heroes/:id/builds`), and a
phone's `active` retires only its own heroes and the ones no phone has claimed, so
two phones with different saves no longer retire each other's; a call without
`deviceId` (an older game) retires only the unclaimed ones, which are all an older
game's heroes, and never a newer phone's. `GET /api/players/:userId` is a player page: every hero not retired, each with
its newest build (a board row's `BuildView`) and its shown records ranked as their
boards rank them (`heroes/player-pages.service.ts`, a window over `boards/shown.ts`'s
rule), the newest build's level first. Anyone may read one, a guest's too; a hidden
profile's page is 404 `PLAYER_NOT_FOUND` to anyone but a friend and the player.

Decision 230: a hero's `class` is the game's old id (every hero since the game's
classless change is a barbarian), so a hero also carries its talent `title` (what
the game shows: Warrior, Skirmisher, an ascendancy's name) and its main `path`
(`HERO_PATHS`: might, cunning, sorcery, void, minion; none for a Wanderer), from the
rules checker's read of a realm or an offline hero's latest build. Board rows,
player pages and the website show the title; the boards filter by `?path=`
(`?class=` stays for older clients).

## Build pages

**True levels.** Until v0.15.5 the game kept the contract's old caps: skill,
support and aura levels at most 40, item levels at most 100, with the true
number of anything past them in `extras.uncapped` (`skills` by the skill's id,
which covers an aura on the bar too, and `gear` by the item's slot; the game's
`BuildSnapshotJson.cs`). v0.15.5 sends levels to 70 and 130 itself and keeps
only what is past those there. Stored builds are immutable and stay as the game
sent them; the website shows the higher of the two numbers
(`apps/web/src/levels.ts`), so an old build of a level-70 hero reads 70, not 40.
Board rows and player pages show only the hero's level, which was never capped
below 100.

**The hero as they are now (2026-12-20).** The developer: "we keep snapshots of
builds in leaderboards instead of showing the current values of the player
heros build". Taken as recommended:

- A board row keeps its **record**: rank, score, time and verdict, and `build`,
  the build that set it, a snapshot that never changes (the game's BOARDS opens
  it).
- Beside it the row carries `current` (`CurrentBuild`): the hero's newest build
  (the highest revision, `Builds.newestId`, a subquery joined with every read
  and never stored or cached), with its id, level, DPS, EHP, border and check.
  The check is the record's while that build is the record's; a later build is
  `verified` when the rules checker made it (an online hero's builds are its
  reads of the realm) or read its save, else `pending`
  (`boards/current-build.ts`).
- The website's hero columns (level, DPS, EHP, the border, the check) are
  `current`'s, the supporter badge and the class were the hero's already, and
  a row's score says "set at Lv 60" when the hero has levelled since. A row, a
  player page's hero and the boards' top three open the current build, naming
  the record's: `/builds/<current>?record=<record>`. That page switches between
  "Now" and "As it was for this record" (`?as=record`), each with its level and
  date (`apps/web/src/current.ts`); a `record` of another hero is ignored.
- A build card (`GET /api/builds/:id`) names the hero's newest build as
  `current` when it is not that one, so an older build opened by itself (an old
  link, the game) offers the way to the hero now. A player page's records name
  their `buildId`, and a record's score there opens its build the same way.
- All additive: a client that does not know `current` or `buildId` reads what it
  always did, and the website reads a server without them as before. A hidden
  player stays hidden in every one of these. A retired hero's row stays with
  their last build; a deleted account takes its rows, heroes and builds with it.

**The gear as the game's inventory.** The build page draws the gear as the
game's equipment panel (`InventoryPanel`, `apps/web/src/components/inventory.tsx`):
Helm, Chest, Gloves, Belt and Main Hand down the left, Amulet, the two Rings,
Boots and Off Hand down the right, the hero in the middle (their picture in
their border, name, level and title) and DPS and EHP under it. Each tile is the
game's rarity tile (`Glass.Rarity`) with the item's icon, a "2H" mark on a
two-hander and a pip a socket; an empty slot shows its name dimmed, and an
empty off hand beside a two-hander the greyed "Two-Handed". A tile opens d2b's
item card in the game's look (`ItemCard` with a head: the tile, the name, the
kind line "Rare Two-Handed Weapon", a corruption) on hover, on a tap (a tap
outside closes it) and on Enter (Esc closes it). Every item's full card is also
on the page under "Every item's lines", for search and screen readers. A phone
keeps the layout, the tiles scaled to the width.

The icons are the game's own: it bakes one 256 px icon per item look from each
base's model into `game/Assets/Gravoth/Game/Resources/Gravoth/ItemIcons.png`
(the cells in `ItemIcons.asset`). `scripts/item-icons.py` cuts every gear cell
into `apps/web/public/img/items/<part>-<id>.webp` (128 px, and `@2x` at 256 px)
and writes `apps/web/src/item-icons.json`: a base's name (what a snapshot's
`GearItem.base` says) to its icon, its kind line and whether it is two-handed,
and a unique's name to its own icon (a unique without one wears its base's).
The names come from the game's Core itself, through a small program
(`scripts/item-icons/`) built against `Gravoth.Core` in the .NET SDK image, as
`e2e/savegen` is. A base the manifest does not know draws its slot's glyph,
never a broken image. Re-run it when a game release adds bases, uniques or
icons, and commit what it writes (the icons are renders, like screenshots):

```sh
python3 -I scripts/item-icons.py --game ~/repos/bloodline
```

## The online realm (decision 227)

Each account (not a guest) has at most one realm: the game's own save holding all its
online heroes, kept by the server (`realms`, bytes as `bytea`), played by one device
at a time (`realm/realms.service.ts`):

- `POST /api/realm/lease` takes or renews the lease (five minutes,
  `REALM_LEASE_SECONDS`); another device's live lease is 409 `REALM_LEASED`
  `{ leaseUntil }` unless `force`. A device keeps its lease past its end until another
  takes it, so a long connection drop loses nothing.
- `PUT /api/realm` replaces the realm whole at `baseRevision + 1` and renews the lease:
  409 `LEASE_LOST` from any device but the holder, 409 `REVISION_MISMATCH`
  `{ revision }` from an old revision, 413 `SAVE_TOO_LARGE` over 3 MB. A transfer
  (`transferred`: the realm ids of offline heroes moved online) is read by the checker
  in the request, and each hero's fingerprint goes into `realm_transfers` in the same
  transaction: one seen before, on any account, is 409 `ALREADY_TRANSFERRED`
  `{ characterIds, sameAccount }`, and a checker that cannot read it 503
  `CHECKER_UNAVAILABLE`. `sameAccount` is true when every one of them moved into the
  caller's own account: a MOVE ONLINE whose 200 was lost and is sent again, so the
  game knows the move landed and deletes the phone's copy (false: another account's,
  a restored copy). The transfers are checked after the lease and before the
  revision, since that retry still names the revision before the move; an upload
  without transfers at an old revision is still `REVISION_MISMATCH`.
  The game's version comes from its `x-gravoth-client` header. The conflicts' extra
  fields ride on `http/detailed-error.ts`'s `DetailedHttpError`.
- `GET /api/realm` answers the save, its revision, the revision the checker last read
  (`checkedRevision`) and the heroes as it read them; `POST /api/realm/release` ends
  the lease at quit.

After each accepted upload, not blocking the reply, `realm/realm-sync.ts` has the
checker read the realm (`/saves/heroes`, one account at a time, a superseded upload
skipped): each hero's `heroes` row by its realm id (online, name, class, hardcore,
level, `flagged` with the checker's reasons), a new build when its snapshot changed
(`/saves/snapshot`, Core's BuildSnapshotJson, with the checker's numbers and card), and
its board records (the save's witnessed bests: ranked, plausible, a witness the checker
does not refuse) as verified entries when they beat the hero's. Online heroes no longer
in the realm are retired; a realm that does not read flags them all; a checker down
leaves the realm unchecked until the next upload.

The fingerprint is the checker's (`SaveHeroes.Fingerprint` in the game's repository):
SHA-256 of the hero's class, body and hair (fixed at creation) and the first five
entries of its level clock (the play seconds at levels 2-6, never rewritten), or its
name while the clock is shorter. A save has no creation time and a moved hero gets a
new id in the realm, so neither can identify it.

## The supporter subscription (game 0.15.5)

The Lantern-bearer subscription is a thank-you with no gameplay advantage; online it
is a lantern badge (`supporter/`, setup and release order in `docs/deploy.md`):

- `POST /api/supporter/verify` (the game's session, 60 an hour) takes
  `{ productId, purchaseToken }`, asks Google Play (`purchases.subscriptionsv2.get`,
  through `PlayDeveloperApi`, which a suite stands in) and answers
  `{ active, expiresAt, plan }` for that purchase. The account keeps one entitlement,
  replaced by the purchase just checked unless the kept one is active and the new
  one is not. 400 `UNKNOWN_PRODUCT`, 409 `PURCHASE_CLAIMED` (another account holds
  the token), 503 `NOT_CONFIGURED` (no service account) or `PLAY_UNAVAILABLE`.
- Board rows, build cards and player pages carry `supporter: true` while the
  account's entitlement is paid up now (ACTIVE, IN_GRACE_PERIOD or CANCELED, its
  expiry ahead), an `EXISTS` in the read itself (`supporter-sql.ts`), so nothing
  goes stale. A hidden player's row and card never carry it.
- The token is kept and logged only as its SHA-256 (a 12-character `ref` in the
  log); the logger masks the request body's `purchaseToken`.

## Chat (decision 228)

One global channel every account reads and writes, and direct messages between
friends, read by polling (the game asks for what is new while CHAT is open; no
socket). Everything is under `/api/chat` (`chat/`), and every route needs an
account that can sign in again (a guest gets 403 `GUEST_ACCOUNT`):

- `GET /api/chat/global` and `GET /api/chat/direct/:userId` answer a `ChatPage`:
  messages oldest first; `after` (the poll: the ones newer than that id, and
  `gap: true` with the newest `take` when more are newer), `before` (scrolling
  back) or neither (the newest); `removed`, the ids moderation hid in that
  channel in the last day; the caller's `muted` and `rulesAccepted`. A
  conversation stays readable to both players once they are no longer friends.
- `GET /api/chat/direct` lists the conversations newest first, each with its last
  shown line and unread count; `GET /api/chat/unread` is the badge; `POST
/api/chat/direct/:userId/read` moves the read mark (held at the conversation's
  newest message, never back).
- Sending (`POST /api/chat/global`, `POST /api/chat/direct/:userId`,
  `chat/chat-sends.ts`) checks in order: the rules accepted (`POST
/api/chat/rules/accept`, once: 403 `CHAT_RULES`), no mute (403 `CHAT_MUTED`
  with `until` and `reason`), a friend for a direct message (403 `NOT_FRIENDS`),
  the filter (422), then under a Postgres advisory lock on the sender: ten
  messages a minute across both channels, counted from the sender's own rows
  (429 `TOO_MANY_REQUESTS` with `Retry-After`; the per-route `@Throttle` counts an
  address, which a carrier's players share, so it is only a looser outer limit),
  and not the text of the sender's last message in that channel within 30
  seconds (409 `CHAT_REPEAT`).
- The filter (`chat/chat-filter.ts`, decision 229): profane words are masked
  with one `*` per letter by the `bad-words` package's list
  (`players/profanity.ts`, the same list display names and hero names use; `god`,
  `hell` and `damn` excluded as the game's own words), and control and invisible
  characters are dropped first. A word (letters and digits, so the list's `sh1t`
  counts) is masked only when it is one of the list's entries whole, in any case,
  or a run of letters inside it is (`shit2`, the `Fuck` of `Fuck_you`): a word
  that merely holds one passes (the Scunthorpe problem: `Scunthorpe`, `assassin`,
  `classic`, `grape`, `therapist`, `Cockburn`). A word spelled out in single
  letters (one to three of space, `.`, `-`, `_`, `*`, `+`, `~`, `|`, `/`, `\`
  between them: `f u c k`, `f.u.c.k`, `f-u-c-k`) counts as the word when the whole
  run spells it, or four letters or more at the run's start or end with at most
  three letters beside them (`u r a b i t c h`); its letters are masked and its
  separators kept (`*.*.*.*`), and a spelled-out word that only holds one
  (`C L A S S I C`, `S C U N T H O R P E`) passes. Names use the same checks (a
  spelled-out display name like `f_u_c_k` is refused). Links go to
  `CHAT_LINK_HOST` (gravoth.petarzarkov.com) only: a scheme, `www.`, an address
  or a bare domain with a known top-level domain is 422 `LINKS_NOT_ALLOWED`, a
  dodged dot read as a dot (spaces round it or before it: `evil . com`, `evil
.com`, `www . x . net`; in brackets: `evil(.)com`, `evil{.}com`; the word:
  `evil dot com`, `evil [dot] com`; an ideographic full stop); a sentence's dot
  (a space after it only) stays text.
- Hero names (decision 229): `GET /api/heroes/name-check?name=` answers whether a
  name is allowed (no session needed; the game asks when a hero is named), and a
  hero's name is stored with its profane words masked, whether a phone registers
  it or the realm's read brings it.
- A player the caller blocked has their messages hidden from the caller
  everywhere (global, conversations, unread); blocking ends the friendship, so
  direct messages stop both ways.
- `POST /api/chat/messages/:id/report` takes a message the caller can see and did
  not write (404 `MESSAGE_NOT_FOUND`, 400 `CANNOT_REPORT_SELF`), once per
  reporter (again changes nothing), with a copy of the message; three open
  reports of a global message hide it (`hidden_by` `reports`) until the
  moderator looks.

The moderation routes are `/api/admin/chat` for the `admin` role
(`@Roles('admin')`, 403 for anyone else; `bun run admin:grant`,
`docs/deploy.md`): the reports open or closed, their outcome (`dismiss` shows
again a message the reports hid, `hide`, `mute` for `hours`; each closes every
open report of the message), the mutes (set, replaced, removed), any message
hidden or not (the global channel, a player's, a pair's, `around` an id), and
hiding one. `GET /api/account` answers `admin` so the website can link the page.

Retention (`chat/chat-retention.ts`, daily at 04:45 UTC, after the 03:30 backup
and the 04:15 guest clean-up): messages after 30 days unless an open report
holds them, closed reports 180 days after they closed, mutes once they end.
Everything of a player (their messages and the ones to them, read marks,
reports by them or about their messages, a mute) goes with the account through
the foreign keys.

## Friends' online status (v0.14.4)

A friend shows as online (`FriendView.online` in `GET /api/friends` and an accepted
request's answer, `ConversationView.online` in `GET /api/chat/direct`) while they made
a signed-in request in the last `PRESENCE_TTL_SECONDS` (120) and their profile's
`showOnline` is on (the default; the website's account page has the "Show when
online" switch, the game its own). `presence/`:

- **The mark:** `MarkPresence` runs after `SessionGuard` on every guarded controller
  (`@UseGuards(SessionGuard, MarkPresence)`; a public route marks no one) and sets
  the caller's Redis key (`<prefix>:presence:<userId>`, `SET ... EX 120`): the game's
  calls and the website's alike. Each process marks a player at most once per 30
  seconds (an in-memory map of the last mark, pruned past 10,000 players), so a
  player active every few seconds costs one write per half minute, and the key
  outlives the window four times over. The write is never awaited.
- **The read:** one `MGET` for the players asked, then their profiles'
  `show_online`. A conversation's peer shows online only while a friend: a
  conversation with a friend no longer never does.
- **Redis down:** a failed write is lost and a failed read finds no one (a read
  waits 500 ms at most), so everyone reads offline and every request still answers
  (a warning at most once a minute); when Redis is back the app's connection has
  reconnected by itself (below). `PresenceStore` is an abstract class:
  `RedisPresenceStore` in the app, a clocked stand-in in `presence.test.ts`.

## Redis

One connection (`cache/app-redis.ts`, `AppRedis`) serves the cache (friend
suggestions), the rate limit and presence; the WebSocket relay has its own. Redis
is never in a request's way and the app boots without it:

- **Reconnecting:** a command that finds the connection down connects it first;
  after a failed attempt the next waits 250 ms, doubling to 5 s (reset once
  connected), and the commands between fail at once. An attempt takes at most
  500 ms and a command waits at most 500 ms for its answer. Every failure but Redis
  refusing the command is a `RedisError` with `ERR_REDIS_CONNECTION_CLOSED`. Until
  v0.14.4 the connection was dunx's `RedisModule` over a client with no retries
  (`maxRetries: 0`), which never reconnected: a Redis restart left the cache and
  the rate limit's Redis store dead until the app restarted, and the rate limit, which lets
  everything through when its store fails, stopped limiting. Bun's own
  reconnecting is no help either: it gives up once the server's name stops
  resolving (a stopped container on Docker's network).
- **The cache** answers misses and drops writes while Redis is down (dunx's
  `DegradingCacheStore`) and uses it again at the next command that answers.
- **The rate limit** counts in Redis whenever it answers and in the process's
  memory for each count it does not (`throttle/fallback-throttle-store.ts`), so it
  keeps limiting (per process) while Redis is down and counts in Redis again, shared
  by every replica, once it is back. A count is one script (`INCR`, and the
  window's `EXPIRE` on the first), so a connection lost between the two never
  leaves a counter that never expires.
- `e2e/redis.e2e.ts` stops and starts Redis under the running stack and checks
  both.

## Friend suggestions (decision 229)

`GET /api/friends/suggestions` answers up to 20 players an account (never a
guest: 403 `GUEST_ACCOUNT`) may want to add, the best first, each with its
reasons and the one line clients show as it is (`note`: the two strongest
reasons, "2 mutual friends · Near you on Deepest Bone Pit floor", so a new
source needs no client change). `social/suggestions.service.ts` finds them in
one query, from four sources:

- friends of the caller's friends (`mutual`, with how many of them they share);
- on each board the caller has a shown record on (`boards/shown.ts`, so online
  heroes only while `BOARDS_ONLINE_ONLY` is on), the players within five places
  of the caller's best, ranked as the boards rank (`board`, with the board's key
  as `/api/leaderboards/:key` takes it, `hc_` for a hardcore twin, its title and
  both places; the closest board per player);
- the authors of global messages within 30 minutes of one of the caller's own in
  the last 7 days, hidden ones left out (`chat`);
- to fill what the others leave, players whose session was used in the last 7
  days (`active`: the use the guest clean-up reads, which the game marks at
  every launch).

Never the caller, a friend or anyone with a request either way, a block either
way, a hidden profile, a profile closed to requests, a guest, a banned account,
or a player the caller dismissed in the last 30 days. The order is how many of
the first three sources found the player, then mutual friends, the board
distance, the latest shared chat, the latest use, the name. A caller's list is
cached for five minutes in the cache module (`SuggestionCache`): a request, an
answer, a removal or a block drops both players' lists and a dismissal the
caller's, and a cached list is checked against the rules again when read, so a
profile hidden since leaves it at once. 60 reads an hour per address.

`POST /api/friends/suggestions/:userId/dismiss` answers 204 and leaves that
player out for 30 days (`suggestion_dismissals`; again starts the days over; 404
`PLAYER_NOT_FOUND` for no such account, a guest or the caller; 120 an hour).
`social/suggestion-cleanup.ts` deletes the dismissals past 30 days daily at
04:50 UTC, after the chat retention, and either player's account takes its rows
with it. The website's friends page shows the list in its Suggested panel, with
Add (the request by name) and Hide.

## The website, and its copy on the API

The website lives on Cloudflare Pages at gravoth.petarzarkov.com (decision
220; `docs/deploy.md`, "The website on Pages") and calls the API at
gravoth-api.petarzarkov.com. The two are one site, so the API's session cookie
goes with the site's credentialed calls, and the API trusts the site through
`CORS_ORIGIN`.

`apps/web/build.ts` writes `apps/web/dist`. `apps/web/src/site/pages.ts` is the
one list of public pages, each with its title and description; from it come:

- a real HTML file a page (`/boards/marks` is `boards/marks.html`): the app
  drawn once in the build (`prerender.tsx`), with the page's own head
  (`site/head.ts`: canonical link, link preview, icons, structured data). In
  the browser the app takes that HTML over (`main.tsx`, `hydrateRoot`), so
  nothing on a public page may differ between the build and the first draw: no
  clock, no window, no query. Records and the session arrive after it;
- `sitemap.xml` and `robots.txt`.

The game database (`/database`, a page for every skill and support) is made by
the same build from `apps/web/src/site/database.ts`, but as plain HTML
(`renderStill`): the site's frame and styles, no React in the browser, about
5 KB a page compressed. Its one script (`src/database-search.ts`) is the search
box; it reads `/database/search.json` when the box is first used and forgives
typing errors (`site/search.ts`). An address is made of the game's id
(`/database/supports/cast-on-critical`), which never changes, not of the name.
The lists (`src/content/database/*.json`) come from a released version of the
game, in the words of its own cards, and the icons
(`public/img/database/<skills|supports>/<id>-<64|128>.webp`) are the game's:
`scripts/database.sh` makes both. An icon beside its name has an empty `alt`, so
a screen reader does not read the name twice; on the entry's page it has one.

The bar has room on a phone for Boards and the account. Everything else is in
its menu (`Menu` in `components/layout.tsx`), a browser popover, so it also
opens on the database's pages, which have no React.

The pages only a script can draw are `SITE_SCRIPT_PAGES`
(`packages/contracts/src/site.ts`): personal ones, one hero's build, one
player. They are `app.html`, marked `noindex`, and their code is fetched when
they are opened. Any other address is `404.html` with a 404. A new route goes
into one of the two lists, or `site.test.ts` fails.

The API's own address is not a website: with `SITE_URL` set
(`compose.prod.yml`), `SiteRedirect` answers everything outside `/api` with a
permanent redirect to the same page on the site, and `robots.txt` lets a search
engine follow it. Every answer under `/api` carries `X-Robots-Tag: noindex`
(`ApiNoIndex`, and `AppErrorFilter` for errors). Before 2026-12-28 the API
served the whole site to every browser, so search engines knew two copies of it.

Without `SITE_URL` (development, `bun run e2e`) the server serves that directory
(`WEB_ROOT`), same origin, as Pages does:

- a folder with its own page (`/privacy/`) is served as that page;
- `SpaShell` answers the page's file, `app.html` or `404.html` for a browser (no
  route matched, `GET`, `Accept: text/html`, not under `/api`, no dot in the
  last segment), with `no-cache` and the strict content security policy;
- dunx's `StaticFiles` serves the assets, a hashed name with a one-year
  immutable cache;
- everything under `/api` is the API's, so a missing route there is still a
  JSON 404.

`CORS_ORIGIN` names the one other origin the API trusts: the Pages site in
production, the dev server (`bun run dev:web`, :3001) or the end-to-end run's
Pages stand-in (`e2e/pages.ts`, :3001).

## Scores and the rules checker

The boards show online heroes only (decision 227, `boards/shown.ts`: not flagged, an
online hero the checker has not flagged and nobody marked `unranked`), and their records
come from their realm. `heroes.unranked` keeps a hero off every public page (a ready-made
test hero beside earned ones): no record of his is made or shown, his player's page leaves
him out for everyone else (friends too) and his builds are 404 `BUILD_NOT_FOUND` to them,
while his player sees him as always. It is set and taken off by hand in the database only:
no route writes it, and an upload, which works `flagged` out anew, leaves it alone. The
score route still answers v0.13.0's records for offline heroes in the same shape: the
build and the entry are stored and checked as below, but the entry is on no board and
its `rank` is null. An online hero's score (and hero build) is 409 `HERO_ONLINE`.

A score arrives with the whole build (`SubmitScore`). The server asks the
rules checker through `BuildCheck`, an interface: verified, pending (shown) or
flagged (hidden). A hero keeps one entry a board: a flagged attempt never
replaces it (it is recorded only when the hero had none, and logged for review
either way), and any other attempt replaces a flagged entry, so one
contradicted claim can neither wipe a standing record nor bury the honest ones
after it. The answer's `check` says how that one submission was judged. Only
the chart tier is checked against the save so far;
the Pit floor, Marks and the times need the checker to report board records
(the open-issues list in the game's repository).
