import { describe, expect, test } from 'bun:test';
import type { AffixLine, GearItem } from '@gravoth/contracts';
import { MantineProvider } from '@mantine/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { ItemCard } from './components/item-card.js';
import { GEM_COLOURS, splitSockets } from './sockets.js';
import { theme } from './theme.js';

/** D2b: an item as the game's d2b snapshot writes it (BuildSnapshotJson.Lines): its own lines, a local one, then its sockets. */
const jewelLines = [
  '20% increased Damage with Two-Handed Weapons',
  '20% increased Damage while holding a Shield',
  'Minions have 14% increased maximum Life',
  'Adds 5 to 11 Cold Damage to Attacks',
];
const jewelText = `Rare Jewel: ${jewelLines.join(', ')}`
  .slice(0, 160)
  .trimEnd();
const own: AffixLine[] = [
  { text: 'Evasion Rating: 412' },
  { text: '+96 to Evasion Rating', tier: 4, values: [96], local: true },
  { text: '+78 to maximum Life', tier: 4, values: [78] },
];
const socketLines: AffixLine[] = [
  { text: '3 Sockets', kind: 'socket' },
  {
    text: 'Bright Bloodstone: +50 to maximum Life',
    kind: 'socketed',
    gem: { kind: 'blood', tier: 4, name: 'Bright Bloodstone' },
  },
  { text: 'Empty Socket', kind: 'socketed' },
  {
    text: jewelText,
    kind: 'socketed',
    jewel: {
      rarity: 'Rare',
      itemLevel: 81,
      name: 'Rare Jewel',
      lines: jewelLines,
    },
  },
];
const chest: GearItem = {
  slot: 'Chest',
  name: 'Dread Shroud',
  base: 'Padded Vest',
  rarity: 'Rare',
  itemLevel: 70,
  lines: [...own, ...socketLines],
};

/** A 0.15.4 item, as a live build sends it today: no socket or local line. */
const oldBow: GearItem = {
  slot: 'MainHand',
  name: 'Ribbone Bow',
  base: 'Ribbone Bow',
  rarity: 'Rare',
  itemLevel: 100,
  quality: 20,
  corrupted: true,
  lines: [
    { text: 'Quality: +20%' },
    { text: 'Physical Damage: 906-1356' },
    { text: '32% increased Projectile Damage', kind: 'implicit' },
    { text: '66% increased Damage over Time', tier: 7, values: [66] },
    { text: 'Gain 2 Life per Enemy Hit', tier: 1, values: [2] },
  ],
};

const render = (item: GearItem): string =>
  renderToStaticMarkup(
    <MantineProvider theme={theme} forceColorScheme="dark">
      <ItemCard item={item} />
    </MantineProvider>,
  );

/** The text a reader gets: the markup without its tags. */
const textOf = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&');

describe('item sockets (D2b)', () => {
  test('a socket row heads one row a socket: the gem in its colour, the empty one plain, the jewel with its lines whole', () => {
    const { own: lines, sockets } = splitSockets(chest.lines);
    expect(lines).toEqual(own);
    expect(sockets?.head).toBe('3 Sockets');
    expect(sockets?.rows).toEqual([
      {
        content: 'gem',
        name: 'Bright Bloodstone',
        rest: '+50 to maximum Life',
        colour: GEM_COLOURS['blood'] ?? '',
        tier: 4,
        lines: [],
      },
      {
        content: 'empty',
        name: null,
        rest: 'Empty Socket',
        colour: null,
        tier: null,
        lines: [],
      },
      {
        content: 'jewel',
        name: 'Rare Jewel',
        rest: jewelLines.join(', '),
        colour: 'var(--rarity-rare)',
        tier: null,
        lines: jewelLines,
      },
    ]);
  });

  test("the six gems are the game's colours, and a gem this site does not know is drawn plain", () => {
    expect(Object.keys(GEM_COLOURS)).toEqual([
      'cinder',
      'rime',
      'storm',
      'iron',
      'blood',
      'hollow',
    ]);
    const { sockets } = splitSockets([
      {
        text: 'Clear Ashglass: 4% more',
        kind: 'socketed',
        gem: { kind: 'ash', tier: 3, name: 'Clear Ashglass' },
      },
    ]);
    expect(sockets?.head).toBe('1 Socket');
    expect(sockets?.rows[0]).toMatchObject({
      name: 'Clear Ashglass',
      rest: '4% more',
      colour: null,
    });
  });

  test('a gem line that does not start with its name is shown whole', () => {
    const { sockets } = splitSockets([
      { text: '2 Sockets', kind: 'socket' },
      {
        text: 'A gem: in other words',
        kind: 'socketed',
        gem: { kind: 'rime', tier: 1, name: 'Dull Rimestone' },
      },
    ]);
    expect(sockets?.rows[0]).toMatchObject({
      name: null,
      rest: 'A gem: in other words',
    });
  });

  test('the card draws the head, the rows in their colours, a quiet local mark, and keeps every line’s text', () => {
    const html = render(chest);
    expect(html).toContain('class="item-sockets"');
    expect(html).toContain('3 Sockets');
    expect(html.match(/class="socket socket-/g)?.length).toBe(3);
    expect(html).toContain('class="socket socket-empty"');
    expect(html).toContain(`--socket-color:${GEM_COLOURS['blood']}`);
    expect(html).toContain('title="Tier 4 of 5"');
    expect(html.match(/class="line-local"/g)?.length).toBe(1);
    const text = textOf(html);
    for (const line of [...own, ...socketLines.slice(0, 3)])
      expect(text).toContain(line.text);
    // The jewel's line was cut at 160; the card reads it whole.
    expect(text).toContain(`Rare Jewel: ${jewelLines.join(', ')}`);
    expect(text).toContain('local: applies to this item');
    // The socket lines are drawn once, in the sockets block, not among the item's own lines.
    expect(text.split('Empty Socket').length).toBe(2);
  });

  test('a build from 0.15.4 or earlier draws as it always did: no sockets block, no local mark, every line in its list', () => {
    expect(splitSockets(oldBow.lines)).toEqual({
      own: oldBow.lines,
      sockets: null,
    });
    const html = render(oldBow);
    expect(html).not.toContain('item-sockets');
    expect(html).not.toContain('line-local');
    expect(html.match(/<li class="line-/g)?.length).toBe(oldBow.lines.length);
    expect(html).toContain('<li class="line-implicit">');
    const text = textOf(html);
    for (const line of oldBow.lines) expect(text).toContain(line.text);
    expect(text).toContain('Corrupted');
  });
});
