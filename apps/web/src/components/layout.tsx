import {
  Anchor,
  AppShell,
  Button,
  Container,
  Group,
  Text,
  Title,
} from '@mantine/core';
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../api.js';
import { DISCORD_URL, PLAY_URL } from '../links.js';
import { Link, useNavigation } from '../router.js';
import { isGuest, useSession } from '../session.js';
import { pageOf } from '../site/pages.js';
import { PlayerAvatar } from './avatar.js';

/** Boards stays lit on a board and a build card, which are its pages. */
const sectionOf = (pathname: string): string =>
  pathname === '/boards' ||
  pathname.startsWith('/boards/') ||
  pathname.startsWith('/builds/')
    ? '/boards'
    : pathname;

const NavLink = ({
  to,
  children,
  label,
  className,
}: {
  to: string;
  children: ReactNode;
  label?: string;
  className?: string;
}) => {
  const { location } = useNavigation();
  const active =
    to === '/boards'
      ? sectionOf(location.pathname) === '/boards'
      : location.pathname.startsWith(to);
  return (
    <Button
      component={Link}
      to={to}
      size="compact-md"
      radius="xl"
      variant={active ? 'filled' : 'subtle'}
      color={active ? 'gold' : 'gray'}
      className={['nav-link', active ? 'active' : '', className ?? '']
        .filter((name) => name !== '')
        .join(' ')}
      aria-current={active ? 'page' : undefined}
      aria-label={label}
    >
      {children}
    </Button>
  );
};

/** The signed-in player in the bar: their picture, and their name from `sm` up. */
const AccountLink = () => {
  const { profile } = useSession();
  if (profile === null) return <NavLink to="/account">Account</NavLink>;
  return (
    <NavLink to="/account" label={`Account: ${profile.displayName}`}>
      <Group gap={8} wrap="nowrap" className="account-link">
        <PlayerAvatar avatar={profile.avatar} size={24} />
        <Text span inherit visibleFrom="sm" maw={140} truncate>
          {profile.displayName}
        </Text>
      </Group>
    </NavLink>
  );
};

/** What the bar of a phone has no room for, one tap away. The browser's own popover, so it opens without a script too. */
const MENU_ID = 'site-menu';

const MenuButton = () => (
  <button
    type="button"
    className="menu-button narrow-only"
    popoverTarget={MENU_ID}
    aria-label="Menu"
  >
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <path
        d="M3 6h16M3 11h16M3 16h16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  </button>
);

const Menu = ({ friends }: { friends: boolean }) => {
  const { location } = useNavigation();
  const pages = [
    ['/database', 'Game database'],
    ['/updates', 'Updates'],
    ...(friends ? [['/friends', 'Friends'] as const] : []),
  ] as const;
  return (
    <nav
      id={MENU_ID}
      popover="auto"
      className="site-menu"
      aria-label="More pages"
      // A link here changes the page without loading it, so the menu closes itself.
      onClick={(event) => event.currentTarget.hidePopover()}
    >
      {pages.map(([to, name]) => (
        <Link
          key={to}
          to={to}
          aria-current={location.pathname.startsWith(to) ? 'page' : undefined}
        >
          {name}
        </Link>
      ))}
    </nav>
  );
};

/**
 * The site's frame. `still` is a page no script takes over (the game database): it cannot know who is signed in, so it
 * links the account page, which sends a signed-out visitor to sign in.
 */
