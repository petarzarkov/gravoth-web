# Deploying Gravoth Online

Two halves, delivered by `.github/workflows/ci.yml` (decision 220):

- **The website** is static, on the Cloudflare Pages project `gravoth`, behind
  `https://gravoth.petarzarkov.com`. Every push to `main` that passes CI builds
  it for Pages and deploys it. It calls the API at
  `https://gravoth-api.petarzarkov.com` across origins.
- **The server** is one image (`Dockerfile`): CI publishes it to GHCR for
  linux/amd64 and linux/arm64 on every push to `main`. On the Raspberry Pi
  (and later a VPS) `compose.prod.yml` runs it beside Postgres 17, Redis, the
  rules checker and the Cloudflare Tunnel. Deploying it is by hand:
  `./deploy-pi.sh`, only when the developer asks.

## CI/CD

| Job     | When                        | What                                                                                                                         |
| ------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `check` | every push and pull request | lint, format, types, every suite (the server's against a Postgres service), both website builds, the image built and booted  |
| `image` | `main`, after `check`       | `ghcr.io/petarzarkov/gravoth-web:main` and `:sha-<7>`, amd64 and arm64, with the run's own token                             |
| `site`  | `main`, after `check`       | the Pages build (`GRAVOTH_API_BASE=$API_ORIGIN`) deployed to `$PAGES_PROJECT`; skipped with a notice until the secrets exist |

The site job needs one repository secret, set by the developer:
`CLOUDFLARE_API_TOKEN` (a token with Cloudflare Pages: Edit). The account id
is the repository variable `CLOUDFLARE_ACCOUNT_ID` (set 2026-11-22; an id, not
a secret). The repository variables `API_ORIGIN` and `PAGES_PROJECT` override
the defaults.

The rules checker's image is the game repository's:
`ghcr.io/petarzarkov/gravoth-validator:<release>` and `:latest`, published by
its `validator.yml` on each `v*` tag, so the server checks saves with the rules
of the game players run. Without the board key the checker reports an online
realm's board records as `unchecked` (their form and plausibility only); given
the key file (`BOARD_KEY_FILE`, mounted read-only into the `validator`
container, never in an image) it verifies each record's witness too.

## The website on Pages

`apps/web/build.ts` with `GRAVOTH_API_BASE` set writes `dist/` for Pages: one
HTML file for each public page (`/`, `/boards` and every board, `/updates`,
`/delete-account`, `/privacy/`, which Google Play links to, and `/terms/`),
`app.html` for the pages only a script draws (`/builds/<id>`, `/players/<id>`,
`/sign-in`, `/account`, `/friends`, `/admin/chat`), `404.html`, `sitemap.xml`,
`robots.txt`, the pictures and icons, and two files for Pages: `_headers` (the
content security policy allowing calls to the API only, the other security
headers, a year's cache on the hashed assets, `noindex` on the `*.pages.dev`
copies of the site) and `_redirects` (the script pages to `app.html`). Since
there is a `404.html`, Pages answers an address it does not know with a real 404. To see it as Pages serves it: `wrangler pages dev apps/web/dist`.

Cloudflare writes its managed lines above ours in `robots.txt` (search allowed,
AI training not); the `Sitemap:` line stays.

After a game release: `bun scripts/updates.ts <the game's checkout>` takes the
new "What's new" text from the store listing, and the home page's points are
`NEWEST` in `apps/web/src/content/updates.ts` (a test fails while they name an
older version). New pictures: `scripts/site-pictures.py`. The game database:
`scripts/database.sh <the game's repository> <the release's tag>` (a test fails
while it is of another version than the newest update), then look at what
changed with `git diff` and commit it.

Sign-in works across the two origins because they are one site
(`petarzarkov.com`): the session cookie is the API's, sent with the site's
credentialed calls, and the API trusts the site (`CORS_ORIGIN`, default
`https://gravoth.petarzarkov.com`, for CORS, the cross-site check and
better-auth). Google and Discord come back to the API
(`https://gravoth-api.petarzarkov.com/api/auth/callback/<provider>`), which
then sends the browser back to the site.

The API's own address sends every page to the site with a permanent redirect
(`SITE_URL`, default `https://gravoth.petarzarkov.com`; `/api` is untouched). In
a Pages outage, `SITE_URL=` (empty) in `~/gravoth/web/.env` and a restart serve
the image's copy of the site there again.

## The stack

| Service       | Container           | What it is                                                                                                                              |
| ------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `app`         | `gravoth-api`       | `APP_IMAGE` (default `ghcr.io/petarzarkov/gravoth-web:main`): the API on :3000 (any other page is sent to the site). Migrations at boot |
| `postgres`    | `gravoth-postgres`  | The database, on the private network only. Its password is set once, when the volume is first made                                      |
| `redis`       | `gravoth-redis`     | The cache, the rate limit, presence and the WebSocket relay; the app degrades without it and recovers when it is back                   |
| `validator`   | `gravoth-validator` | `VALIDATOR_IMAGE` (default `ghcr.io/petarzarkov/gravoth-validator:latest`): the rules checker                                           |
| `cloudflared` | `gravoth-tunnel`    | The tunnel (profile `tunnel`): `gravoth-api.petarzarkov.com` → `http://app:3000`. No port is open on the Pi                             |

Mail links and the OAuth redirect URIs are built from `PUBLIC_URL`
(`https://gravoth-api.petarzarkov.com` by default).

## On the Pi

```
~/gravoth/web/                     this repository (deploy-pi.sh copies it; .env is never copied)
~/gravoth/web/.env                 the secrets, written by the developer (every name in .env.example)
~/gravoth/dotnet/..., game/...     the rules checker's sources, only with --build
```

`./deploy-pi.sh [--tunnel]` copies the repository, then on the Pi pulls the
images (`IMAGE_TAG`, default `main`, or a commit's `sha-<7>` from CI's summary;
`VALIDATOR_TAG`, default `latest`) and restarts the stack with them. Pulling
needs a one-time `docker login ghcr.io` on the Pi with a token that can read
the developer's packages.

`./deploy-pi.sh --build` builds both images on the Pi instead: this
repository's source, and the rules checker from the game's checkout
(`GAME_REPO`, default `../bloodline`), copied beside it. That is the way until
the game's next release publishes the checker's first image.

### The first deploy from this repository

Before 2026-11-22 the server lived in the game's repository and ran from
`~/gravoth/server` (Compose project `server`). The first `./deploy-pi.sh` moves
it:

1. When `~/gravoth/web/.env` does not exist, it copies `~/gravoth/server/.env`
   there on the Pi (nothing passes through the machine that runs the script).
2. It stops the old stack (`docker compose -p server ... down`). Its volumes
   stay. The old Redis held only cache, and the old SQLite file is not carried:
   online heroes start fresh, as decided.
3. It builds and starts the new stack under the project name `gravoth`.

`~/gravoth/server` can be deleted once the new stack has run a few days.

### The moderator's role

Chat's moderation (decision 228: `/api/admin/chat`, the website's
`/admin/chat`) needs better-auth's `admin` role on the developer's account. It
is given by display name with the script in the app's image, which reads the
database the app reads and prints the player's name and id only:

