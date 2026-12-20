import type { GearItem } from '@gravoth/contracts';
import {
  Box,
  Paper,
  Text,
  Title,
  Tooltip,
  VisuallyHidden,
} from '@mantine/core';
import type { CSSProperties } from 'react';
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

/**
 * One item of a build's gear, as the game's card lists it: its slot, name, base and item level, its lines (a local one marked), its
 * sockets (D2b) and a corruption. A build from 0.15.4 or earlier names no socket or local line and draws as it always did.
 */
export const ItemCard = ({ item }: { item: GearItem }) => {
  const { own, sockets } = splitSockets(item.lines);
  return (
    <Paper className={`item rarity-${item.rarity.toLowerCase()}`}>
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
      <Text size="xs" c="dimmed" mt={6}>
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
          {own.map((line, index) => (
            <li key={index} className={`line-${line.kind ?? 'plain'}`}>
              {line.text}
              {line.local === true ? (
                // The mark and the tier wrap together.
                <span className="line-tags">
                  <LocalMark />
                  {line.tier === undefined ? null : (
                    <Text span size="xs" c="dimmed" ml={6}>
                      T{line.tier}
                    </Text>
                  )}
                </span>
              ) : line.tier === undefined ? null : (
                <Text span size="xs" c="dimmed" ml={6}>
                  T{line.tier}
                </Text>
              )}
            </li>
          ))}
        </ul>
      )}
      {sockets === null ? null : <Sockets sockets={sockets} />}
      {item.corrupted === true ? (
        <Text size="sm" fw={600} mt="xs" className="item-corrupted">
          Corrupted
        </Text>
      ) : null}
    </Paper>
  );
};
