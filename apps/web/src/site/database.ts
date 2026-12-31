import addresses from '../content/database/addresses.json' with { type: 'json' };
import skillList from '../content/database/skills.json' with { type: 'json' };
import supportList from '../content/database/supports.json' with { type: 'json' };
import { HOME_CRUMB, type SitePage } from './pages.js';
import type { SearchEntry } from './search.js';

/*
 * The game database: every skill and support of the newest released version, in the words of the game's own cards
 * (scripts/database.sh writes the two lists from the game). For the build only: the app's script never carries it, since
 * these pages are plain HTML (build.ts), so nothing the browser runs may import this file.
 */

export interface Skill {
  readonly id: string;
  readonly name: string;
  /** The skill screen's chip: Melee, Bow, Spell, Void, Minion, Aura, Blades, Spear, Movement or Potion. */
  readonly style: string;
  readonly slot: string;
  /** The lowest level of a skill stone that teaches it. */
  readonly stone: number;
  readonly weapon: string;
  readonly tags: readonly string[];
  /** What it does at level 1, and at the last level. */
  readonly first: string;
  readonly top: string;
  /** What it needs, costs and gains a level. */
  readonly terms: string;
}

export interface Support {
  readonly id: string;
  readonly name: string;
  readonly stone: number;
  readonly fits: string;
  readonly needs?: string;
  /** The tier it starts at: that of the lowest stone that cuts it. */
  readonly firstTier: number;
  /** Its card at each tier, from the first. */
  readonly tiers: readonly string[];
  /** The ids of the skills it fits. */
  readonly skills: readonly string[];
}

export const SKILLS: readonly Skill[] = skillList.skills;
export const SUPPORTS: readonly Support[] = supportList.supports;
export const TOP_LEVEL = skillList.topLevel;
export const LEVELS_PER_TIER = supportList.levelsPerTier;
/** The version of the game the lists are from. */
export const DATABASE_VERSION = skillList.version;

/** Skills whose id keeps a name no player ever saw: they were renamed before their first release. icons.py reads it too. */
const FIRST_NAMES: Readonly<Record<string, string>> = addresses;

/** The game's id never changes, a name may: so an address is made of the id. */
const slug = (id: string): string => FIRST_NAMES[id] ?? id.replaceAll('_', '-');
export const skillPath = (skill: Skill): string =>
  `/database/skills/${slug(skill.id)}`;
export const supportPath = (support: Support): string =>
  `/database/supports/${slug(support.id)}`;

/** "a melee skill", "an aura": a skill's kind in a sentence. */
export const skillKind = ({ style }: Skill): string =>
  style === 'Aura'
    ? 'aura'
    : style === 'Potion'
      ? 'potion'
      : `${style.toLowerCase()} skill`;

export const supportsOf = (skill: Skill): readonly Support[] =>
  SUPPORTS.filter((support) => support.skills.includes(skill.id));
export const skillsOf = (support: Support): readonly Skill[] =>
  SKILLS.filter((skill) => support.skills.includes(skill.id));

/** A list under a heading of its own, for the two category pages. */
export interface Shelf<T> {
  readonly title: string;
  readonly entries: readonly T[];
}

const STYLES: readonly (readonly [string, string])[] = [
  ['Melee', 'Melee and war cries'],
  ['Blades', 'Blades'],
  ['Spear', 'Spears and javelins'],
  ['Bow', 'Bow'],
  ['Spell', 'Fire, cold and lightning'],
  ['Void', 'Void'],
  ['Minion', 'Minions'],
  ['Aura', 'Auras'],
  ['Movement', 'Movement'],
  ['Potion', 'Potions'],
];

export const SKILL_SHELVES: readonly Shelf<Skill>[] = STYLES.map(
  ([style, title]) => ({
    title,
    entries: SKILLS.filter((skill) => skill.style === style),
  }),
);

/** The supports by what they fit, the first that matches; the rest fit many kinds of skill. */
const KINDS: readonly (readonly [string, (support: Support) => boolean])[] = [
  ['Make a skill cast itself', ({ id }) => id.startsWith('cast_')],
  ['For auras', ({ fits }) => fits === 'auras'],
  ['For war cries', ({ fits }) => fits === 'war cries'],
  ['For minions', ({ fits }) => fits === 'minion skills'],
  ['For curses', ({ fits }) => fits === 'curses'],
  ['For potions', ({ fits }) => fits === 'potions'],
  ['For movement skills', ({ fits }) => fits.startsWith('movement')],
  [
    'For melee skills',
    ({ fits, needs = '' }) => fits.includes('melee') || needs.includes('melee'),
  ],
  ['For spells', ({ fits }) => fits.includes('spells')],
  ['For projectiles', ({ fits }) => fits.includes('projectile')],
];
const OTHER = 'For many skills';

const kindOf = (support: Support): string =>
  KINDS.find(([, takes]) => takes(support))?.[0] ?? OTHER;