```bash
# On the Pi, in ~/gravoth/web:
docker compose -f compose.prod.yml exec app bun run admin:grant <displayName>
docker compose -f compose.prod.yml exec app bun run admin:revoke <displayName>
# The same, by the container's name:
docker exec gravoth-api bun run admin:grant <displayName>
```

The role counts from the account's next request (no new sign-in), and the
account page then links Chat moderation. `bun run e2e` runs the same script in
the e2e stack's container.

## The release order: the server before the game

A game build's snapshot is checked against the contract
(`packages/contracts/src/build.ts`, `BuildSnapshot`) wherever it arrives: an
offline hero's build from the game (`POST /api/heroes/:id/builds`) and the
snapshot the rules checker writes for an online hero's realm
(`/saves/snapshot`, `realm-sync.ts`). A value the contract does not allow,
such as a line `kind` it does not list, refuses the whole snapshot: the game's
post is answered 400 (HeroSync keeps the build due and sends it again later),
and a realm's new build is not stored (a warning; the hero keeps its last
build). A key the contract does not name is dropped unread, not refused.

So a release whose game writes something new into its snapshot ships the
server first. **v0.15.5 (D2b, sockets online)** is one: its Core names an
item's sockets (`kind: "socket"` for the row, `"socketed"` for each socket with
its `gem` or `jewel`) and marks local lines (`local: true`).

