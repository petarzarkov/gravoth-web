import { z } from 'zod';
import { ITEM_SLOTS, RARITIES } from './constants.js';
import type { AvatarView } from './avatar.js';
import type { HeroView } from './heroes.js';

/**
 * A hero's full build as the game sends it with a board score: the shapes are
 * the game's own (`Gravoth.Core`'s `ItemSlot`, `Rarity` and the skill, support
 * and aura ids), kept as JSON in `hero_builds`, with the numbers the boards and
 * the armory sort by lifted into columns. Bounded everywhere, so a snapshot is
 * a few kilobytes, never megabytes.
 */
const key = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_:.-]+$/);
const label = z.string().min(1).max(80);
const count = (max: number) => z.number().int().min(0).max(max);
/** The game's hero level cap (70 since decision 303), which skills, supports and auras follow. */
const gemLevel = z.number().int().min(1).max(70);

/** The text of one item line, as the game's item card prints it. */
const lineText = z.string().min(1).max(160);

/**
 * D2b (decision 318): a gem in a socket. `kind` is the game's frozen gem key (`cinder`, `rime`, `storm`, `iron`,
 * `blood`, `hollow`: `Gravoth.Core`'s `GemDef.Key`), which the website colours; any other key is taken and drawn
 * plain, so a later gem needs no server first.
 */
export const SocketGem = z.object({
  kind: key,
  /** Dull 1 to Radiant 5. */
  tier: z.number().int().min(1).max(99),
  name: label.optional(),
});

/** D2b (decision 318): a jewel in a socket, with its lines whole (the socket line's one text is cut at 160). */
export const SocketJewel = z.object({
  rarity: z.enum(RARITIES),
  itemLevel: z.number().int().min(1).max(130),
  name: label.optional(),
  lines: z.array(lineText).max(8).default([]),
});

/**
 * Every kind of item line. An affix has no kind (the game has no prefix and suffix) but its tier. Since D2b an item's
 * sockets come last: `socket`, the row ("3 Sockets"), then one `socketed` line a socket with its `gem` or `jewel`, or
 * neither for an empty one. A build from 0.15.4 or earlier carries no socket kinds and reads as it always did.
 */
export const LINE_KINDS = [
  'implicit',
  'prefix',
  'suffix',
  'unique',
  'crafted',
  'corrupted',
  'enchant',
  'socket',
  'socketed',
] as const;

/** One line on an item: an implicit, an affix with its tier, a unique's line, a corruption, a socket. */
export const AffixLine = z.object({
  text: lineText,
  kind: z.enum(LINE_KINDS).optional(),
  tier: count(99).optional(),
  values: z.array(z.number().finite()).max(8).optional(),
  /** Decision 332: the line acts on its item only (the game's card marks it "(local)"); absent means global. */
  local: z.boolean().optional(),
  gem: SocketGem.optional(),
  jewel: SocketJewel.optional(),
});

export const GearItem = z.object({
  slot: z.enum(ITEM_SLOTS),
  name: label,
  base: label,
  rarity: z.enum(RARITIES),
  itemLevel: z.number().int().min(1).max(130),
  quality: count(40).optional(),
  sockets: count(6).optional(),
  corrupted: z.boolean().optional(),
  lines: z.array(AffixLine).max(40),
});

export const SupportGem = z.object({
  id: key,
  name: label.optional(),
  level: gemLevel,
});

export const SkillGem = z.object({
  id: key,
  name: label.optional(),
  level: gemLevel,
  quality: count(40).optional(),
  /** The skill bar's slot, when it is on the bar. */
  slot: count(15).optional(),
  supports: z.array(SupportGem).max(6),
});

export const Aura = z.object({
  id: key,
  name: label.optional(),
  level: gemLevel,
  reservedPercent: z.number().min(0).max(100).optional(),
});

const resistances = z.object({
  fire: z.number().finite(),
  cold: z.number().finite(),
  lightning: z.number().finite(),
  chaos: z.number().finite(),
});

