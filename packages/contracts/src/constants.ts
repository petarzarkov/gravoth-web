/**
 * The plain facts the API and its clients share: no zod, so a browser bundle
 * that imports only these (`@gravoth/contracts/constants`) carries no schema
 * library. Everything here is also exported from `@gravoth/contracts`.
 */

/** The game's classes, lower case (`Gravoth.Core`'s `HeroClass`). */
export const HERO_CLASSES = [
  'barbarian',
  'ranger',
  'sorcerer',
  'templar',
] as const;
export type HeroClass = (typeof HERO_CLASSES)[number];

/**
 * Decision 230 (the developer: "The boards have some interesting classes that I don't think match the game"): a hero's
 * main path, the talent style holding most of its points, which the boards filter by. The class above is the game's old
 * id (every hero since its classless change is a barbarian); a hero shows its talent title (Warrior, Skirmisher, an
 * ascendancy's name), and a Wanderer (no talents yet) has no path.
 */
export const HERO_PATHS = [
  'might',
  'cunning',
  'sorcery',
  'void',
  'minion',
] as const;
export type HeroPath = (typeof HERO_PATHS)[number];

/** A path as the boards' filter names it: the style and the title of a hero who keeps to it. */
export const HERO_PATH_NAMES: Readonly<Record<HeroPath, string>> = {
  might: 'Might (Warrior)',
  cunning: 'Cunning (Ranger)',
  sorcery: 'Sorcery (Sorcerer)',
  void: 'Void (Occultist)',
  minion: 'Minion (Necromancer)',
};

export const isHeroPath = (value: unknown): value is HeroPath =>
  typeof value === 'string' &&
  (HERO_PATHS as readonly string[]).includes(value);

export const ITEM_SLOTS = [
  'MainHand',
  'OffHand',
  'Helm',
  'Chest',
  'Gloves',
  'Boots',
  'Belt',
  'Amulet',
  'Ring1',
  'Ring2',
] as const;
export type ItemSlot = (typeof ITEM_SLOTS)[number];

export const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique'] as const;
export type Rarity = (typeof RARITIES)[number];

export type BoardSort = 'asc' | 'desc';
export type BoardFormat = 'number' | 'time_ms';

export interface BoardDefinition {
  readonly key: string;
  readonly title: string;
  readonly sort: BoardSort;
  readonly format: BoardFormat;
  readonly minScore: number;
  readonly maxScore: number;
  /**
   * The board's season: absent (0) for the permanent boards and the pre-revamp
   * season's. Decision 313: the Ruin's boards are seasonal, a release opens a
   * season (`Gravoth.Core.Content.Charts.RuinRules.Season`) and the game's key
   * carries it (`ruin_s1`).
   */
  readonly season?: number;
  /**
   * Decision 313: the pre-revamp season (the Bone Pit's floors, the chart
   * tier, the S16 map clear). It shows as it stands; no new record lands on it.
   */
  readonly frozen?: boolean;
}

/**
 * Decision 313: the Ruin boards' season this release opens
 * (`Gravoth.Core.Content.Charts.RuinRules.Season`). A new season is a bump here
 * and in the game, in the same release.
 */
export const RUIN_SEASON = 1;

/** The hardcore twin's prefix on the game's keys (`hc_pit_floor`, `Gravoth.Core.Feats.Boards.HardcorePrefix`). */
export const HARDCORE_PREFIX = 'hc_';

/**
 * The boards, from the game's own definitions (`Gravoth.Core.Feats.Boards`:
 * keys, names, orders and limits), each with a hardcore twin. Season 0 is the
 * permanent one (Marks, the First Voice) and the pre-revamp season's frozen
 * boards; decision 313's Ruin boards are in `RUIN_SEASON`. A new board or
 * season is a line here; a published board's order and format never change.
 */
