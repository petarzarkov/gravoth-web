import type { AffixLine, GearItem } from '@gravoth/contracts';
import {
  Box,
  Paper,
  Text,
  Title,
  Tooltip,
  VisuallyHidden,
} from '@mantine/core';
import type { CSSProperties, ReactNode } from 'react';
import { SLOT_NAMES } from '../format.js';
import { splitSockets, type ItemSockets } from '../sockets.js';

/** Decision 332: a line that acts on its item only, marked quietly as the game's card marks it "(local)". */
const LocalMark = () => (
  <Tooltip
    label="Applies to this item"
    withArrow
    events={{ hover: true, focus: true, touch: true }}
  >
    <span className="line-local" tabIndex={0}>
      local
      <VisuallyHidden>: applies to this item</VisuallyHidden>
    </span>
  </Tooltip>
);

/** D2b: the item's sockets, as the game's FULL BUILD shows them: the row, then one line a socket in its gem's colour, an empty one dimmed. */
const Sockets = ({ sockets }: { sockets: ItemSockets }) => (
  <Box className="item-sockets">
    <Text className="item-sockets-head" size="xs" tt="uppercase" lts="0.14em">
      {sockets.head}
    </Text>
    <ul aria-label={sockets.head}>
      {sockets.rows.map((row, index) => (
        <li
          key={index}
          className={`socket socket-${row.content}`}
          {...(row.colour === null
            ? {}
            : { style: { '--socket-color': row.colour } as CSSProperties })}
          {...(row.tier === null ? {} : { title: `Tier ${row.tier} of 5` })}
        >
          <span className="socket-pip" aria-hidden="true" />
          {row.name === null ? (
            row.rest
          ) : row.lines.length === 0 ? (
            <>
              <span className="socket-name">{row.name}</span>
              {': '}
              {row.rest}
            </>
          ) : (
            // A jewel: its name, then each line on a row of its own; the hidden separators keep the text one sentence.
            <>
              <span className="socket-name">{row.name}</span>
              <VisuallyHidden>: </VisuallyHidden>
              {row.lines.map((text, at) => (
                <span key={at} className="socket-line">
                  {at === 0 ? null : <VisuallyHidden>, </VisuallyHidden>}
                  {text}
                </span>
              ))}
            </>
          )}
        </li>
      ))}
    </ul>
  </Box>
);

/** The game's top affix tier (`ItemTuning.TierCount`): a T7 line's tier is drawn in gold, as the game draws it. */
const TOP_TIER = 7;

/** The element a resistance line names, for the game's colour of it (`ItemTooltip.ResistColor`). */
const resistOf = (text: string): string | null => {
  if (!text.includes('Resist')) return null;
  if (text.includes('Fire')) return 'fire';
  if (text.includes('Cold')) return 'cold';
  if (text.includes('Lightning')) return 'lightning';
  if (text.includes('Void') || text.includes('Chaos')) return 'void';
  return null;
};

/** A line's class: its kind, `affix` for a rolled line the game sends without one (it has a tier), else `plain` (the base's numbers). */
const classOf = (line: AffixLine): string => {
  const kind = line.kind ?? (line.tier === undefined ? 'plain' : 'affix');
  const resist = kind === 'plain' ? null : resistOf(line.text);
  return resist === null ? `line-${kind}` : `line-${kind} resist-${resist}`;
};

type Row =
  | { readonly head: string }
  | { readonly line: AffixLine; readonly key: number };

/**
 * The item's own lines in the game's order. When the build names its affixes' kinds, they read as the game's endgame
 * card groups them: "Prefixes n/3", the prefixes, "Suffixes n/3", the suffixes (`/3` on a Rare); otherwise every line
 * stays where it was.
 */
