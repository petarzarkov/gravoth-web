import { MantineProvider } from '@mantine/core';
import { Suspense, lazy, type ReactNode } from 'react';
import { Empty, Spinner } from './components/bits.js';
import { HeadSync } from './components/head.js';
import { Layout, PageTitle } from './components/layout.js';
import { BoardPage } from './pages/board.js';
import { DeleteAccountPage } from './pages/delete-account.js';
import { BoardsPage } from './pages/home.js';
import { LandingPage } from './pages/landing.js';
import { UpdatesPage } from './pages/updates.js';
import {
  Link,
  Router,
  Routes,
  type RouteDefinition,
  type SiteLocation,
} from './router.js';
import { SessionProvider } from './session.js';
import { siteBoardOf } from './site/boards.js';
import { theme } from './theme.js';

/*
 * The public pages come with the first script, since the build draws them too (prerender.tsx). The pages only a script
 * draws are fetched when they are opened.
 */
const AccountPage = lazy(async () => ({
  default: (await import('./pages/account.js')).AccountPage,
}));
const AdminChatPage = lazy(async () => ({
  default: (await import('./pages/admin-chat.js')).AdminChatPage,
}));
const BuildPage = lazy(async () => ({
  default: (await import('./pages/build.js')).BuildPage,
}));
const FriendsPage = lazy(async () => ({
  default: (await import('./pages/friends.js')).FriendsPage,
}));
const PlayerPage = lazy(async () => ({
  default: (await import('./pages/player.js')).PlayerPage,
}));
const SignInPage = lazy(async () => ({
  default: (await import('./pages/sign-in.js')).SignInPage,
}));

const fetched = (page: ReactNode) => (
  <Suspense fallback={<Spinner />}>{page}</Suspense>
);

const NotFound = () => (
  <>
    <PageTitle title="Not here" />
    <Empty>
      Nothing at this address. <Link to="/">Back to the start</Link>, or to the{' '}
      <Link to="/boards">leaderboards</Link>.
    </Empty>
  </>
);

/** Every address: the public ones (`site/pages.ts`) and the script pages (`SITE_SCRIPT_PAGES`). */
export const ROUTES: readonly RouteDefinition[] = [
  { pattern: '/', render: () => <LandingPage /> },
  { pattern: '/boards', render: () => <BoardsPage /> },
  {
    pattern: '/boards/:key',
    render: ({ key }) =>
      siteBoardOf(key ?? '') === undefined ? (
        <NotFound />
      ) : (
        <BoardPage key={key} boardKey={key ?? ''} />
      ),
  },
  { pattern: '/updates', render: () => <UpdatesPage /> },
  { pattern: '/delete-account', render: () => <DeleteAccountPage /> },
  {
    pattern: '/builds/:id',
    render: ({ id }) => fetched(<BuildPage key={id} id={id ?? ''} />),
  },
  {
    pattern: '/players/:userId',
    render: ({ userId }) =>
      fetched(<PlayerPage key={userId} userId={userId ?? ''} />),
  },
  { pattern: '/sign-in', render: () => fetched(<SignInPage />) },
  { pattern: '/account', render: () => fetched(<AccountPage />) },
  { pattern: '/friends', render: () => fetched(<FriendsPage />) },
  // Decision 228: moderation, for the admin role only (anyone else finds no page).
  { pattern: '/admin/chat', render: () => fetched(<AdminChatPage />) },
];

/** The whole site at one address: in the browser the address bar's, in the build the page being written (`at`). */
export const App = ({ at }: { at?: SiteLocation }) => (
  <MantineProvider theme={theme} forceColorScheme="dark">
    <Router {...(at === undefined ? {} : { at })}>
      <HeadSync />
      <SessionProvider>
        <Layout>
          <Routes routes={ROUTES} fallback={<NotFound />} />
        </Layout>
      </SessionProvider>
    </Router>
  </MantineProvider>
);