export const Layout = ({
  children,
  still = false,
}: {
  children: ReactNode;
  still?: boolean;
}) => {
  const { session } = useSession();
  const [version, setVersion] = useState<string | null>(null);
  const friends =
    session !== null && session !== undefined && !isGuest(session);

  useEffect(() => {
    api
      .meta()
      .then((meta) => setVersion(`${meta.version} · ${meta.commit}`))
      .catch(() => setVersion(null));
  }, []);

  return (
    <AppShell header={{ height: 60 }} padding={0}>
      <a href="#content" className="skip-link">
        Skip to the page
      </a>
      <AppShell.Header
        style={{
          background: 'rgba(12, 10, 13, 0.86)',
          backdropFilter: 'blur(8px)',
          borderColor: 'var(--edge)',
        }}
      >
        <Container size="lg" h="100%">
          <Group h="100%" justify="space-between" wrap="nowrap">
            <Link to="/" className="brand" aria-label="Gravoth, home">
              <span className="brand-mark" aria-hidden="true" />
              <span className="brand-name">Gravoth</span>
            </Link>
            <Group gap={4} wrap="nowrap" component="nav" aria-label="Main">
              <NavLink to="/boards">Boards</NavLink>
              <NavLink to="/database" className="wide-only">
                Database
              </NavLink>
              <NavLink to="/updates" className="wide-only">
                Updates
              </NavLink>
              {friends ? (
                <NavLink to="/friends" className="wide-only friends-link">
                  Friends
                </NavLink>
              ) : null}
              {still ? (
                <NavLink to="/account">Account</NavLink>
              ) : session === undefined ? null : session === null ? (
                <NavLink to="/sign-in">Sign in</NavLink>
              ) : (
                <AccountLink />
              )}
              <MenuButton />
            </Group>
          </Group>
        </Container>
      </AppShell.Header>
      <Menu friends={friends} />
      <AppShell.Main component="div">
        <Container
          size="lg"
          py="xl"
          component="main"
          id="content"
          tabIndex={-1}
        >
          {children}
        </Container>
        <Container size="lg" pb="xl" component="footer">
          <Group
            gap="md"
            justify="center"
            pt="lg"
            style={{ borderTop: '1px solid var(--edge)' }}
          >
            <Text size="sm" c="dimmed">
              Gravoth is made by one independent developer
            </Text>
            <Anchor size="sm" c="dimmed" component={Link} to="/boards">
              Leaderboards
            </Anchor>
            <Anchor size="sm" c="dimmed" component={Link} to="/database">
              Game database
            </Anchor>
            <Anchor size="sm" c="dimmed" component={Link} to="/updates">
              Updates
            </Anchor>
            <Anchor size="sm" c="dimmed" href={PLAY_URL}>
              Google Play
            </Anchor>
            <Anchor size="sm" c="dimmed" href={DISCORD_URL}>
              Discord
            </Anchor>
            <Anchor size="sm" c="dimmed" href="/privacy/">
              Privacy policy
            </Anchor>
            <Anchor size="sm" c="dimmed" href="/terms/">
              Terms of service
            </Anchor>
            <Anchor size="sm" c="dimmed" component={Link} to="/delete-account">
              Delete your account
            </Anchor>
            {version === null ? null : (
              <Text size="xs" c="dimmed">
                server {version}
              </Text>
            )}
          </Group>
        </Container>
      </AppShell.Main>
    </AppShell>
  );
};

/** The page's heading, and the browser tab's title. */
export const PageTitle = ({
  title,
  mark,
  sub,
  children,
}: {
  title: string;
  /** Beside the title, outside the heading (the supporter's lantern on a player page). */
  mark?: ReactNode;
  sub?: ReactNode;
  children?: ReactNode;
}) => {
  const { location } = useNavigation();
  // A public page's own title as the build wrote it; with a query (a hardcore board) or on a script page, the heading.
  const own =
    location.search === '' ? pageOf(location.pathname)?.title : undefined;
  useEffect(() => {
    document.title = own ?? `${title} · Gravoth`;
  }, [own, title]);
  return (
    <Group justify="space-between" align="flex-end" mb="lg" gap="md">
      <div>
        {mark === undefined || mark === null ? (
          <Title order={1}>{title}</Title>
        ) : (
          <Group gap={10} wrap="nowrap" className="page-title-marked">
            <Title order={1}>{title}</Title>
            {mark}
          </Group>
        )}
        {sub === undefined ? null : (
          <Text
            c="dimmed"
            mt={6}
            maw="62ch"
            component="div"
            className="page-sub"
          >
            {sub}
          </Text>
        )}
      </div>
      {children}
    </Group>
  );
};