export const BOARDS: readonly BoardDefinition[] = [
  {
    key: 'pit_floor',
    frozen: true,
    title: 'Deepest Bone Pit floor',
    sort: 'desc',
    format: 'number',
    minScore: 1,
    maxScore: 9_999,
  },
  {
    key: 'chart_tier',
    frozen: true,
    title: 'Highest chart tier',
    sort: 'desc',
    format: 'number',
    minScore: 1,
    maxScore: 16,
  },
  {
    key: 'map_s16',
    frozen: true,
    title: 'Fastest S16 map clear',
    sort: 'asc',
    format: 'time_ms',
    minScore: 1,
    maxScore: 86_400_000,
  },
  {
    key: 'marks',
    title: 'Most Marks',
    sort: 'desc',
    format: 'number',
    minScore: 1,
    maxScore: 99_999,
  },
  {
    key: 'first_voice',
    title: 'Fastest First Voice kill',
    sort: 'asc',
    format: 'time_ms',
    minScore: 30_000,
    maxScore: 86_400_000,
  },
  {
    key: 'ruin',
    title: 'Highest Ruin',
    sort: 'desc',
    format: 'number',
    minScore: 1,
    maxScore: 200,
    season: RUIN_SEASON,
  },
  {
    key: 'ruin25',
    title: 'Fastest Ruin 25 clear',
    sort: 'asc',
    format: 'time_ms',
    minScore: 1,
    maxScore: 86_400_000,
    season: RUIN_SEASON,
  },
];

/** A board's season (0 for a permanent or pre-revamp board). */
export const seasonOf = (board: Pick<BoardDefinition, 'season'>): number =>
  board.season ?? 0;

/**
 * The game's key for a board in a season, without the hardcore prefix:
 * `marks` in season 0, `ruin_s1` (decision 313: `Boards.RuinPrefix`).
 */
export const gameBoardKey = (key: string, season: number): string =>
  season === 0 ? key : `${key}_s${season}`;

/**
 * A game key's board and season (`hc_ruin25_s2` gives ruin25, season 2,
 * hardcore), or null for a key no board in `BOARDS` has. A season-0 key is
 * itself (`map_s16` is the frozen S16 map board, not a season of `map`).
 */
export const boardOfGameKey = (
  gameKey: string,
): { key: string; season: number; hardcore: boolean } | null => {
  const hardcore = gameKey.startsWith(HARDCORE_PREFIX);
  const base = hardcore ? gameKey.slice(HARDCORE_PREFIX.length) : gameKey;
  const plain = BOARDS.find((b) => b.key === base && seasonOf(b) === 0);
  if (plain !== undefined) return { key: base, season: 0, hardcore };
  const match = /^([a-z][a-z0-9_]*)_s([1-9][0-9]*)$/.exec(base);
  if (match === null) return null;
  const key = match[1] ?? '';
  const season = Number(match[2]);
  return BOARDS.some((b) => b.key === key && seasonOf(b) > 0)
    ? { key, season, hardcore }
    : null;
};

/** Decision 313: whether a board takes no new record (the pre-revamp season's). */
export const isFrozen = (key: string): boolean =>
  BOARDS.find((b) => b.key === key)?.frozen === true;

/** "Hardcore deepest Bone Pit floor". */
export const hardcoreTitle = (title: string): string =>
  `Hardcore ${title.charAt(0).toLowerCase()}${title.slice(1)}`;

/** 3 to 20 letters, digits, `_` or `-`, starting with a letter or digit. The word filter is the server's. */
export const DISPLAY_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,19}$/;
export const DISPLAY_NAME_RULE =
  '3 to 20 letters, digits, _ or -, starting with a letter or digit';

/** The third-party sign-ins, each offered only while the server has its client. */
export const SOCIAL_PROVIDERS = ['google', 'discord'] as const;
export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number];

/** A sign-in method a client can offer, as `GET /api/account/methods` lists it. */
export type SignInMethod = 'guest' | 'email' | SocialProvider;

/**
 * The character portraits a player can pick (the game's NPC portrait atlas, `NpcLooks.PortraitIds`; append only, never
 * reorder). The website has each at `/img/portraits/<id>.webp`.
 */
export const AVATAR_PORTRAITS = [
  'warden',
  'quartermaster',
  'blacksmith',
  'sithgeek',
  'marto',
  'pip',
  'gambler',
  'debora',
  'brand',
  'wenna',
  'brute',
  'tamsin',
  'orrin',
  'brannoc',
  'wren',
  'odric',
  'hild',
  'mott',
  'signe',
  'pell',
  'quill',
  'keel',
  'tern',
  'kindle',
  'debora_freed',
  'gravelord',
  'first_cantor',
  'lucan',
  'maren',
  'ardith',
  'aveline',
  'wick',
  'warden_shade',
  'twice_sworn',
  'first_king',
  'the_chorus',
  'kings_herald',
  'rib_speaker',
  'kneeling_kingsguard',
  'swallowed_cantor',
  'ash_herald',
  'oathspeaker',
] as const;
export type AvatarPortrait = (typeof AVATAR_PORTRAITS)[number];

