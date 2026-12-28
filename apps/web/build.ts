/**
 * `bun run build`: the website into `dist/`.
 *
 * - Every public page (`src/site/pages.ts`) is written as real HTML: its text, its headings and links, and its own
 *   head (title, description, canonical link, preview, structured data). The app takes that HTML over in the browser
 *   (`src/main.tsx`). `/boards` is `boards.html`, which Cloudflare Pages serves without the ending.
 * - `app.html` is the empty page for the ones only a script can draw (`SITE_SCRIPT_PAGES`: sign-in, an account, one
 *   hero's build), and `404.html` answers any address the site does not have, with a real 404.
 * - `sitemap.xml` and `robots.txt` come from the same list of pages.
 * - Every script and style is named by its content hash, so it can be cached forever; a page is always fetched fresh.
 * - `public/` (the pictures, the icons, the privacy policy at /privacy/, the terms of service at /terms/) is copied as
 *   is, but for the head tags the two pages get.
 * - With `GRAVOTH_API_BASE` set (the Cloudflare Pages build, CI's `site` job:
 *   https://gravoth-api.petarzarkov.com), the site calls the API there and gets
 *   a `_headers` file for Pages: the content security policy (scripts and styles
 *   from the site only, calls to the site and the API only, images from the site
 *   and the players' Google and Discord photos), the other security
 *   headers and the asset cache; and a `_redirects` file, which hands the script pages to `app.html`. Without it the
 *   site calls its own origin: the API serves that build itself (`WEB_ROOT`).
 */
import {
  AVATAR_IMAGE_SOURCES,
  HARDCORE_PREFIX,
} from '@gravoth/contracts/constants';
import { SITE_ORIGIN, SITE_SCRIPT_PAGES } from '@gravoth/contracts/site';
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname } from 'node:path';
import { renderPage } from './src/prerender.js';
import { SITE_BOARDS } from './src/site/boards.js';
import { headOf, plainHead } from './src/site/head.js';
import {
  APP_PAGES,
  FOLDER_PAGES,
  NOT_FOUND_PAGE,
  SITE_PAGES,
  absolute,
} from './src/site/pages.js';

const outdir = Bun.env['GRAVOTH_WEB_OUT'] ?? `${import.meta.dir}/dist`;
const apiBase = (Bun.env['GRAVOTH_API_BASE'] ?? '').replace(/\/+$/, '');
if (apiBase !== '' && URL.parse(apiBase)?.origin !== apiBase) {
  console.error(
    `GRAVOTH_API_BASE must be an origin (https://host), not ${apiBase}`,
  );
  process.exit(1);
}
await rm(outdir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [`${import.meta.dir}/src/index.html`],
  outdir,
  minify: true,
  splitting: true,
  sourcemap: 'linked',
  target: 'browser',
  // Absolute asset URLs: the page is served at nested paths (/boards/pit_floor).
  publicPath: '/',
  naming: {
    entry: '[dir]/[name].[ext]',
    chunk: 'assets/[name]-[hash].[ext]',
    asset: 'assets/[name]-[hash].[ext]',
  },
  define: {
    'process.env.NODE_ENV': '"production"',
    __GRAVOTH_API_BASE__: JSON.stringify(apiBase),
  },
});

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

/** The text of every output of one kind. */
const textOf = async (ending: string): Promise<string> =>
  (
    await Promise.all(
      result.outputs
        .filter((output) => output.path.endsWith(ending))
        .map((output) => output.text()),
    )
  ).join('\n');

// src/mantine-styles.ts lists Mantine's sheets one by one: every Mantine class the script can set has its rule here.
const mantine = await Bun.file(
  Bun.resolveSync('@mantine/core/styles.css', import.meta.dir),
).text();
const styles = await textOf('.css');
const unstyled = [
  ...new Set((await textOf('.js')).match(/\bm_[0-9a-f]{6,8}\b/g)),
].filter((name) => mantine.includes(`.${name}`) && !styles.includes(name));
if (unstyled.length > 0)
  fail(
    `src/mantine-styles.ts misses the sheets of these Mantine classes: ${unstyled.join(' ')}`,
  );

await cp(`${import.meta.dir}/public`, outdir, { recursive: true });

const template = await Bun.file(`${outdir}/index.html`).text();
const ROOT = '<div id="root"></div>';
const TITLE = '<title>Gravoth</title>';
if (!template.includes(ROOT) || !template.includes(TITLE))
  fail('src/index.html lost its #root or its <title>');

