import type { BuildCard, GearItem } from '@gravoth/contracts';
import { avatarBorderOf } from '@gravoth/contracts/constants';
import { Popover, SimpleGrid, Text, Title } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';
import { CLASS_NAMES, SLOT_NAMES } from '../format.js';
import {
  ICONS,
  dollOf,
  iconSrc,
  iconSrcSet,
  type DollSlot,
  type IconManifest,
  type ItemLook,
} from '../item-looks.js';
import { splitSockets } from '../sockets.js';
import { PlayerAvatar } from './avatar.js';
import { Panel } from './bits.js';
import { ItemCard } from './item-card.js';
import { SlotGlyph } from './slot-glyph.js';

/** A socket's pip on a tile, as the game marks every tile's sockets (`SocketPips`): its gem's colour, a jewel's rarity's, or empty. */
const pipColour = (
  row: ReturnType<typeof splitSockets>['sockets'],
  at: number,
): string | null => row?.rows[at]?.colour ?? null;

/**
 * An item's face, the game's tile (`ItemIcon` on `Glass.Rarity`): its icon on its rarity's colour, the "2H" mark in the corner, a pip
 * for each socket. Without an icon for its base, the slot's glyph.
 */
export const ItemFace = ({
  item,
  look,
}: {
  item: GearItem;
  look: ItemLook;
}) => {
  const { sockets } = splitSockets(item.lines);
  const count = sockets?.rows.length ?? item.sockets ?? 0;
  return (
    <span className={`tile-face rarity-${item.rarity.toLowerCase()}`}>
      {look.icon === null ? (
        <SlotGlyph slot={item.slot} />
      ) : (
        <img
          className="tile-icon"
          src={iconSrc(look.icon)}
          srcSet={iconSrcSet(look.icon)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      )}
      {look.twoHanded ? (
        <span className="tile-2h" aria-hidden="true">
          2H
        </span>
      ) : null}
      {count === 0 ? null : (
        <span className="tile-pips" aria-hidden="true">
          {Array.from({ length: count }, (_, at) => {
            const colour = pipColour(sockets, at);
            return (
              <span
                key={at}
                className={
                  colour === null ? 'tile-pip tile-pip-empty' : 'tile-pip'
                }
                {...(colour === null
                  ? {}
                  : { style: { '--pip': colour } as CSSProperties })}
              />
            );
          })}
        </span>
      )}
    </span>
  );
};

/** The game card's head: the tile, the name in its rarity's colour, and the kind line ("Rare Two-Handed Weapon"), a corruption after it. */
const GameHead = ({ item, look }: { item: GearItem; look: ItemLook }) => (
  <div className="item-head">
    <span className="item-head-tile">
      <ItemFace item={item} look={look} />
    </span>
    <div className="item-head-text">
      <Text size="xs" c="dimmed" tt="uppercase" lts="0.14em">
        {SLOT_NAMES[item.slot] ?? item.slot}
      </Text>
      <Title order={3} size="h4" className="item-name">
        {item.name}
      </Title>
      <Text size="sm" className="item-kind">
        {look.kind}
        {item.corrupted === true ? (
          <>
            {' · '}
            <span className="item-corrupted">Corrupted</span>
          </>
        ) : null}
      </Text>
    </div>
  </div>
);

/** Which card is open: shown while the mouse is on its tile (`hover`), or opened by a tap, a click or Enter (`pinned`). */
interface Open {
  readonly slot: string;
  readonly pinned: boolean;
}

/** How long a hover card waits after the mouse leaves before it closes, so the mouse can reach the card. */
const HOVER_GRACE_MS = 140;

const Tile = ({
  entry,
  side,
  narrow,
  open,
  setOpen,
}: {
  entry: DollSlot;
  side: 'left' | 'right';
  narrow: boolean;
  open: Open | null;
  setOpen: (next: Open | null | ((now: Open | null) => Open | null)) => void;
}) => {
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (leaving.current !== null) clearTimeout(leaving.current);
    },
    [],
  );
  const { item, look, slot } = entry;
  if (item === null || look === null)
    return (
      <div
        className={
          entry.blocked ? 'tile tile-empty tile-blocked' : 'tile tile-empty'
        }
        title={
          entry.blocked
            ? 'The main hand is two-handed'
            : `${SLOT_NAMES[slot] ?? slot}: empty`
        }
      >
        <span className="tile-label">
          {entry.blocked ? 'Two-Handed' : (SLOT_NAMES[slot] ?? slot)}
        </span>
      </div>
    );

  const shown = open?.slot === slot;
  const stay = () => {
    if (leaving.current !== null) clearTimeout(leaving.current);
    leaving.current = null;
  };
  const enter = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    stay();
    setOpen((now) => (now?.pinned === true ? now : { slot, pinned: false }));
  };
  const leave = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    stay();
    leaving.current = setTimeout(
      () => setOpen((now) => (now?.slot === slot && !now.pinned ? null : now)),
      HOVER_GRACE_MS,
    );
  };
  return (
    <Popover
      opened={shown}
      onDismiss={() => setOpen((now) => (now?.slot === slot ? null : now))}
      position={
        narrow ? 'bottom' : side === 'left' ? 'right-start' : 'left-start'
      }
      offset={10}
      width="min(360px, calc(100vw - 16px))"
      middlewares={{ flip: true, shift: { padding: 8 } }}
      returnFocus
      zIndex={400}
    >
      <Popover.Target>
        <button
          type="button"
          className={shown ? 'tile tile-open' : 'tile'}
          aria-label={`${SLOT_NAMES[slot] ?? slot}: ${item.name}, ${look.kind}`}
          onPointerEnter={enter}
          onPointerLeave={leave}
          // Mantine's Popover hears Esc inside its card only; the focus stays on the tile.
          onKeyDown={(event) => {
            if (event.key === 'Escape' && shown) {
              event.preventDefault();
              setOpen(null);
            }
          }}
          onClick={() =>
            setOpen((now) =>
              now?.slot === slot && now.pinned ? null : { slot, pinned: true },
            )
          }
        >
          <ItemFace item={item} look={look} />
        </button>
      </Popover.Target>
      <Popover.Dropdown
        className="item-pop"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') stay();
        }}
        onPointerLeave={leave}
      >
        <ItemCard item={item} head={<GameHead item={item} look={look} />} />
      </Popover.Dropdown>
    </Popover>
  );
};