1. **The server**, with the contract from `d2b` merged into `main`: the GHCR
   image CI builds from that `main`, and the rules checker of the release's
   Core, in one `./deploy-pi.sh` (with the developer's OK): `--build` with
   `GAME_REPO` at the release commit, or `VALIDATOR_TAG` of the release once
   its image is published. The checker writes the new kinds too, so it never
   goes out before the server image that accepts them.
2. **The game**: the Play upload and the GitHub release, only after the
   server answers with the new contract.
3. **The website** (Pages, from the same `main`) at any time: it draws an older
   build exactly as before, and a new one's sockets as a head and a row a
   socket in the gem's colour; the previous site shows them as plain lines.

The order cannot be avoided any other way in this release: the game sends the
kinds without asking the server what it accepts, and making it ask is a change
to the game, not to this repository. The other way round is safe: a server with
the new contract takes every older game's snapshot as it always did.

## The supporter subscription (game 0.15.5)

The Lantern-bearer subscription (Play product id `monthly_sub`, base plans
`monthly` and `yearly`) is a thank-you with no gameplay advantage. Online it is
a lantern badge: while an account's subscription is paid up, its board rows,
player page and build pages carry `supporter: true`, and the website and the
game draw the badge.

The game sends the Play purchase token to `POST /api/supporter/verify` right
after Play acknowledges a purchase, and at launch while the subscription is
active and the player is signed in, at most once a day. The server asks the
**Google Play Developer API** (`purchases.subscriptionsv2.get`) as a service
account, and keeps the account's entitlement in `supporter_entitlements`: the
state, the expiry, the plan, and the token's SHA-256 (never the token; one
account per token, so another account sending it gets 409). The badge shows
while the expiry is ahead and the state is ACTIVE, IN_GRACE_PERIOD or CANCELED
(cancelled but paid up), compared at every read, so a lapsed subscription
loses its badge at its expiry with nothing re-checking it.

Without the service account the route answers 503 `NOT_CONFIGURED`, the game
shows no online badge, and nothing else changes. So the server can ship before
the key exists, and the key can come later.

### The developer's steps

Values never go through an agent.

