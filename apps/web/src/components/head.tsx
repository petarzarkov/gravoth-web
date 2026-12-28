import { useEffect } from 'react';
import { useNavigation } from '../router.js';
import { absolute, pageOf } from '../site/pages.js';

const setMeta = (selector: string, content: string) => {
  document.head.querySelector(selector)?.setAttribute('content', content);
};

/**
 * Keeps the head right while a visitor moves between pages without a reload: the canonical link (the address a phone
 * shares), the description and the preview's title follow the page; a page only a script draws has no canonical link.
 * The first page's own head came with its HTML. The tab's title is `PageTitle`'s, but for the start page, which has
 * no such heading.
 */
export const HeadSync = () => {
  const { location } = useNavigation();
  const { pathname } = location;
  useEffect(() => {
    const page = pageOf(pathname);
    const canonical = document.head.querySelector('link[rel="canonical"]');
    if (page === undefined) {
      canonical?.remove();
      setMeta('meta[name="robots"]', 'noindex');
      return;
    }
    if (page.path === '/') document.title = page.title;
    const url = absolute(page.path);
    if (canonical === null) {
      const link = document.createElement('link');
      link.rel = 'canonical';
      link.href = url;
      document.head.append(link);
    } else canonical.setAttribute('href', url);
    setMeta('meta[name="robots"]', 'index, follow, max-image-preview:large');
    setMeta('meta[name="description"]', page.description);
    setMeta('meta[property="og:url"]', url);
    setMeta('meta[property="og:title"]', page.title);
    setMeta('meta[property="og:description"]', page.description);
  }, [pathname]);
  return null;
};
