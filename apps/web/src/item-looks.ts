import type { GearItem, ItemSlot } from '@gravoth/contracts';
import generated from './item-icons.json' with { type: 'json' };
import { SLOT_NAMES } from './format.js';

/**
 * How the build page's inventory draws an item, from what the build names: its icon (the game's own, baked from the
 * base's model: `public/img/items`, `item-icons.json`, both written by `scripts/item-icons.py` from the game's Core),
 * whether it is two-handed (the "2H" mark, the off hand's Two-Handed tile) and the card's kind line ("Rare Two-Handed
 * Weapon", "Unique Basalt Helm"). A base the manifest does not know (a newer game's) draws its slot's glyph.
 */
export interface IconManifest {
  readonly bases: Readonly<
    Record<
      string,
      {
        readonly kind?: string;
        readonly icon?: string;
        readonly twoHanded?: boolean;
      }
    >
  >;
  /** A unique's own icon by its name; a unique without one wears its base's. */
  readonly uniques: Readonly<Record<string, string>>;
}

export const ICONS: IconManifest = generated;

export interface ItemLook {
  /** The icon's file name under `/img/items/`, or null for the slot's glyph. */
  readonly icon: string | null;
  readonly twoHanded: boolean;
  /** The card's line under the name, as the game's `ItemText.KindLine`. */
  readonly kind: string;
}

/** What a slot is called on a card when the base is unknown ("Rare Ring"). */
const slotKind = (slot: string): string =>
  slot === 'MainHand'
    ? 'Weapon'
    : slot === 'OffHand'
      ? 'Off Hand'
      : (SLOT_NAMES[slot] ?? slot);

export const lookOf = (
  item: Pick<GearItem, 'name' | 'base' | 'rarity' | 'slot'>,
  manifest: IconManifest = ICONS,
): ItemLook => {
  const base = manifest.bases[item.base];
  const own =
    item.rarity === 'Unique' ? manifest.uniques[item.name] : undefined;
  return {
    icon: own ?? base?.icon ?? null,
    twoHanded: base?.twoHanded === true,
    kind:
      item.rarity === 'Unique'
        ? `Unique ${item.base}`
        : `${item.rarity} ${base?.kind ?? slotKind(item.slot)}`,
  };
};

export const iconSrc = (icon: string): string => `/img/items/${icon}.webp`;
export const iconSrcSet = (icon: string): string =>
  `/img/items/${icon}.webp 1x, /img/items/${icon}@2x.webp 2x`;

/** The game's paper doll (`InventoryPanel.LeftColumn`, `RightColumn`): top to bottom, either side of the hero. */
export const LEFT_COLUMN = [
  'Helm',
  'Chest',
  'Gloves',
  'Belt',
  'MainHand',
] as const satisfies readonly ItemSlot[];
export const RIGHT_COLUMN = [
  'Amulet',
  'Ring1',
  'Ring2',
  'Boots',
  'OffHand',
] as const satisfies readonly ItemSlot[];

export interface DollSlot {
  readonly slot: ItemSlot;
  readonly item: GearItem | null;
  readonly look: ItemLook | null;
  /** An empty off hand while the main hand is two-handed: the game's greyed "Two-Handed" tile. */
  readonly blocked: boolean;
}

/** The doll's two columns, each slot with what is worn there. */
export const dollOf = (
  gear: readonly GearItem[],
  manifest: IconManifest = ICONS,
): { left: DollSlot[]; right: DollSlot[] } => {
  const worn = new Map(gear.map((item) => [item.slot, item]));
  const main = worn.get('MainHand');
  const twoHanded = main !== undefined && lookOf(main, manifest).twoHanded;
  const slotOf = (slot: ItemSlot): DollSlot => {
    const item = worn.get(slot) ?? null;
    return {
      slot,
      item,
      look: item === null ? null : lookOf(item, manifest),
      blocked: item === null && slot === 'OffHand' && twoHanded,
    };
  };
  return { left: LEFT_COLUMN.map(slotOf), right: RIGHT_COLUMN.map(slotOf) };
};