/** The template with one page's head and body. Functions, so a `$&` in a text stays itself. */
const pageHtml = (head: readonly string[], root: string): string =>
  template
    .replace(/\s*<!--[\s\S]*?-->/g, '')
    .replace(TITLE, () => head.join('\n    '))
    .replace(ROOT, () => root);

const write = async (file: string, text: string) => {
  await mkdir(dirname(`${outdir}/${file}`), { recursive: true });
  await Bun.write(`${outdir}/${file}`, text);
};

const rootOf = (name: string, html: string) =>
  `<div id="root" data-page="${name}">${html}</div>`;

for (const page of APP_PAGES) {
  await write(
    page.path === '/' ? 'index.html' : `${page.path.slice(1)}.html`,
    pageHtml(headOf(page), rootOf(page.path, renderPage(page.path))),
  );
}

// The policy and the terms are self-contained: their own title and description give way to the page table's.
for (const page of FOLDER_PAGES) {
  const file = `${page.path.slice(1)}index.html`;
  const html = await Bun.file(`${outdir}/${file}`).text();
  const cut = html
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta\s+name="description"[\s\S]*?\/>/, '');
  await write(
    file,
    cut.replace('</head>', () => `  ${headOf(page).join('\n    ')}\n  </head>`),
  );
}

await write(
  'app.html',
  pageHtml(
    plainHead(
      'Gravoth',
      'Gravoth, a dark-fantasy action RPG for Android: the leaderboards and the builds of its heroes.',
    ),
    ROOT,
  ),
);
await write(
  '404.html',
  pageHtml(
    plainHead('Not here · Gravoth', 'There is no page at this address.'),
    rootOf(NOT_FOUND_PAGE, renderPage(`/${NOT_FOUND_PAGE}`)),
  ),
);

const xml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
await write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITE_PAGES.map(
  (page) =>
    `  <url><loc>${xml(absolute(page.path))}</loc>${page.changed === undefined ? '' : `<lastmod>${page.changed}</lastmod>`}</url>`,
).join('\n')}
</urlset>
`,
);
// Cloudflare writes its own lines above these (its "managed robots.txt": search allowed, AI training not).
await write(
  'robots.txt',
  `User-agent: *
Allow: /

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`,
);

if (apiBase !== '') {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    // Mantine writes its theme as a <style> element and sets element styles.
    "style-src 'self' 'unsafe-inline'",
    // A player's linked Google or Discord photo.
    `img-src 'self' data: ${AVATAR_IMAGE_SOURCES.join(' ')}`,
    `connect-src 'self' ${apiBase}`,
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');
  // The privacy policy and the terms are self-contained pages with their own inline styles.
  const folderPage =
    "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'";
  await write(
    '_headers',
    `/*
  Content-Security-Policy: ${policy}
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Cross-Origin-Opener-Policy: same-origin

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/img/*
  Cache-Control: public, max-age=604800

/privacy/*
  ! Content-Security-Policy
  Content-Security-Policy: ${folderPage}

/terms/*
  ! Content-Security-Policy
  Content-Security-Policy: ${folderPage}

https://:project.pages.dev/*
  X-Robots-Tag: noindex

https://:version.:project.pages.dev/*
  X-Robots-Tag: noindex
`,
  );
  // An address with a colon part is a splat for Pages; 200 keeps the address and serves the empty page.
  await write(
    '_redirects',
    [
      ...SITE_BOARDS.map(
        ({ gameKey }) =>
          `/boards/${HARDCORE_PREFIX}${gameKey} /boards/${gameKey}?hardcore=true 301`,
      ),
      ...SITE_SCRIPT_PAGES.flatMap((page) => [
        `${page} /app 200`,
        `${page}/ /app 200`,
      ]),
      '',
    ].join('\n'),
  );
}

for (const output of result.outputs) {
  if (output.path.endsWith('.map')) continue;
  const kb = (output.size / 1024).toFixed(1);
  console.log(`${output.path.slice(outdir.length + 1).padEnd(48)} ${kb} KB`);
}
console.log(`${SITE_PAGES.length} public pages, app.html, 404.html, sitemap`);
console.log(
  apiBase === ''
    ? 'api: same origin'
    : `api: ${apiBase} (with _headers and _redirects for Cloudflare Pages)`,
);