/**
 * The avatar borders a hero earns in the game (decision 196, `Gravoth.Core.Feats.AvatarBorders`), worst to best; a
 * build sends its hero's best as `extras.border`. The website has each frame at `/img/borders/<key>.webp`.
 */
export const AVATAR_BORDERS = [
  'pit_30',
  'tier_6',
  'hall_bronze',
  'trial_v',
  'pit_50',
  'tier_12',
  'hall_silver',
  'pit_75',
  'tier_16',
  'hall_gold',
  'hall_gold_4',
  'pinnacle',
  'pinnacle_gold',
  'ruin_25',
  'ruin_50',
  'ruin_75',
  'ruin_100',
] as const;
export type AvatarBorder = (typeof AVATAR_BORDERS)[number];

/** Each border's name and what earns it, as the game words them. */
export const AVATAR_BORDER_NAMES: Readonly<
  Record<AvatarBorder, { readonly name: string; readonly earned: string }>
> = {
  pit_30: { name: 'Delver', earned: 'Clear floor 30 of the Bone Pit' },
  tier_6: { name: 'Charter', earned: 'Clear a tier 6 chart' },
  hall_bronze: {
    name: 'Hall Bronze',
    earned: 'Clear a corner hall at tier 10+ in 4:30',
  },
  trial_v: { name: 'Trialborn', earned: 'Win Trial V' },
  pit_50: { name: "Pit's Floor", earned: 'Clear floor 50 of the Bone Pit' },
  tier_12: { name: 'Cartographer', earned: 'Clear a tier 12 chart' },
  hall_silver: {
    name: 'Hall Silver',
    earned: 'Clear a corner hall at tier 10+ in 3:00',
  },
  pit_75: { name: 'Abyssal', earned: 'Clear floor 75 of the Bone Pit' },
  tier_16: { name: 'Sealbreaker', earned: 'Clear a tier S16 chart' },
  hall_gold: {
    name: 'Hall Gold',
    earned: 'Clear a corner hall at tier 10+ in 2:00',
  },
  hall_gold_4: { name: 'Hallmaster', earned: 'Gold on four corner halls' },
  pinnacle: { name: 'Voicebreaker', earned: 'Slay the First Voice' },
  pinnacle_gold: {
    name: 'Last Word',
    earned: 'Slay the First Voice in gold time',
  },
  ruin_25: { name: 'Ruinwalker', earned: 'Clear a chart at Ruin 25' },
  ruin_50: { name: 'Ruinbound', earned: 'Clear a chart at Ruin 50' },
  ruin_75: { name: 'Ruinlord', earned: 'Clear a chart at Ruin 75' },
  ruin_100: { name: 'Unmade', earned: 'Clear a chart at Ruin 100' },
};

/** A build's border key when it is one the website knows; anything else (absent, a later game's) is none. */
export const avatarBorderOf = (value: unknown): AvatarBorder | null =>
  typeof value === 'string' &&
  (AVATAR_BORDERS as readonly string[]).includes(value)
    ? (value as AvatarBorder)
    : null;

/** Where a linked provider photo may load from (the site's img-src). */
export const AVATAR_IMAGE_SOURCES = [
  'https://*.googleusercontent.com',
  'https://cdn.discordapp.com',
] as const;

/**
 * The header the game sends on every call (`game/<version>`, decision 223): a session made for it lasts until the
 * player signs out of the game, where the website's cookie session lives 90 days, renewed by use.
 */
export const GAME_CLIENT_HEADER = 'x-gravoth-client';

/** better-auth's limits on a password (`emailAndPassword` in the server's auth module). */
export const PASSWORD_LIMITS = { min: 8, max: 128 } as const;

/** better-auth's routes, under `/api/auth`, that a browser client calls. */
export const AUTH_ROUTES = {
  session: '/api/auth/get-session',
  signInEmail: '/api/auth/sign-in/email',
  signUpEmail: '/api/auth/sign-up/email',
  signInSocial: '/api/auth/sign-in/social',
  signOut: '/api/auth/sign-out',
  requestPasswordReset: '/api/auth/request-password-reset',
  resetPassword: '/api/auth/reset-password',
  sendVerificationEmail: '/api/auth/send-verification-email',
} as const;

