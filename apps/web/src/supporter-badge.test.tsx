import { describe, expect, test } from 'bun:test';
import { SUPPORTER_BADGE_LABEL } from '@gravoth/contracts/constants';
import { MantineProvider } from '@mantine/core';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SupporterBadge, SupporterMark } from './components/bits.js';
import { theme } from './theme.js';

const render = (node: ReactNode): string =>
  renderToStaticMarkup(<MantineProvider theme={theme}>{node}</MantineProvider>);

/** The Lantern-bearer's badge (the supporter subscription): a lantern beside a supporter's name, its words for everyone. */
describe('the supporter badge', () => {
  test('is a lantern named "Lantern-bearer, a Gravoth supporter"', () => {
    expect(SUPPORTER_BADGE_LABEL).toBe('Lantern-bearer, a Gravoth supporter');
    const html = render(<SupporterBadge />);
    expect(html).toContain('class="supporter-badge"');
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${SUPPORTER_BADGE_LABEL}"`);
    expect(html).toContain('<svg');
    expect(html).toContain('width="14"');
  });

  test('takes the size it is given', () => {
    expect(render(<SupporterBadge size={22} />)).toContain('width="22"');
  });

  test('shows only for a supporter: the flag is absent for everyone else', () => {
    expect(render(<SupporterMark supporter />)).toContain(
      SUPPORTER_BADGE_LABEL,
    );
    for (const supporter of [undefined, false])
      expect(render(<SupporterMark supporter={supporter} />)).not.toContain(
        'supporter-badge',
      );
  });
});
