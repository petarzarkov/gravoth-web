import type { BunRequest } from 'bun';
import {
  UNMATCHED,
  type Middleware,
  type Next,
  type RouteContext,
} from '@dunx/http';
import { AppConfigService } from '../config.js';

/** What the API's own address tells a crawler: read everything, so it finds the redirects below and the routes' noindex. */
const ROBOTS = 'User-agent: *\nAllow: /\n';

/**
 * The website moved off this address (`SITE_URL`, https://gravoth.petarzarkov.com in production): whatever a browser
 * or a search engine asks for that is not the API's is answered with a permanent redirect to the same path there, so
 * a search engine moves its old entry over. `/index.html` is `/`. The redirects carry no `noindex` and robots.txt
 * blocks none of them: a search engine has to follow one to learn of the move.
 *
 * Before `SpaShell` and `StaticFiles`, so with `SITE_URL` set the build in `WEB_ROOT` is not served at all. Without it
 * (development, the end-to-end run) the site is served from here as before.
 */
export class SiteRedirect implements Middleware {
  private readonly site: string | undefined;

  constructor(config: AppConfigService) {
    this.site = config.get('web').site;
  }

  async handle(
    req: BunRequest,
    ctx: RouteContext,
    next: Next,
  ): Promise<Response> {
    if (
      this.site === undefined ||
      ctx.get(UNMATCHED) !== true ||
      (req.method !== 'GET' && req.method !== 'HEAD')
    )
      return next();
    const { pathname, search } = new URL(req.url);
    if (isApi(pathname)) return next();
    if (pathname === '/robots.txt')
      return new Response(req.method === 'HEAD' ? null : ROBOTS, {
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      });
    const path = pathname === '/index.html' ? '/' : pathname;
    return new Response(null, {
      status: 301,
      headers: {
        location: `${this.site}${path}${search}`,
        'cache-control': 'public, max-age=86400',
      },
    });
  }
}

export const isApi = (pathname: string): boolean =>
  pathname === '/api' || pathname.startsWith('/api/');

/** No answer of the API belongs in a search result: `X-Robots-Tag: noindex` on every one of them, and only on them. */
export class ApiNoIndex implements Middleware {
  async handle(
    req: BunRequest,
    _ctx: RouteContext,
    next: Next,
  ): Promise<Response> {
    const response = await next();
    if (isApi(new URL(req.url).pathname))
      response.headers.set('x-robots-tag', 'noindex');
    return response;
  }
}
