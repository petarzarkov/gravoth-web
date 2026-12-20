import type { AffixLine, Rarity } from '@gravoth/contracts';

/**
 * D2b (decision 318): an item's sockets as the game's FULL BUILD shows them, read from its snapshot's lines. Since the game's d2b build an
 * item's sockets come last: the `socket` row ("3 Sockets"), then one `socketed` line a socket with its gem or jewel (neither for an empty
 * one). A build from 0.15.4 or earlier names no socket line, so every line stays where it was.
 */

/** The six gems' colours, the game's own (`SocketUi.GemColor`: the element's colour language), by the gem's frozen key. */
export const GEM_COLOURS: Readonly<Record<string, string>> = {
  cinder: '#ff7329',
  rime: '#8cd6ff',
  storm: '#ffe66b',
  iron: '#bdc2d1',
  blood: '#f23338',
  hollow: '#bd7aff',
};

/** A jewel in its rarity's colour, as the game draws a jewel's pip (`SocketUi.ContentColor`). */
const RARITY_COLOURS: Readonly<Record<Rarity, string>> = {
  Normal: 'var(--rarity-normal)',
  Magic: 'var(--rarity-magic)',
  Rare: 'var(--rarity-rare)',
  Unique: 'var(--rarity-unique)',
};

export interface SocketRow {
  readonly content: 'gem' | 'jewel' | 'empty';
  /** The gem's or jewel's name ("Bright Bloodstone", "Rare Jewel") drawn in its colour, or null to draw `rest` alone. */
  readonly name: string | null;
  /** What follows the name: the gem's bonus here, the jewel's lines; an empty socket's whole line. */
  readonly rest: string;
  /** The pip's and the name's colour; null for an empty socket or a gem this site does not know (drawn plain). */
  readonly colour: string | null;
  /** The gem's tier (1-5), for its title. */
  readonly tier: number | null;
  /** A jewel's lines whole, each drawn on its own row under its name (`rest` reads them joined); none for a gem or an empty socket. */
  readonly lines: readonly string[];
}

export interface ItemSockets {
  /** The row's text ("3 Sockets"). */
  readonly head: string;
  readonly rows: readonly SocketRow[];
}

const socketWord = (count: number): string =>
  `${count} Socket${count === 1 ? '' : 's'}`;

/** `text` without `name: ` in front, or null when it does not start with it. */
const after = (text: string, name: string): string | null =>
  text.startsWith(`${name}: `) ? text.slice(name.length + 2) : null;

const rowOf = (line: AffixLine): SocketRow => {
  if (line.gem !== undefined) {
    const name = line.gem.name ?? line.text.split(': ')[0] ?? line.text;
    const rest = after(line.text, name);
    return {
      content: 'gem',
      name: rest === null ? null : name,
      rest: rest ?? line.text,
      colour: GEM_COLOURS[line.gem.kind] ?? null,
      tier: line.gem.tier,
      lines: [],
    };
  }
  if (line.jewel !== undefined) {
    const name = line.jewel.name ?? `${line.jewel.rarity} Jewel`;
    // The jewel's lines whole: the line's one text is cut at 160 characters.
    const rest =
      line.jewel.lines.length > 0
        ? line.jewel.lines.join(', ')
        : after(line.text, name);
    return {
      content: 'jewel',
      name: rest === null ? null : name,
      rest: rest ?? line.text,
      colour: RARITY_COLOURS[line.jewel.rarity],
      tier: null,
      lines: rest === null ? [] : line.jewel.lines,
    };
  }
  return {
    content: 'empty',
    name: null,
    rest: line.text,
    colour: null,
    tier: null,
    lines: [],
  };
};

/**
 * An item's lines split into its own (in their order, as the card lists them) and its sockets, or `sockets: null` when it names none: the
 * build of an older game, or an item without sockets.
 */
export const splitSockets = (
  lines: readonly AffixLine[],
): { own: AffixLine[]; sockets: ItemSockets | null } => {
  const own: AffixLine[] = [];
  let head: string | null = null;
  const rows: SocketRow[] = [];
  for (const line of lines) {
    if (line.kind === 'socket' && head === null) head = line.text;
    else if (line.kind === 'socketed') rows.push(rowOf(line));
    else own.push(line);
  }
  if (head === null && rows.length === 0) return { own, sockets: null };
  return { own, sockets: { head: head ?? socketWord(rows.length), rows } };
};