/** The computed sheet: what the game's character sheet (or the rules checker) works out. Extra numbers are kept. */
export const BuildSummary = z.looseObject({
  dps: z.number().finite().min(0),
  clearDps: z.number().finite().min(0),
  ehp: z.number().finite().min(0),
  life: z.number().int().min(0).max(10_000_000),
  energyShield: z.number().int().min(0).max(10_000_000).default(0),
  mana: z.number().int().min(0).optional(),
  armour: z.number().min(0).optional(),
  evasion: z.number().min(0).optional(),
  blockPercent: z.number().min(0).max(100).optional(),
  resistances: resistances.optional(),
});

/** Free-form JSON the game owns (the talent tree's allocations, the atlas), bounded by size. */
const document = z
  .record(z.string().max(64), z.unknown())
  .refine(
    (value) => JSON.stringify(value).length <= 32_768,
    'at most 32 KB of JSON',
  );

export const BuildSnapshot = z
  .object({
    /** The hero's own build counter: higher for a later build. */
    revision: z.number().int().min(0).max(2_147_483_647),
    gameVersion: z.string().regex(/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,4}$/),
    level: z.number().int().min(1).max(100),
    ascendancy: z.string().min(1).max(40).nullable().default(null),
    skills: z.array(SkillGem).max(24),
    gear: z.array(GearItem).max(24),
    talents: document,
    atlas: document.default({}),
    auras: z.array(Aura).max(12).default([]),
    /** Rites, cosmetics and whatever else the card shows; `border` is the hero's best avatar border (`AVATAR_BORDERS`). */
    extras: document.default({}),
    summary: BuildSummary,
  })
  .meta({
    id: 'BuildSnapshot',
    description:
      "A hero's whole build at one revision: skills and supports, gear with every line, talents, atlas, auras, the computed sheet",
  });

export type BuildSnapshot = z.infer<typeof BuildSnapshot>;
export type AffixLine = z.infer<typeof AffixLine>;
export type LineKind = (typeof LINE_KINDS)[number];
export type SocketGem = z.infer<typeof SocketGem>;
export type SocketJewel = z.infer<typeof SocketJewel>;
export type GearItem = z.infer<typeof GearItem>;
export type SupportGem = z.infer<typeof SupportGem>;
export type SkillGem = z.infer<typeof SkillGem>;
export type Aura = z.infer<typeof Aura>;
export type BuildSummary = z.infer<typeof BuildSummary>;
export type BuildDocument = Record<string, unknown>;

/** The rules checker's build card (`dotnet/Gravoth.Validator`'s `CardPage`, in the game's repository). */
export interface CardPage {
  title: string;
  sections: { title: string; rows: { label: string; value: string }[] }[];
}

/** A build as a board row or a build card shows it. */
export interface BuildView {
  readonly id: string;
  readonly heroId: string;
  readonly revision: number;
  readonly gameVersion: string;
  readonly level: number;
  readonly ascendancy: string | null;
  readonly dps: number;
  readonly clearDps: number;
  readonly ehp: number;
  readonly life: number;
  readonly energyShield: number;
  readonly skills: readonly SkillGem[];
  readonly gear: readonly GearItem[];
  readonly talents: BuildDocument;
  readonly atlas: BuildDocument;
  readonly auras: readonly Aura[];
  readonly extras: BuildDocument;
  readonly summary: BuildSummary;
  readonly createdAt: string;
}

/** A build named from elsewhere (a board row's record, a build card's newer build): enough to link it and say when it is from. */
export interface BuildRef {
  readonly id: string;
  readonly revision: number;
  readonly gameVersion: string;
  readonly level: number;
  readonly createdAt: string;
}

/** `GET /api/builds/:id`: the build, the rules checker's own card pages, the hero, and its player when the profile is public. */
export interface BuildCard extends BuildView {
  readonly card: CardPage[] | null;
  readonly hero: HeroView;
  readonly player: {
    readonly displayName: string;
    readonly avatar: AvatarView;
  } | null;
  /** The hero's account holds an active supporter subscription now (the lantern badge); absent otherwise, and while `player` is null. */
  readonly supporter?: boolean;
  /**
   * The hero's current build (his newest upload, read with the card) when it is not this one: an older build, such as
   * the one a board record was set with, links to the hero as he is now. Absent when this is the newest (and from a
   * server before it).
   */
  readonly current?: BuildRef;
}