export const SUPPORT_SHELVES: readonly Shelf<Support>[] = [
  OTHER,
  ...KINDS.map(([title]) => title),
].map((title) => ({
  title,
  entries: SUPPORTS.filter((support) => kindOf(support) === title),
}));

export const capital = (text: string): string =>
  `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Which skills a support takes: "Fits damaging skills. Needs physical or elemental damage (not void)." */
export const supportFits = ({ fits, needs }: Support): string =>
  [
    ...(fits === 'skills' ? [] : [`Fits ${fits}.`]),
    ...(needs === undefined ? [] : [`${capital(needs)}.`]),
  ].join(' ');

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
/** The tiers of a support, first to last: the name, and the stones that give it. */
export const tiersOf = ({ firstTier, tiers }: Support) =>
  tiers.map((text, at) => {
    const tier = firstTier + at;
    return {
      name: `Tier ${ROMAN[tier - 1] ?? tier}`,
      from: (tier - 1) * LEVELS_PER_TIER + 1,
      text,
    };
  });

/** `text` cut at a word to fit `room` characters. */
const cut = (text: string, room: number): string => {
  if (text.length <= room) return text;
  const short = text.slice(0, room - 3);
  return `${short.slice(0, short.lastIndexOf(' ')).replace(/[,;:.]$/, '')}...`;
};
const DESCRIPTION = 165;

const DATABASE_CRUMB = { name: 'Database', path: '/database' };
const SKILLS_CRUMB = { name: 'Skills', path: '/database/skills' };
const SUPPORTS_CRUMB = { name: 'Supports', path: '/database/supports' };

export type DatabasePage = SitePage &
  (
    | { readonly kind: 'start' | 'skills' | 'supports' }
    | { readonly kind: 'skill'; readonly skill: Skill }
    | { readonly kind: 'support'; readonly support: Support }
  );

/** Every page of the database, each with a title and a description of its own. */
export const DATABASE_PAGES: readonly DatabasePage[] = [
  {
    kind: 'start',
    path: '/database',
    title: 'Gravoth database: skills and supports',
    description: `Search all ${SKILLS.length} skills and ${SUPPORTS.length} supports of Gravoth, the action RPG for Android: what each does, costs and fits, from version ${DATABASE_VERSION}.`,
    crumbs: [HOME_CRUMB, DATABASE_CRUMB],
  },
  {
    kind: 'skills',
    path: SKILLS_CRUMB.path,
    title: 'All skills · Gravoth database',
    description: `The ${SKILLS.length} skills of Gravoth by style: melee, blades, spear, bow, spells, void, minions, auras, movement and potions, each with its numbers.`,
    crumbs: [HOME_CRUMB, DATABASE_CRUMB, SKILLS_CRUMB],
  },
  {
    kind: 'supports',
    path: SUPPORTS_CRUMB.path,
    title: 'All supports · Gravoth database',
    description: `The ${SUPPORTS.length} supports of Gravoth, which change the skill they sit in: what each one gives, what it costs, and which skills it fits.`,
    crumbs: [HOME_CRUMB, DATABASE_CRUMB, SUPPORTS_CRUMB],
  },
  ...SKILLS.map((skill): DatabasePage => ({
    kind: 'skill',
    skill,
    path: skillPath(skill),
    title: `${skill.name}: ${skillKind(skill)} · Gravoth`,
    description: cut(
      `${skill.name}, ${/^[aeiou]/.test(skillKind(skill)) ? 'an' : 'a'} ${skillKind(skill)} in Gravoth. ${skill.first}`,
      DESCRIPTION,
    ),
    crumbs: [
      HOME_CRUMB,
      DATABASE_CRUMB,
      SKILLS_CRUMB,
      { name: skill.name, path: skillPath(skill) },
    ],
  })),
  ...SUPPORTS.map((support): DatabasePage => ({
    kind: 'support',
    support,
    path: supportPath(support),
    title: `${support.name}: support · Gravoth`,
    description: cut(
      `${support.name}, a support in Gravoth. ${support.tiers[0] ?? ''}`,
      DESCRIPTION,
    ),
    crumbs: [
      HOME_CRUMB,
      DATABASE_CRUMB,
      SUPPORTS_CRUMB,
      { name: support.name, path: supportPath(support) },
    ],
  })),
];

/** What the search box reads (`/database/search.json`): a name, a kind, an address and the card's words. */
export const SEARCH_ENTRIES: readonly SearchEntry[] = [
  ...SKILLS.map((skill): SearchEntry => ({
    name: skill.name,
    kind: capital(skillKind(skill)),
    path: skillPath(skill),
    text: `${skill.first} ${skill.tags.join(' ')}`,
  })),
  ...SUPPORTS.map((support): SearchEntry => ({
    name: support.name,
    kind: 'Support',
    path: supportPath(support),
    text: `${support.tiers[0] ?? ''} ${supportFits(support)}`,
  })),
];
