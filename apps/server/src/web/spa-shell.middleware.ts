import { normalize, resolve, sep } from 'node:path';
import type { BunRequest } from 'bun';
import {
  StaticOptions,
  UNMATCHED,
  type Middleware,
  type Next,
  type RouteContext,
} from '@dunx/http';
import { AVATAR_IMAGE_SOURCES, isScriptPage } from '@gravoth/contracts';
import { isApi } from './site-redirect.middleware.js';

/**
 * The website's build served by the API itself (`WEB_ROOT`), where no `SITE_URL` sends browsers elsewhere: development,
 * the end-to-end run. As Cloudflare Pages serves it: a public page is its own file (`/boards/marks` is
 * `boards/marks.html`), a page only a script draws (`SITE_SCRIPT_PAGES`) is `app.html`, and any other address is
 * `404.html` with a 404. `StaticFiles` (after this in the chain) serves the assets.
 *
 * Narrow on purpose, like the template's `HomeMiddleware`: only a request no
 * route matched, only `GET`/`HEAD`, only a browser asking for HTML, never under
 * `/api`, and never a path that names a file. So `curl /api/nope` still gets
 * the JSON 404, and a missing `/assets/x.js` is a 404 rather than a page.
 *
 * The page carries a strict content security policy (same-origin scripts and
 * styles only), set here rather than app-wide because the API's own small mail
 * pages and the Swagger UI carry inline styles.
 */
export class SpaShell implements Middleware {
  constructor(private readonly options: StaticOptions) {}

  async handle(
    req: BunRequest,
    ctx: RouteContext,
    next: Next,
  ): Promise<Response> {
    if (
      ctx.get(UNMATCHED) !== true ||
      (req.method !== 'GET' && req.method !== 'HEAD')
    )
      return next();
    const { pathname } = new URL(req.url);
    if (!SpaShell.owns(pathname)) return next();

    // A folder with a page of its own (/privacy/, the policy Play links to) is that page, for any caller.
    const own = this.file(pathname, 'index.html');
    if (own !== undefined && (await own.exists())) {
      return new Response(req.method === 'HEAD' ? null : own, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-cache',
          // A self-contained page with its own inline styles, and nothing else.
          'content-security-policy': FOLDER_PAGE_POLICY,
        },
      });
    }

    // The app's pages, for a browser only: a script asking for a path no route has still gets the API's 404.
    if (!(req.headers.get('accept') ?? '').includes('text/html')) return next();
    const found = await this.page(pathname);
    if (found === undefined) return next();

    return new Response(req.method === 'HEAD' ? null : found.file, {
      status: found.status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        // The page names the hashed bundles, so a cached copy would outlive a deploy.
        'cache-control': 'no-cache',
        'content-security-policy': SITE_POLICY,
      },
    });
  }

  /** The build's page for a path, or undefined when there is no build to serve. */
  private async page(
    pathname: string,
  ): Promise<{ file: Bun.BunFile; status: number } | undefined> {
    const name = pathname.replace(/\/+$/, '');
    const own = this.file(name === '' ? '/index' : name, undefined, '.html');
    if (own !== undefined && (await own.exists()))
      return { file: own, status: 200 };
    const script = isScriptPage(pathname);
    const rest = this.file(script ? '/app' : '/404', undefined, '.html');
    return rest !== undefined && (await rest.exists())
      ? { file: rest, status: script ? 200 : 404 }
      : undefined;
  }

  /**
   * A file of the build by a request's path, never outside the root: `inside` it when the path is a folder with a page
   * of its own, or the path with an `ending`.
   */
  private file(
    pathname: string,
    inside?: string,
    ending = '',
  ): Bun.BunFile | undefined {
    if (pathname === '/') return undefined;
    const root = resolve(this.options.root);
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return undefined;
    }
    const path = `.${normalize(decoded)}${ending}`;
    const page =
      inside === undefined ? resolve(root, path) : resolve(root, path, inside);
    return page.startsWith(`${root}${sep}`) ? Bun.file(page) : undefined;
  }

  /** A website path: not the API's, and not a file's (no dot in the last segment). */
  static owns(pathname: string): boolean {
    if (isApi(pathname)) return false;
    const last = pathname.slice(pathname.lastIndexOf('/') + 1);
    return !last.includes('.');
  }
}

/**
 * The website's policy: scripts, connections and everything else from the site only. Styles may also be inline:
 * Mantine (the website's UI kit) writes its theme as a `<style>` element and sets element styles. Images may also be
 * a player's linked Google or Discord photo (`AVATAR_IMAGE_SOURCES`).
 */
export const SITE_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: ${AVATAR_IMAGE_SOURCES.join(' ')}`,
  "connect-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
].join('; ');

/** The policy a folder's own page gets: its inline styles and images from the site, nothing else. */
const FOLDER_PAGE_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'";

/** Bun's bundler names every asset by an 8-character content hash (`apps/web/build.ts`). */
export const isHashedAsset = (pathname: string): boolean =>
  /^\/assets\/[^/]+-[a-z0-9]{8}\.[a-z0-9]+(\.map)?$/.test(pathname);
