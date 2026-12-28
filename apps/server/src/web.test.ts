import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestApp, type TestApp } from './testing/app.js';
import { SpaShell, isHashedAsset } from './web/spa-shell.middleware.js';

/**
 * The website served by the API (web/): its page for every path it owns, its
 * hashed assets cached forever, and the API's own answers untouched. Over a
 * stand-in build, so the suite needs no `bun run build`.
 */
let started: TestApp;
let base = '';
let root = '';

const html = { accept: 'text/html,application/xhtml+xml' };

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'gravoth-web-'));
  await mkdir(join(root, 'assets'));
  for (const [name, page] of [
    ['index.html', '/'],
    ['boards.html', '/boards'],
    ['boards/pit_floor.html', '/boards/pit_floor'],
    ['app.html', 'script'],
    ['404.html', '404'],
  ] as const)
    await Bun.write(
      join(root, name),
      `<!doctype html><title>Gravoth Online</title><div id="root" data-page="${page}"></div>`,
    );
  await Bun.write(
    join(root, 'assets', 'index-ab12cd34.js'),
    'console.log("site")',
  );
  await mkdir(join(root, 'privacy'));
  await Bun.write(
    join(root, 'privacy', 'index.html'),
    '<!doctype html><title>Privacy</title><style>p{}</style><p>policy</p>',
  );
  await Bun.write(
    join(root, 'favicon.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg"/>',
  );
  started = await startTestApp({ config: { WEB_ROOT: root } });
  base = started.base;
});

afterAll(async () => {
  await started.close();
  await rm(root, { recursive: true, force: true });
});

