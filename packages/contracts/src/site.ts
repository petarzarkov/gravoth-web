/**
 * The website's address and the shape of its pages, for the website's build and the server. As `constants.ts`: no
 * import here, so the website's bundle stays small.
 */

/**
 * The website's address, without a slash at the end: the canonical links, the sitemap and the link previews are built
 * from it, and the API's own address sends a browser here (`SITE_URL` in the server's config).
 */
export const SITE_ORIGIN = 'https://gravoth.petarzarkov.com';

/**
 * The website's pages that only a script can draw: personal ones, and one per hero or player. Every other page is real
 * HTML from the build (`apps/web/src/site/pages.ts`), and any address in neither list is a 404. The build writes these
 * into Cloudflare Pages' `_redirects`, and the server's copy of the site answers them with `app.html`. A `:name` is one
 * part of the path.
 */
export const SITE_SCRIPT_PAGES = [
  '/builds/:id',
  '/players/:userId',
  '/sign-in',
  '/account',
  '/friends',
  '/admin/chat',
] as const;

/** Whether `pathname` is one of {@link SITE_SCRIPT_PAGES}, with or without a slash at its end. */
export const isScriptPage = (pathname: string): boolean => {
  const parts = pathname.replace(/\/$/, '').split('/');
  return SITE_SCRIPT_PAGES.some((pattern) => {
    const want = pattern.split('/');
    return (
      want.length === parts.length &&
      want.every(
        (part, at) =>
          (part.startsWith(':') && parts[at] !== '') || part === parts[at],
      )
    );
  });
};
