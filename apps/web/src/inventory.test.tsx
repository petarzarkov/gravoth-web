import { describe, expect, test } from 'bun:test';
import type { BuildCard, GearItem } from '@gravoth/contracts';
import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { Inventory } from './components/inventory.js';
import { ItemCard, rowsOf } from './components/item-card.js';
import {
  ICONS,
  LEFT_COLUMN,
  RIGHT_COLUMN,
  dollOf,
  lookOf,
  type IconManifest,
} from './item-looks.js';
import { theme } from './theme.js';

/** A manifest as scripts/item-icons.py writes it, for the lookups (the real one is tested for its shape below). */
const manifest: IconManifest = {
  bases: {
    'Spinebreaker Greataxe': {
      kind: 'Two-Handed Weapon',
      icon: 'weapon2h-spinebreaker_greataxe',
      twoHanded: true,
    },
    'Basalt Helm': { kind: 'Helm', icon: 'helm-basalt_helm' },
    'Hearthstone Ring': { kind: 'Ring', icon: 'ring-hearthstone_ring' },
    'Plateguard Shield': { kind: 'Shield', icon: 'shield-plateguard_shield' },
  },
  uniques: { 'Crown of the First King': 'unique-first_kings_crown' },
};

const item = (extra: Partial<GearItem> & Pick<GearItem, 'slot' | 'base'>) =>
  ({
    name: extra.base,
    rarity: 'Rare',
    itemLevel: 100,
    lines: [],
    ...extra,
  }) as GearItem;

const axe = item({ slot: 'MainHand', base: 'Spinebreaker Greataxe' });
const crown = item({
  slot: 'Helm',
  name: 'Crown of the First King',
  base: 'Basalt Helm',
  rarity: 'Unique',
});
const syllable = item({
  slot: 'Ring2',
  name: 'The Last Syllable',
  base: 'Hearthstone Ring',
  rarity: 'Unique',
});

describe('item icons', () => {
  test("a base's icon, kind and hands come from the manifest", () => {
    expect(lookOf(axe, manifest)).toEqual({
      icon: 'weapon2h-spinebreaker_greataxe',
      twoHanded: true,
      kind: 'Rare Two-Handed Weapon',
    });
  });

  test("a unique wears its own icon, or its base's when it has none, and reads 'Unique <base>'", () => {
    expect(lookOf(crown, manifest)).toEqual({
      icon: 'unique-first_kings_crown',
      twoHanded: false,
      kind: 'Unique Basalt Helm',
    });
    expect(lookOf(syllable, manifest).icon).toBe('ring-hearthstone_ring');
  });

  test("a base the manifest does not know (a newer game's) has no icon: the slot's glyph, never a broken image", () => {
    expect(
      lookOf(
        item({ slot: 'Ring1', base: 'Starglass Ring', rarity: 'Magic' }),
        manifest,
      ),
    ).toEqual({ icon: null, twoHanded: false, kind: 'Magic Ring' });
    const html = render(
      buildOf([item({ slot: 'Boots', base: 'Cloudstep Boots' })]),
    );
    expect(html).toContain('class="slot-glyph"');
    expect(html).not.toContain('/img/items/');
  });

  test('the generated manifest names a file for every icon it lists, and every file is on disk', async () => {
    const files = [
      ...Object.values(ICONS.bases).flatMap((base) =>
        base.icon === undefined ? [] : [base.icon],
      ),
      ...Object.values(ICONS.uniques),
    ];
    for (const file of files) {
      expect(file).toMatch(/^[a-z0-9_-]+$/);
      for (const size of ['', '@2x'])
        expect(
          await Bun.file(
            `${import.meta.dir}/../public/img/items/${file}${size}.webp`,
          ).exists(),
        ).toBe(true);
    }
  });
});