/**
 * The error codes the API answers with (the `message` of an error body), by
 * route. A client shows its own words for each; an unknown code is shown as
 * is.
 */
/**
 * The largest cloud save the server keeps, in bytes of the decoded data: 3 MB, which is what the longest `data` a
 * `CloudSaveWrite` takes (4,000,000 base64 characters) decodes to. The game's own saves are a few tens of kilobytes.
 */
export const CLOUD_SAVE_MAX_BYTES = 3_000_000;

/** The longest `data` a `CloudSaveWrite` takes: the base64 of {@link CLOUD_SAVE_MAX_BYTES} bytes. */
export const CLOUD_SAVE_MAX_BASE64 = 4_000_000;

/** Decision 227: how long the realm's one-device lease lasts, renewed by every upload and every lease call. */
export const REALM_LEASE_SECONDS = 300;

/**
 * v0.14.4: a player shows as online to their friends this long after their last signed-in request (any call the game
 * or the website makes with a session), while their profile's `showOnline` is on.
 */
export const PRESENCE_TTL_SECONDS = 120;

/** Why the game uploads its realm: a checkpoint (an area change, a town visit, a floor done), the 2-minute interval, a pause or quit, a transfer, the first. */
export const REALM_REASONS = [
  'checkpoint',
  'interval',
  'pause',
  'transfer',
  'create',
] as const;
export type RealmReason = (typeof REALM_REASONS)[number];

/** Decision 226: the most heroes `POST /api/heroes/active` lists (a save holds six; room for later). */
export const MAX_ACTIVE_HEROES = 64;

/**
 * Decision 228: chat's limits, channels, report reasons and a report's outcomes (the shapes are chat.ts's).
 */
export const CHAT_LIMITS = {
  /** The longest message, after trimming. */
  MAX_BODY: 300,
  /** Messages a page holds by default, and at most. */
  DEFAULT_TAKE: 50,
  MAX_TAKE: 100,
  /** Messages a player may send in a minute, both channels together (then 429 `TOO_MANY_REQUESTS`). */
  SENDS_PER_MINUTE: 10,
  /** The same text as the sender's last message in that channel, within this many seconds, is refused (`CHAT_REPEAT`). */
  REPEAT_SECONDS: 30,
  /** Days a message is kept (one under an open report stays until the report is closed). */
  KEEP_DAYS: 30,
  /** Distinct players reporting one global message hide it until the developer looks. */
  AUTO_HIDE_REPORTS: 3,
  /** The longest mute, in hours (ten years: for good). */
  MAX_MUTE_HOURS: 87_600,
} as const;

/** The one site a chat message may link to (a build or a player page); any other link is `LINKS_NOT_ALLOWED`. */
export const CHAT_LINK_HOST = 'gravoth.petarzarkov.com';

export const CHAT_CHANNELS = ['global', 'direct'] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];