export const rowsOf = (
  lines: readonly AffixLine[],
  rarity: GearItem['rarity'],
): Row[] => {
  const prefixes = lines.filter((line) => line.kind === 'prefix');
  const suffixes = lines.filter((line) => line.kind === 'suffix');
  const indexed = lines.map((line, key) => ({ line, key }));
  if (prefixes.length + suffixes.length === 0) return indexed;
  const affix = (row: { line: AffixLine }) =>
    row.line.kind === 'prefix' || row.line.kind === 'suffix';
  const first = indexed.findIndex(affix);
  const of = (count: number) => (rarity === 'Rare' ? `${count}/3` : `${count}`);
  return [
    ...indexed.slice(0, first),
    ...(prefixes.length === 0
      ? []
      : [{ head: `Prefixes ${of(prefixes.length)}` }]),
    ...indexed.filter((row) => row.line.kind === 'prefix'),
    ...(suffixes.length === 0
      ? []
      : [{ head: `Suffixes ${of(suffixes.length)}` }]),
    ...indexed.filter((row) => row.line.kind === 'suffix'),
    ...indexed.slice(first).filter((row) => !affix(row)),
  ];
};

const Tier = ({ tier }: { tier: number }) => (
  <Text
    span
    size="xs"
    ml={6}
    className={tier >= TOP_TIER ? 'line-tier tier-top' : 'line-tier'}
  >
    T{tier}
  </Text>
);

/**
 * One item of a build's gear, as the game's card lists it: its slot, name, base and item level, its lines (a local one marked), its
 * sockets (D2b) and a corruption. A build from 0.15.4 or earlier names no socket or local line and draws as it always did.
 *
 * With `head` (the build page's inventory) the card takes the game's own look: that head (the icon, the name, the kind line) in place
 * of the slot, name and base, the lines left-aligned in the game's colours, and a corruption said in the head.
 */
export const ItemCard = ({
  item,
  head,
}: {
  item: GearItem;
  head?: ReactNode;
}) => {
  const { own, sockets } = splitSockets(item.lines);
  const game = head !== undefined;
  return (
    <Paper
      className={`item rarity-${item.rarity.toLowerCase()}${game ? ' item-game' : ''}`}
    >
      {game ? (
        head
      ) : (
        <>
          <Text size="xs" c="dimmed" tt="uppercase" lts="0.14em">
            {SLOT_NAMES[item.slot] ?? item.slot}
          </Text>
          <Title order={3} size="h5" className="item-name">
            {item.name}
          </Title>
          {item.rarity === 'Normal' || item.name === item.base ? null : (
            <Text size="sm" className="item-base">
              {item.base}
            </Text>
          )}
        </>
      )}
      <Text size="xs" c="dimmed" mt={6} className="item-meta">
        Item level {item.itemLevel}
        {item.quality === undefined || item.quality === 0
          ? ''
          : ` · Quality ${item.quality}%`}
        {item.sockets === undefined || item.sockets === 0 || sockets !== null
          ? ''
          : ` · ${item.sockets} socket${item.sockets === 1 ? '' : 's'}`}
      </Text>
      {own.length === 0 ? null : (
        <ul className="item-lines">
          {rowsOf(own, item.rarity).map((row) =>
            'head' in row ? (
              <li key={row.head} className="line-head">
                {row.head}
              </li>
            ) : (
              <li key={row.key} className={classOf(row.line)}>
                {row.line.text}
                {row.line.local === true ? (
                  // The mark and the tier wrap together.
                  <span className="line-tags">
                    <LocalMark />
                    {row.line.tier === undefined ? null : (
                      <Tier tier={row.line.tier} />
                    )}
                  </span>
                ) : row.line.tier === undefined ? null : (
                  <Tier tier={row.line.tier} />
                )}
              </li>
            ),
          )}
        </ul>
      )}
      {sockets === null ? null : <Sockets sockets={sockets} />}
      {item.corrupted === true && !game ? (
        <Text size="sm" fw={600} mt="xs" className="item-corrupted">
          Corrupted
        </Text>
      ) : null}
    </Paper>
  );
};