/**
 * The build's gear as the game's inventory shows it (`InventoryPanel`): the paper doll's two columns of tiles either side of
 * the hero (their picture in their border, name, level and title), DPS and EHP under it, and each item's card on hover
 * (a mouse), on a tap (a touch screen: a tap outside closes it) or on Enter (Esc closes it). Every item's full card is also
 * on the page as text, under "Every item's lines", for search and screen readers. A phone keeps the layout, scaled down.
 */
export const Inventory = ({
  build,
  title,
  manifest = ICONS,
}: {
  build: BuildCard;
  title: string | null;
  /** The icon manifest (the generated one; a test gives its own). */
  manifest?: IconManifest;
}) => {
  const narrow = useMediaQuery('(max-width: 36em)') === true;
  const [open, setOpen] = useState<Open | null>(null);
  const { left, right } = dollOf(build.gear, manifest);
  const border = avatarBorderOf(build.extras['border']);
  const column = (side: 'left' | 'right', slots: DollSlot[]) => (
    <div className={`doll-column doll-${side}`}>
      {slots.map((entry) => (
        <Tile
          key={entry.slot}
          entry={entry}
          side={side}
          narrow={narrow}
          open={open}
          setOpen={setOpen}
        />
      ))}
    </div>
  );
  return (
    <Panel title="Gear" className="inventory-card">
      <div className="doll">
        {column('left', left)}
        <div className="doll-hero">
          <PlayerAvatar
            avatar={build.player?.avatar ?? null}
            size={narrow ? 60 : 104}
            {...(border === null ? {} : { border })}
          />
          <Text className="doll-name" fw={700}>
            {build.hero.name}{' '}
            <span className="doll-level">Lv {build.level}</span>
          </Text>
          <Text size="sm" c="dimmed" ta="center">
            {build.ascendancy ?? title ?? CLASS_NAMES[build.hero.class]}
          </Text>
        </div>
        {column('right', right)}
      </div>
      <div className="doll-power num">
        <span>
          DPS <b>{Math.round(build.summary.dps).toLocaleString('en-US')}</b>
        </span>
        <span>
          EHP <b>{Math.round(build.summary.ehp).toLocaleString('en-US')}</b>
        </span>
      </div>
      {build.gear.length === 0 ? null : (
        <details className="raw item-text">
          <summary>Every item's lines</summary>
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm" mt="sm">
            {dollOrder(build.gear, manifest).map((item) => (
              <ItemCard key={item.slot} item={item} />
            ))}
          </SimpleGrid>
        </details>
      )}
    </Panel>
  );
};

/** The gear in the doll's order, left column then right. */
const dollOrder = (
  gear: readonly GearItem[],
  manifest: IconManifest,
): GearItem[] => {
  const { left, right } = dollOf(gear, manifest);
  return [...left, ...right].flatMap((entry) =>
    entry.item === null ? [] : [entry.item],
  );
};
