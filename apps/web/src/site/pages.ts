import { SITE_ORIGIN } from '@gravoth/contracts/site';
import { UPDATES } from '../content/updates.js';
import { SITE_BOARDS, aboutBoard } from './boards.js';

/**
 * Every public page of the site: its address, and what its head says. The build writes each one as real HTML with
 * these tags (`build.ts`), the sitemap lists them, and the app keeps the tab's title and the canonical link right when
 * a visitor moves from page to page (`components/head.tsx`).
 */
export interface SitePage {
  /** The address, no slash at its end but for the folder pages (`/privacy/`), which Google Play links to with one. */
  readonly path: string;
  /** Under about 60 characters, or a search result cuts it. */
  readonly title: string;
  /** Under about 160 characters, for the same reason. */
  readonly description: string;
  /** The pages above it, from the start page down, and its own short name last. The start page has none. */
  readonly crumbs?: readonly Crumb[];
  /** The day its text last changed, when that is known (the sitemap's `lastmod`). */
  readonly changed?: string;
}

export interface Crumb {
  readonly name: string;
  readonly path: string;
}

export const HOME_CRUMB: Crumb = { name: 'Gravoth', path: '/' };
const BOARDS_CRUMB: Crumb = { name: 'Leaderboards', path: '/boards' };

const newest = UPDATES[0];

/** The pages the app draws (React, `app.tsx`). */
export const APP_PAGES: readonly SitePage[] = [
  {
    path: '/',
    title: 'Gravoth: a dark-fantasy action RPG for Android',
    description:
      'Gravoth is a free dark-fantasy action RPG for Android phones: five acts, seven fighting styles, loot to forge and a deep endgame. Plays offline, no ads.',
    ...(newest === undefined ? {} : { changed: newest.date }),
  },
  {
    path: '/boards',
    title: 'Leaderboards · Gravoth',
    description:
      "Gravoth's leaderboards: the highest Ruin, the most Marks and the fastest boss kills, normal and hardcore, each with the hero's whole build and gear.",
    crumbs: [HOME_CRUMB, BOARDS_CRUMB],
  },
  ...SITE_BOARDS.map(({ board, season, gameKey }): SitePage => ({
    path: `/boards/${gameKey}`,
    title: `${board.title}${season === 0 ? '' : `, season ${season}`} · Gravoth leaderboards`,
    description: aboutBoard(board.key),
    crumbs: [
      HOME_CRUMB,
      BOARDS_CRUMB,
      { name: board.title, path: `/boards/${gameKey}` },
    ],
  })),
  {
    path: '/updates',
    title: "Updates: what's new in Gravoth",
    description: `Every update of Gravoth, the action RPG for Android, newest first${newest === undefined ? '' : `: version ${newest.version}${newest.name === undefined ? '' : `, ${newest.name}`}`}, and all the ones before it.`,
    crumbs: [HOME_CRUMB, { name: 'Updates', path: '/updates' }],
    ...(newest === undefined ? {} : { changed: newest.date }),
  },
  {
    path: '/delete-account',
    title: 'Delete your account · Gravoth',
    description:
      'How to delete a Gravoth Online account and everything kept for it: heroes, builds, records, cloud save, friends and chat.',
    crumbs: [
      HOME_CRUMB,
      { name: 'Delete your account', path: '/delete-account' },
    ],
  },
];

/** The self-contained pages of `public/`: the build adds their head tags, their text is their own. */
export const FOLDER_PAGES: readonly SitePage[] = [
  {
    path: '/privacy/',
    title: 'Privacy policy · Gravoth',
    description:
      'What the Android game Gravoth, Gravoth Online and this website collect, what they do not, and how to have it deleted.',
    crumbs: [HOME_CRUMB, { name: 'Privacy policy', path: '/privacy/' }],
  },
  {
    path: '/terms/',
    title: 'Terms of service · Gravoth',
    description:
      'The terms of service of Gravoth, the action RPG for Android, and of Gravoth Online.',
    crumbs: [HOME_CRUMB, { name: 'Terms of service', path: '/terms/' }],
  },
];

export const SITE_PAGES: readonly SitePage[] = [...APP_PAGES, ...FOLDER_PAGES];

const byPath = new Map(SITE_PAGES.map((page) => [page.path, page]));

/** An address as the table has it: `/boards/` is `/boards`, while `/privacy` is the folder page. */
export const pageOf = (pathname: string): SitePage | undefined =>
  byPath.get(pathname) ??
  byPath.get(pathname.replace(/(.)\/$/, '$1')) ??
  byPath.get(`${pathname}/`);

/** What `404.html` says it is (its root's `data-page`), since it is served at every address the site does not have. */
export const NOT_FOUND_PAGE = '404';

export const absolute = (path: string): string => `${SITE_ORIGIN}${path}`;
