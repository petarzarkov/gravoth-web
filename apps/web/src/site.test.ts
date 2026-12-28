import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  SITE_ORIGIN,
  SITE_SCRIPT_PAGES,
  isScriptPage,
} from '@gravoth/contracts/site';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROUTES } from './app.js';
import { NEWEST, UPDATES } from './content/updates.js';
import { matchPath } from './router.js';
import { DATABASE_PAGES } from './site/database.js';
import { APP_PAGES, SITE_PAGES, pageOf } from './site/pages.js';

/** The Cloudflare Pages build, made once into a folder of its own. */
let dist = '';
const file = (name: string) => Bun.file(join(dist, name)).text();
const htmlOf = (path: string) =>
  file(
    path === '/'
      ? 'index.html'
      : path.endsWith('/')
        ? `${path.slice(1)}index.html`
        : `${path.slice(1)}.html`,
  );
const attribute = (html: string, pattern: RegExp) => pattern.exec(html)?.[1];

beforeAll(async () => {
  dist = mkdtempSync(join(tmpdir(), 'gravoth-pages-'));
  const build = Bun.spawn(['bun', 'build.ts'], {
    cwd: join(import.meta.dir, '..'),
    env: {
      ...Bun.env,
      // The tests' own NODE_ENV would build React for development.
      NODE_ENV: 'production',
      GRAVOTH_API_BASE: 'https://api.example.test',
      GRAVOTH_WEB_OUT: dist,
    },
    stdout: 'ignore',
    stderr: 'pipe',
  });
  if ((await build.exited) !== 0)
    throw new Error(await new Response(build.stderr).text());
}, 60_000);

afterAll(() => rmSync(dist, { recursive: true, force: true }));

describe('the table of pages', () => {
  test('every address the app has is a public page or a script page, never both', () => {
    for (const { pattern } of ROUTES) {
      const isPublic = APP_PAGES.some(
        (page) => matchPath(pattern, page.path) !== null,
      );
      const isScript = (SITE_SCRIPT_PAGES as readonly string[]).includes(
        pattern,
      );
      expect([pattern, isPublic !== isScript]).toEqual([pattern, true]);
    }
    for (const page of APP_PAGES)
      expect(
        ROUTES.some(({ pattern }) => matchPath(pattern, page.path) !== null),
      ).toBe(true);
  });

  test('titles and descriptions are each their own, and fit a search result', () => {
    const titles = SITE_PAGES.map((page) => page.title);
    const descriptions = SITE_PAGES.map((page) => page.description);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const { title, description } of SITE_PAGES) {
      expect(title).toContain('Gravoth');
      expect(title.length).toBeLessThanOrEqual(65);
      expect(description.length).toBeGreaterThanOrEqual(50);
      expect(description.length).toBeLessThanOrEqual(185);
    }
  });

  test('an address finds its page with or without a slash at its end', () => {
    expect(pageOf('/boards/')?.path).toBe('/boards');
    expect(pageOf('/privacy')?.path).toBe('/privacy/');
    expect(pageOf('/')?.path).toBe('/');
    expect(pageOf('/boards/nope')).toBeUndefined();
    expect(pageOf('/sign-in')).toBeUndefined();
  });

  test('a script page is told by its shape', () => {
    expect(isScriptPage('/builds/0b6a7c58')).toBe(true);
    expect(isScriptPage('/builds/0b6a7c58/')).toBe(true);
    expect(isScriptPage('/builds')).toBe(false);
    expect(isScriptPage('/builds/')).toBe(false);
    expect(isScriptPage('/builds/a/b')).toBe(false);
    expect(isScriptPage('/admin/chat')).toBe(true);
    expect(isScriptPage('/admin')).toBe(false);
    expect(isScriptPage('/')).toBe(false);
  });

  test("the home page's news is the newest release", () => {
    expect(UPDATES[0]?.version).toBe(NEWEST.version);
  });
});

describe('the built pages', () => {
  test('each public page is real HTML with a head of its own', async () => {
    for (const page of SITE_PAGES) {
      const html = await htmlOf(page.path);
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html.match(/name="description"/g)).toHaveLength(1);
      expect(attribute(html, /rel="canonical" href="([^"]+)"/)).toBe(
        `${SITE_ORIGIN}${page.path}`,
      );
      expect(attribute(html, /property="og:url" content="([^"]+)"/)).toBe(
        `${SITE_ORIGIN}${page.path}`,
      );
      expect(html).toContain('name="twitter:card"');
      expect(html).not.toContain('noindex');
      const words = html
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
      expect([page.path, words.length > 500]).toEqual([page.path, true]);
      for (const block of html.matchAll(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
      ))
        expect(() => JSON.parse(block[1] ?? '') as unknown).not.toThrow();
    }
  });

  test('every link and picture of a public page leads somewhere', async () => {
    for (const page of SITE_PAGES) {
      const html = await htmlOf(page.path);
      for (const [, href] of html.matchAll(/ (?:href|src)="(\/[^"#?]*)/g)) {
        const path = href ?? '';
        if (pageOf(path) !== undefined || isScriptPage(path)) continue;
        if (DATABASE_PAGES.some((one) => one.path === path)) continue;
        expect([page.path, path, existsSync(join(dist, path))]).toEqual([
          page.path,
          path,
          true,
        ]);
      }
      for (const [, set] of html.matchAll(/ srcSet="([^"]+)"/gi))
        for (const one of (set ?? '').split(', '))
          expect([
            one,
            existsSync(join(dist, one.split(' ')[0] ?? '')),
          ]).toEqual([one, true]);
      // A picture keeps its place before it arrives, and says what it shows.
      for (const [img] of html.matchAll(/<img [^>]*>/g)) {
        expect(img).toMatch(/ width="\d+"/);
        expect(img).toMatch(/ height="\d+"/);
        expect(img).toMatch(/ alt="/);
      }
    }
  });

  test('the script page and the 404 page are kept out of search', async () => {
    for (const name of ['app.html', '404.html']) {
      const html = await file(name);
      expect(html).toContain('name="robots" content="noindex"');
      expect(html).not.toContain('rel="canonical"');
    }
    expect(await file('app.html')).toContain('<div id="root"></div>');
    expect(await file('404.html')).toContain('data-page="404"');
  });

  test('the sitemap lists the public pages, robots.txt names it and blocks nothing', async () => {
    const sitemap = await file('sitemap.xml');
    expect(
      [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    ).toEqual(
      [...SITE_PAGES, ...DATABASE_PAGES].map(
        (page) => `${SITE_ORIGIN}${page.path}`,
      ),
    );
    const robots = await file('robots.txt');
    expect(robots).toContain(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`);
    expect(robots).not.toContain('Disallow');
  });

  test('Pages hands every script page to app.html and nothing else', async () => {
    const lines = (await file('_redirects')).trim().split('\n');
    for (const pattern of SITE_SCRIPT_PAGES)
      expect(lines).toContain(`${pattern} /app 200`);
    expect(lines.some((line) => line.startsWith('/* '))).toBe(false);
  });
});
