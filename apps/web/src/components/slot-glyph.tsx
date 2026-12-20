/**
 * A slot's outline, drawn where an item's icon is not known (a base from a newer game than the icon manifest): never a
 * broken image. Stroked in the current colour on a 24 px grid.
 */
const GLYPHS: Readonly<Record<string, string>> = {
  Helm: 'M5 15V11a7 7 0 0 1 14 0v4M5 15h14M9 15v4h6v-4M12 4v4',
  Chest:
    'M8 4 4 7l1.5 5L7 11v9h10v-9l1.5 1L20 7l-4-3c-.7 1.5-2.2 2.5-4 2.5S8.7 5.5 8 4Z',
  Gloves:
    'M7 21v-6L5 10.5 6.5 9 9 12V4.5a1 1 0 0 1 2 0V10V3.5a1 1 0 0 1 2 0V10V4.5a1 1 0 0 1 2 0V11V6.5a1 1 0 0 1 2 0V15l-2 6Z',
  Boots: 'M8 3h6v10l5 3v4H6v-6l2-1Z M6 17h13',
  Belt: 'M2 9h20v6H2Z M9 8h6v8H9Z M12 12h3',
  Amulet: 'M6 3l6 8 6-8 M12 11a4.5 4.5 0 1 0 0.01 0Z',
  Ring: 'M12 9a6 6 0 1 0 0.01 0Z M9.5 6.5 12 3l2.5 3.5',
  MainHand: 'M19 3 9 13l2 2L21 5V3Z M6 14l4 4 M4 20l3-3 M5.5 15.5l3 3',
  OffHand: 'M12 3 4 6v6c0 4.5 3.5 7.5 8 9 4.5-1.5 8-4.5 8-9V6Z M12 3v18',
};

export const SlotGlyph = ({ slot }: { slot: string }) => {
  const kind = slot === 'Ring2' || slot === 'Ring1' ? 'Ring' : slot;
  return (
    <svg
      className="slot-glyph"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={GLYPHS[kind] ?? GLYPHS['Chest']} />
    </svg>
  );
};
