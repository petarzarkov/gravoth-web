import { PLAY_URL } from '../links.js';
import { HOME_CRUMB, absolute, type SitePage } from './pages.js';

/** The link preview's picture (scripts/site-pictures.py), 1200x630. */
const SHARE = {
  path: '/img/share.jpg',
  width: 1200,
  height: 630,
  alt: 'Gravoth, a dark-fantasy action RPG for Android: a hero faces the Bound Dragon',
} as const;

const SITE_NAME = 'Gravoth';

const escape = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const meta = (key: 'name' | 'property', name: string, content: string) =>
  `<meta ${key}="${name}" content="${escape(content)}" />`;

/** The icons at addresses that never change (no hash), as search engines want them, and the web manifest. */
export const ICON_TAGS: readonly string[] = [
  '<link rel="icon" href="/favicon.ico" sizes="48x48" />',
  '<link rel="icon" href="/favicon.svg" sizes="any" type="image/svg+xml" />',
  '<link rel="icon" href="/icon-96.png" sizes="96x96" type="image/png" />',
  '<link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<link rel="manifest" href="/site.webmanifest" />',
  '<meta name="theme-color" content="#0c0a0d" />',
];

/** A JSON-LD block. `<` is escaped, so no text in it can end the element. */
const jsonLd = (data: object): string =>
  `<script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;

/**
 * What the start page says of the game to a search engine. Only what the store listing says: no rating, no player
 * number.
 */
const gameData = (page: SitePage): object => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': absolute('/#site'),
      name: SITE_NAME,
      url: absolute('/'),
      inLanguage: 'en',
    },
    {
      '@type': ['VideoGame', 'MobileApplication'],
      '@id': absolute('/#game'),
      name: SITE_NAME,
      url: absolute('/'),
      description: page.description,
      image: absolute(SHARE.path),
      screenshot: [
        absolute('/img/shots/bound-dragon-1600.webp'),
        absolute('/img/shots/storm-and-frost-1600.webp'),
        absolute('/img/shots/kriso-gravelord-1600.webp'),
      ],
      genre: ['Action RPG', 'Dark fantasy'],
      gamePlatform: 'Android',
      operatingSystem: 'Android 8.0 or later',
      applicationCategory: 'GameApplication',
      playMode: 'SinglePlayer',
      inLanguage: 'en',
      ...(page.changed === undefined ? {} : { dateModified: page.changed }),
      installUrl: PLAY_URL,
      sameAs: [PLAY_URL],
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'EUR',
        availability: 'https://schema.org/InStock',
        url: PLAY_URL,
      },
    },
  ],
});

const crumbData = (page: SitePage): object => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: (page.crumbs ?? [HOME_CRUMB]).map((crumb, at) => ({
    '@type': 'ListItem',
    position: at + 1,
    name: crumb.name,
    item: absolute(crumb.path),
  })),
});

/** The head of one public page: title, description, canonical, link preview, icons and structured data. */
export const headOf = (page: SitePage): string[] => {
  const url = absolute(page.path);
  return [
    `<title>${escape(page.title)}</title>`,
    meta('name', 'description', page.description),
    `<link rel="canonical" href="${escape(url)}" />`,
    meta('name', 'robots', 'index, follow, max-image-preview:large'),
    ...ICON_TAGS,
    ...shareTags(page.title, page.description, url),
    jsonLd(page.path === '/' ? gameData(page) : crumbData(page)),
  ];
};

const shareTags = (title: string, description: string, url?: string) => [
  meta('property', 'og:site_name', SITE_NAME),
  meta('property', 'og:type', 'website'),
  meta('property', 'og:locale', 'en_GB'),
  meta('property', 'og:title', title),
  meta('property', 'og:description', description),
  ...(url === undefined ? [] : [meta('property', 'og:url', url)]),
  meta('property', 'og:image', absolute(SHARE.path)),
  meta('property', 'og:image:type', 'image/jpeg'),
  meta('property', 'og:image:width', String(SHARE.width)),
  meta('property', 'og:image:height', String(SHARE.height)),
  meta('property', 'og:image:alt', SHARE.alt),
  meta('name', 'twitter:card', 'summary_large_image'),
  meta('name', 'twitter:title', title),
  meta('name', 'twitter:description', description),
  meta('name', 'twitter:image', absolute(SHARE.path)),
  meta('name', 'twitter:image:alt', SHARE.alt),
];

/**
 * The head of the pages a script draws (one hero's build, a player, sign-in, the account) and of the 404 page: a link
 * to one still has a preview, and no search engine lists it.
 */
export const plainHead = (title: string, description: string): string[] => [
  `<title>${escape(title)}</title>`,
  meta('name', 'description', description),
  meta('name', 'robots', 'noindex'),
  ...ICON_TAGS,
  ...shareTags(title, description),
];
