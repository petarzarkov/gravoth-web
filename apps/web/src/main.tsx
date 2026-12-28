import './mantine-styles.js';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './app.js';
import { NOT_FOUND_PAGE, pageOf } from './site/pages.js';

const root = document.getElementById('root');
if (root === null) throw new Error('#root is missing from index.html');

const site = (
  <StrictMode>
    <App />
  </StrictMode>
);

/*
 * A public page's HTML is already here (build.ts), and `data-page` says which one: the app takes that HTML over as it
 * is. With a query (a hardcore board, a filter) the page is another one, so it is drawn afresh, as the pages only a
 * script draws are.
 */
const drawn = root.dataset['page'];
const { pathname, search } = window.location;
const here = pageOf(pathname)?.path ?? NOT_FOUND_PAGE;
if (drawn !== undefined && drawn === here && (search === '' || here === '/'))
  hydrateRoot(root, site);
else createRoot(root).render(site);