describe('the paper doll', () => {
  test("is the game's two columns, top to bottom", () => {
    expect(LEFT_COLUMN).toEqual([
      'Helm',
      'Chest',
      'Gloves',
      'Belt',
      'MainHand',
    ]);
    expect(RIGHT_COLUMN).toEqual([
      'Amulet',
      'Ring1',
      'Ring2',
      'Boots',
      'OffHand',
    ]);
  });

  test('a two-handed main hand greys the empty off hand out, and every other empty slot shows its name', () => {
    const { left, right } = dollOf([axe, crown, syllable], manifest);
    expect(left.map((slot) => [slot.slot, slot.item?.name ?? null])).toEqual([
      ['Helm', 'Crown of the First King'],
      ['Chest', null],
      ['Gloves', null],
      ['Belt', null],
      ['MainHand', 'Spinebreaker Greataxe'],
    ]);
    expect(right.find((slot) => slot.slot === 'OffHand')).toMatchObject({
      item: null,
      blocked: true,
    });
    expect(right.filter((slot) => slot.blocked)).toHaveLength(1);
    const html = render(buildOf([axe, crown, syllable]));
    expect(html).toContain('Two-Handed');
    expect(html.match(/class="tile tile-empty"/g)?.length).toBe(6);
  });

  test('a one-handed main hand leaves the off hand free', () => {
    const sword = item({ slot: 'MainHand', base: 'Firstborn Blade' });
    const shield = item({ slot: 'OffHand', base: 'Plateguard Shield' });
    expect(
      dollOf([sword], manifest).right.find((slot) => slot.slot === 'OffHand')
        ?.blocked,
    ).toBe(false);
    expect(
      dollOf([sword, shield], manifest).right.find(
        (slot) => slot.slot === 'OffHand',
      )?.item,
    ).toBe(shield);
  });
});

describe('the inventory', () => {
  test("draws a tile a slot, the hero, DPS and EHP, and keeps every item's full text on the page", () => {
    const html = render(
      buildOf([
        axe,
        {
          ...crown,
          lines: [
            { text: 'Armour: 311' },
            { text: '+60 to maximum Life', kind: 'unique' },
            { text: '15% increased Critical Strike Chance', tier: 1 },
          ],
        },
      ]),
    );
    expect(html.match(/class="tile[ "]/g)?.length).toBe(10);
    expect(html).toContain(
      'aria-label="Helm: Crown of the First King, Unique Basalt Helm"',
    );
    expect(html).toContain('Kestrel');
    expect(html).toContain('Lv 70');
    expect(html).toContain('3,221,597');
    expect(html).toContain('22,703');
    // The cards open on demand; the full text is on the page as well, under "Every item's lines".
    expect(html).toContain('Every item&#x27;s lines');
    for (const text of [
      'Armour: 311',
      '+60 to maximum Life',
      '15% increased Critical Strike Chance',
    ])
      expect(html).toContain(text);
  });

  test("the game's card groups prefixes and suffixes, marks a T7 tier in gold and colours a resistance line", () => {
    const rare = item({
      slot: 'Gloves',
      base: 'Basalt Gauntlets',
      lines: [
        { text: 'Armour: 155' },
        { text: '+31 to Strength', kind: 'suffix', tier: 3 },
        { text: '+80 to Armour', kind: 'prefix', tier: 7 },
        { text: '+30% to Cold Resistance', kind: 'suffix', tier: 4 },
      ],
    });
    expect(
      rowsOf(rare.lines, 'Rare').map((row) =>
        'head' in row ? row.head : row.line.text,
      ),
    ).toEqual([
      'Armour: 155',
      'Prefixes 1/3',
      '+80 to Armour',
      'Suffixes 2/3',
      '+31 to Strength',
      '+30% to Cold Resistance',
    ]);
    const html = renderToStaticMarkup(
      <MantineProvider theme={theme} forceColorScheme="dark">
        <ItemCard item={rare} head={<span>head</span>} />
      </MantineProvider>,
    );
    expect(html).toContain('item-game');
    expect(html).toContain('class="line-head"');
    expect(html).toContain('line-tier tier-top');
    expect(html).toContain('class="line-suffix resist-cold"');
  });
});

const buildOf = (gear: GearItem[]): BuildCard => ({
  id: 'b1',
  heroId: 'h1',
  revision: 9,
  gameVersion: '0.15.5',
  level: 70,
  ascendancy: null,
  dps: 3_221_597,
  clearDps: 1,
  ehp: 22_703,
  life: 1,
  energyShield: 0,
  skills: [],
  gear,
  talents: {},
  atlas: {},
  auras: [],
  extras: { border: 'ruin_75' },
  summary: {
    dps: 3_221_597,
    clearDps: 1,
    ehp: 22_703,
    life: 1,
    energyShield: 0,
  },
  createdAt: '2026-12-20T09:12:00.000Z',
  card: null,
  hero: {
    id: 'h1',
    name: 'Kestrel',
    class: 'barbarian',
    title: 'Lampbearer',
    path: 'might',
    hardcore: false,
    online: true,
    createdAt: '2026-11-23T20:36:11.761Z',
  },
  player: null,
});

const render = (build: BuildCard): string =>
  renderToStaticMarkup(
    <MantineProvider theme={theme} forceColorScheme="dark">
      <Inventory build={build} title="Lampbearer" manifest={manifest} />
    </MantineProvider>,
  );