describe('the website', () => {
  it('serves each public page, the script page and a real 404, with a strict policy', async () => {
    for (const [path, page, status] of [
      ['/', '/', 200],
      ['/boards', '/boards', 200],
      ['/boards/', '/boards', 200],
      ['/boards/pit_floor', '/boards/pit_floor', 200],
      ['/builds/0b6a7c58-1d1e-4b5b-9d1c-1a2b3c4d5e6f', 'script', 200],
      ['/account', 'script', 200],
      ['/boards/nope', '404', 404],
      ['/nope', '404', 404],
    ] as const) {
      const response = await fetch(`${base}${path}`, { headers: html });
      expect(response.status).toBe(status);
      expect(response.headers.get('content-type')).toContain('text/html');
      expect(response.headers.get('cache-control')).toBe('no-cache');
      expect(response.headers.get('content-security-policy')).toContain(
        "script-src 'self'",
      );
      // Images from the site, and the players' linked Google and Discord photos only.
      expect(response.headers.get('content-security-policy')).toContain(
        "img-src 'self' data: https://*.googleusercontent.com https://cdn.discordapp.com;",
      );
      expect(await response.text()).toContain(`data-page="${page}"`);
    }
  });

  it('caches a hashed asset forever and 404s a missing one', async () => {
    const asset = await fetch(`${base}/assets/index-ab12cd34.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect(await asset.text()).toBe('console.log("site")');

    const missing = await fetch(`${base}/assets/gone-ab12cd34.js`, {
      headers: html,
    });
    expect(missing.status).toBe(404);
    expect(missing.headers.get('content-type') ?? '').not.toContain(
      'text/html',
    );
  });

  it('leaves the API alone: JSON answers, and a 404 under /api stays JSON', async () => {
    const meta = await fetch(`${base}/api/meta`, { headers: html });
    expect(meta.status).toBe(200);
    expect(meta.headers.get('content-type')).toContain('application/json');

    const nope = await fetch(`${base}/api/nope`, { headers: html });
    expect(nope.status).toBe(404);
    expect(nope.headers.get('content-type') ?? '').not.toContain('text/html');
  });

  it('answers a script asking for / with the API 404, not the page', async () => {
    const response = await fetch(`${base}/`, {
      headers: { accept: 'application/json' },
    });
    expect(response.status).toBe(404);
  });

  it('sends the security headers on API answers too', async () => {
    const response = await fetch(`${base}/api/meta`);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('strict-transport-security')).toContain(
      'max-age=',
    );
    // The policy is the page's own; the mail pages and Swagger UI carry inline styles.
    expect(response.headers.get('content-security-policy')).toBeNull();
  });
});

describe('search engines', () => {
  it('are told to list no answer of the API, whatever its status', async () => {
    for (const [path, status] of [
      ['/api/meta', 200],
      ['/api/health', 200],
      ['/api/leaderboards', 200],
      ['/api/openapi.json', 200],
      ['/api/auth/get-session', 200],
      ['/api/profile', 401],
      ['/api/leaderboards/nope', 404],
      ['/api/nope', 404],
    ] as const) {
      const response = await fetch(`${base}${path}`);
      expect([path, response.status]).toEqual([path, status]);
      expect([path, response.headers.get('x-robots-tag')]).toEqual([
        path,
        'noindex',
      ]);
    }
  });

  it('are told nothing of the kind on a page of the website', async () => {
    for (const path of ['/', '/boards', '/privacy/']) {
      const response = await fetch(`${base}${path}`, { headers: html });
      expect(response.headers.get('x-robots-tag')).toBeNull();
    }
  });
});

/** Production: the website has its own address, and this one only sends visitors there. */
describe('with SITE_URL set', () => {
  const site = 'https://gravoth.example.test';
  let moved: TestApp;
  const ask = (path: string, init: RequestInit = {}) =>
    fetch(`${moved.base}${path}`, { redirect: 'manual', ...init });

  beforeAll(async () => {
    moved = await startTestApp({
      config: { WEB_ROOT: root, SITE_URL: `${site}/` },
    });
  });
  afterAll(() => moved.close());

  it('moves every old website path to the same page there, for good', async () => {
    for (const [path, target] of [
      ['/', '/'],
      ['/index.html', '/'],
      ['/boards', '/boards'],
      ['/boards/ruin_s1?hardcore=true', '/boards/ruin_s1?hardcore=true'],
      ['/builds/0b6a7c58', '/builds/0b6a7c58'],
      ['/players/abc', '/players/abc'],
      ['/sign-in?next=/account', '/sign-in?next=/account'],
      ['/account', '/account'],
      ['/friends', '/friends'],
      ['/delete-account', '/delete-account'],
      ['/privacy', '/privacy'],
      ['/privacy/', '/privacy/'],
      ['/terms/', '/terms/'],
      ['/favicon.ico', '/favicon.ico'],
      ['/favicon.svg', '/favicon.svg'],
      ['/img/icon-192.png', '/img/icon-192.png'],
      ['/sitemap.xml', '/sitemap.xml'],
    ] as const)
      // A search engine and a browser ask for HTML; a script does not, and is sent on all the same.
      for (const headers of [html, { accept: '*/*' }, {}]) {
        const response = await ask(path, { headers });
        expect([path, response.status]).toEqual([path, 301]);
        const location = response.headers.get('location');
        expect(location).toBe(`${site}${target}`);
        expect(new URL(location ?? '').origin).toBe(site);
        // A search engine that may not list the redirect never learns of the move.
        expect(response.headers.get('x-robots-tag')).toBeNull();
      }
  });

  it('never sends anyone off the site, whatever the path holds', async () => {
    for (const path of ['//evil.example/x', '/%2F%2Fevil.example', '/@evil']) {
      const location = (await ask(path)).headers.get('location') ?? '';
      expect(new URL(location).origin).toBe(site);
    }
  });

  it('answers HEAD the same way, and leaves a POST alone', async () => {
    const head = await ask('/boards', { method: 'HEAD' });
    expect(head.status).toBe(301);
    expect(head.headers.get('location')).toBe(`${site}/boards`);
    expect((await ask('/boards', { method: 'POST' })).status).toBe(404);
  });

  it('serves a robots.txt that blocks nothing', async () => {
    const response = await ask('/robots.txt');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    const text = await response.text();
    expect(text).toContain('Allow: /');
    expect(text).not.toContain('Disallow');
  });

  it('keeps every API route as it is', async () => {
    const meta = await ask('/api/meta', { headers: html });
    expect(meta.status).toBe(200);
    expect(meta.headers.get('content-type')).toContain('application/json');
    expect(meta.headers.get('x-robots-tag')).toBe('noindex');
    const nope = await ask('/api/nope', { headers: html });
    expect(nope.status).toBe(404);
    expect(nope.headers.get('location')).toBeNull();
    const bare = await ask('/api');
    expect(bare.status).toBe(404);
  });
});

describe('a folder page', () => {
  it('serves /privacy and /privacy/ as the policy page, with its own policy, to any caller', async () => {
    for (const [path, headers] of [
      ['/privacy', html],
      ['/privacy/', html],
      ['/privacy/', {}],
    ] as const) {
      const response = await fetch(`${base}${path}`, { headers });
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<p>policy</p>');
      expect(response.headers.get('content-security-policy')).toContain(
        "style-src 'unsafe-inline'",
      );
    }
  });

  it('never reads outside the build', async () => {
    const response = await fetch(`${base}/..%2F..%2Fetc`, { headers: html });
    expect(await response.text()).not.toContain('root:');
  });
});

describe('which paths are the website', () => {
  it('owns page paths, never the API or a file', () => {
    expect(SpaShell.owns('/')).toBe(true);
    expect(SpaShell.owns('/boards/hc_marks')).toBe(true);
    expect(SpaShell.owns('/api')).toBe(false);
    expect(SpaShell.owns('/api/account/reset-password')).toBe(false);
    expect(SpaShell.owns('/favicon.svg')).toBe(false);
    expect(SpaShell.owns('/assets/index-ab12cd34.js')).toBe(false);
  });

  it('caches only content-hashed asset names forever', () => {
    expect(isHashedAsset('/assets/index-ab12cd34.js')).toBe(true);
    expect(isHashedAsset('/assets/index-ab12cd34.js.map')).toBe(true);
    expect(isHashedAsset('/index.html')).toBe(false);
    expect(isHashedAsset('/favicon.svg')).toBe(false);
  });
});