export const REPORT_REASONS = [
  'spam',
  'harassment',
  'hate',
  'sexual',
  'cheating',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_ACTIONS = ['dismiss', 'hide', 'mute'] as const;
export type ReportAction = (typeof REPORT_ACTIONS)[number];

/** Decision 229: friend suggestions (`GET /api/friends/suggestions`; the shapes are social.ts's). */
export const SUGGESTION_LIMITS = {
  /** The most suggestions a list holds. */
  MAX: 20,
  /** Days a dismissed player stays out of the caller's suggestions. */
  DISMISS_DAYS: 30,
  /** Places above and below the caller's best on a board that count as near. */
  BOARD_PLACES: 5,
  /** Minutes either side of one of the caller's global messages that count as chatting together. */
  CHAT_MINUTES: 30,
  /** Days back the chat and the recently active players reach. */
  RECENT_DAYS: 7,
} as const;

/** The supporter subscription (game 0.15.5): one tier on Google Play, the Lantern-bearer, a thank-you with no gameplay
 * advantage (a title and badge in the game; online, board rows, player and build pages carry `supporter: true`). */
/** Play Console's product id, permanent (the plan's `supporter_lantern_bearer` was never created). */
export const SUPPORTER_SUBSCRIPTION = 'monthly_sub';
/** The products `POST /api/supporter/verify` knows; any other is 400 `UNKNOWN_PRODUCT`. */
export const SUPPORTER_PRODUCTS = [SUPPORTER_SUBSCRIPTION] as const;
export type SupporterProduct = (typeof SUPPORTER_PRODUCTS)[number];
/** The subscription's base plans as Play Console names them (P1M and P1Y). */
export const SUPPORTER_PLANS = ['monthly', 'yearly'] as const;
export type SupporterPlan = (typeof SUPPORTER_PLANS)[number];
/** The title the game shows, and the badge's tooltip on the website. */
export const SUPPORTER_TITLE = 'Lantern-bearer';
export const SUPPORTER_BADGE_LABEL = 'Lantern-bearer, a Gravoth supporter';

export const ERROR_CODES = [
  // Any route that needs a session.
  'UNAUTHENTICATED',
  'INVALID_CURSOR',
  // The account (POST /api/account/delete).
  'PASSWORD_REQUIRED',
  'INVALID_PASSWORD',
  // The game's browser sign-in (/api/account/game-sign-in).
  'RETURN_NOT_ALLOWED',
  'CODE_INVALID',
  // Profile (PATCH /api/profile).
  'NAME_FORMAT',
  'NAME_TAKEN',
  'NAME_NOT_ALLOWED',
  'NO_PROVIDER_PHOTO',
  // Friends and blocks: a guest has neither.
  'GUEST_ACCOUNT',
  'PLAYER_NOT_FOUND',
  'CANNOT_FRIEND_SELF',
  'CANNOT_BLOCK_SELF',
  'ALREADY_FRIENDS',
  'ALREADY_REQUESTED',
  'PLAYER_BLOCKED',
  'REQUESTS_CLOSED',
  'REQUEST_NOT_FOUND',
  'FRIEND_NOT_FOUND',
  'BLOCK_NOT_FOUND',
  // Heroes and boards.
  'HERO_NAME_TAKEN',
  'HERO_NOT_FOUND',
  'BOARD_NOT_FOUND',
  'BUILD_NOT_FOUND',
  'BUILD_REVISION_TAKEN',
  'HARDCORE_MISMATCH',
  'SCORE_OUT_OF_RANGE',
  // The cloud save (/api/saves/me): a guest gets GUEST_ACCOUNT.
  'SAVE_TOO_LARGE',
  // An online hero's builds and records come from its realm only: its hero build and score routes answer HERO_ONLINE.
  'HERO_ONLINE',
  // The online realm (/api/realm, decision 227): a guest gets GUEST_ACCOUNT, a realm over 3 MB SAVE_TOO_LARGE.
  'REALM_LEASED',
  'LEASE_LOST',
  'REVISION_MISMATCH',
  'ALREADY_TRANSFERRED',
  'CHECKER_UNAVAILABLE',
  // Chat (/api/chat, decision 228): a guest gets GUEST_ACCOUNT. TOO_MANY_REQUESTS is a player's 11th message in a
  // minute (429, with Retry-After), counted per player in both channels, whatever their address.
  'TOO_MANY_REQUESTS',
  'CHAT_RULES',
  'CHAT_MUTED',
  'CHAT_REPEAT',
  'MESSAGE_NOT_ALLOWED',
  'LINKS_NOT_ALLOWED',
  'NOT_FRIENDS',
  'MESSAGE_NOT_FOUND',
  'CANNOT_REPORT_SELF',
  'REPORT_NOT_FOUND',
  'MUTE_NOT_FOUND',
  // POST /api/supporter/verify: 400 unknown product, 409 another account's purchase, 503 no credentials or no Play.
  'UNKNOWN_PRODUCT',
  'PURCHASE_CLAIMED',
  'NOT_CONFIGURED',
  'PLAY_UNAVAILABLE',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * Keyset pagination as `@dunx/infra/pagination` answers it. The limits are
 * dunx's own (`PAGINATION`), repeated here so a browser bundle needs no server
 * package; `pagination.test.ts` keeps the two equal.
 */
export const PAGE_LIMITS = {
  MIN_TAKE: 1,
  MAX_TAKE: 100,
  DEFAULT_TAKE: 20,
  MAX_CURSOR: 512,
} as const;
