import {
  createTheme,
  defaultVariantColorsResolver,
  type MantineColorsTuple,
  type VariantColorsResolver,
} from '@mantine/core';

/**
 * The website's Mantine theme, in the game's own palette (Gravoth.Game: Ui.Gold, Ui.Muted, Ui.Panel and
 * LootColors), always dark.
 */
const gold: MantineColorsTuple = [
  '#fff8e6',
  '#ffefc7',
  '#ffe39e',
  '#ffd775',
  '#ffcd5c',
  '#ffc759',
  '#e6ad3f',
  '#c9952f',
  '#a67a22',
  '#805c16',
];

/** Mantine's dark scale: [0] is the text, [7] the page, [6] the cards, [4] the borders. */
const dark: MantineColorsTuple = [
  '#ebe6dc',
  '#c9c3b8',
  '#a8a194',
  '#7a7468',
  '#3a353d',
  '#2a262d',
  '#161418',
  '#0c0a0d',
  '#09080a',
  '#060507',
];

/**
 * A filled gold button is dark gold with light words and a bright gold edge: words on gold are never dark (the game's
 * own rule for its buttons).
 */
const variantColorResolver: VariantColorsResolver = (input) => {
  const colors = defaultVariantColorsResolver(input);
  return input.variant === 'filled' &&
    (input.color === undefined || input.color === 'gold')
    ? {
        ...colors,
        background: '#6b4c12',
        hover: '#80600f',
        color: '#fff8e6',
        border: '1px solid #ffc759',
      }
    : colors;
};

export const theme = createTheme({
  variantColorResolver,
  primaryColor: 'gold',
  primaryShade: 5,
  autoContrast: true,
  colors: { gold, dark },
  fontFamily:
    "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  headings: {
    fontFamily:
      "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif",
    fontWeight: '600',
  },
  defaultRadius: 'md',
  cursorType: 'pointer',
  components: {
    // Named, or a filled button takes Mantine's plain primary colour and not the one above.
    Button: { defaultProps: { color: 'gold' } },
    Card: { defaultProps: { withBorder: true, padding: 'lg', radius: 'md' } },
    Paper: { defaultProps: { radius: 'md' } },
    Badge: { defaultProps: { variant: 'outline', radius: 'xl' } },
  },
});