1. **Google Cloud** (the game's project, the one with the OAuth clients):
   - APIs & Services, Library: enable the **Google Play Android Developer API**.
   - IAM & Admin, Service accounts: **create a service account** (for example
     `gravoth-play-verify`), or use one the project already has. It needs no
     project role. (The OAuth clients under Credentials, `GravothWeb` and
     `Gravoth`, are sign-in clients, not service accounts; they stay as they
     are.)
   - On it, Keys, Add key, **Create new key, JSON**. The browser downloads the
     key file; it is the only copy. (An organization policy
     `iam.disableServiceAccountKeyCreation` blocks this; personal projects have
     none.)
2. **Play Console**, Users and permissions, **Invite new users**: the service
   account's email (`...@<project>.iam.gserviceaccount.com`). Under App
   permissions add **Gravoth** with **View financial data, orders, and
   cancellation survey responses** (and nothing else: the server only reads).
   Google can take hours, sometimes a day, to honour a new invitation; until
   then the server's log says `supporter check failed` with
   `PERMISSION_DENIED`, and the route answers 503 `PLAY_UNAVAILABLE`.
3. **On the Pi**, the key goes into `~/gravoth/web/.env` as one line (the
   app's container reads `.env` and mounts no files):

   ```bash
   # From the machine with the download, to the Pi's home (not into the checkout), with the ssh options in AGENTS.md:
   scp -o IdentityAgent=none -o IdentitiesOnly=yes -i ~/.ssh/id_dunx_demo gravoth-play-verify-*.json PiLocal:~/play-key.json
   # On the Pi:
   printf 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=%s\n' "$(base64 -w0 ~/play-key.json)" >> ~/gravoth/web/.env
   shred -u ~/play-key.json
   ```

   Delete the download too, or keep it in a password manager. A new key later
   replaces the line; deleting the key in Google Cloud ends the old one.

4. **Restart the app** so it reads `.env` (`./deploy-pi.sh`, which also brings
   the server's release; or `docker compose -f compose.prod.yml up -d app` in
   `~/gravoth/web`). A key that is not a service account's JSON fails the boot
   with a message naming the variable, never the value.
5. **Check:** `docker logs gravoth-api 2>&1 | grep supporter` after a test
   purchase shows `supporter verified` with the state and plan (and a short
   hash, `ref`, never the token). A license tester's purchase is stored with
   `test_purchase` true. Test subscriptions renew every few minutes and lapse
   after a few renewals, so a tester's badge comes and goes with them.

| Variable                           | What                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | the service account's JSON key, or its base64 on one line (what step 3 writes) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_FILE` | instead, a path to the key file, for a host that mounts it; not both           |
| `GOOGLE_PLAY_PACKAGE_NAME`         | the game's package, default `com.petarzarkov.gravoth`                          |

### The release order

As D2b's, **the server first**: the contract, the migration
(`0012_supporter_entitlements`, a new table only) and the route, merged into
`main` and deployed (with the key in place when it exists), **then the game**
0.15.5. A game that verifies against a server without the route gets 404, and
one against a server without the key gets 503; it is silent about both and
tries again at its next launch, so neither breaks anything, but the badge only
appears once the server has both. The website (Pages) draws the badge whenever
the API sends the flag, and an older site ignores it.

### Later, optional: real-time notifications

The server hears of a renewal when the game next sends the token (at launch,
at most daily), so a player who renews but does not play shows no badge after
the old expiry until their next launch. Play's **Real-time developer
notifications** (a Pub/Sub topic set in Play Console, Monetization setup,
pushed to an endpoint on this API) would update the entitlement on every
renewal, cancellation and expiry without the game. They carry the purchase
token, which the server finds by its SHA-256. Not built yet: the game's daily
check covers the badge.

## The developer's setup list

Values never go through an agent. Each line names where a value goes.

1. **GitHub:** the secret `CLOUDFLARE_API_TOKEN` (Cloudflare Pages: Edit) on
   this repository (`gh secret set CLOUDFLARE_API_TOKEN -R petarzarkov/gravoth-web`;
   the account id is already the variable `CLOUDFLARE_ACCOUNT_ID`). The next
   push to `main` then replaces gravoth.petarzarkov.com with this website. On
   the Pi, once: `docker login ghcr.io` with a token that can read packages.
2. **`~/gravoth/web/.env`** on the Pi (the first deploy copies the existing
   file, which already holds `AUTH_SECRET`, `POSTGRES_PASSWORD`,
   `RESEND_API_KEY` and `MAIL_FROM`). Still to add: `TUNNEL_TOKEN`,
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_ID` and
   `DISCORD_CLIENT_SECRET`, and the four `R2_*` values. Set
   `POSTGRES_PASSWORD` before the first start: Postgres takes it only when its
   volume is first made.
3. **Cloudflare Tunnel:** done 2026-11-22 (the tunnel `pi-local` routes only
   `gravoth-api.petarzarkov.com` → `http://app:3000`).
4. **Cloudflare R2:** the bucket `gravoth-backups` exists (2026-11-22, Eastern
   Europe); still an R2 API token with Object Read & Write on that bucket only: the account id, key id, secret and
   bucket name are the four `R2_*` lines.
5. **Resend:** add the domain `mail.petarzarkov.com`, put exactly the records
   Resend shows into Cloudflare DNS (DNS only), press Verify, then make a
   Sending-access API key for that domain.
6. **Google:** in the game's existing Google Cloud project (its consent screen
   and both Android clients stay), add `petarzarkov.com` as an authorized
   domain and the `openid`, `email` and `profile` scopes, and create a **Web
   application** OAuth client with the redirect URI
   `https://gravoth-api.petarzarkov.com/api/auth/callback/google`. Its id is
   also the server client id the Android app gives Credential Manager.
7. **Discord:** an application named Gravoth in the Developer Portal, with the
   OAuth2 redirect `https://gravoth-api.petarzarkov.com/api/auth/callback/discord`.
8. **Deploy** when ready (`./deploy-pi.sh --tunnel`), then, after the first
   nightly backup, the restore drill below.
9. **The supporter subscription's service account** (game 0.15.5):
   `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` in `.env`, made as in "The supporter
   subscription" above. Until it is set the route answers 503 and the game
   shows no online badge.

A provider shows on the sign-in page and in the game only while both its
variables are set (`GET /api/account/methods`), so the site works before the
Google and Discord clients exist.

## Backups and the restore drill

Every night at 03:30 UTC the app streams `pg_dump --format=custom` into the R2
bucket as `postgres/gravoth-<time>.dump`, and deletes dumps older than
`BACKUP_KEEP_DAYS` (30). Without the four `R2_*` variables it logs that it
skipped.

The drill need not wait for the night: `docker exec gravoth-api bun scripts/backup-now.ts`
runs the same job at once and prints the key it wrote. `bun run e2e` does the
whole drill on this machine (against an S3 mock, through `R2_ENDPOINT`) and
checks every table comes back with its rows.

**After a deploy whose rules checker works the heroes' numbers out differently** (game v0.15.7: one damage per second for
the sheet, the bag and the boards), read every stored realm once more, after a backup:
`docker exec gravoth-api bun scripts/recheck-realms.ts`. It prints how many realms were read and how many were left (these
follow at their next upload). Heroes get a new build where its numbers changed; no score or date on a board moves.

To restore (the drill, before launch, into a scratch database first):

```bash
# On the Pi, with the dump downloaded from R2 into ~/restore/gravoth.dump:
docker cp ~/restore/gravoth.dump gravoth-postgres:/tmp/gravoth.dump
docker exec gravoth-postgres createdb -U gravoth gravoth_drill
docker exec gravoth-postgres pg_restore --no-owner -U gravoth -d gravoth_drill /tmp/gravoth.dump
docker exec gravoth-postgres psql -U gravoth -d gravoth_drill -c 'select count(*) from users'
# A real restore over the live database: --clean --if-exists -d gravoth, with the app stopped.
```
