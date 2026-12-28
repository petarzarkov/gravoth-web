import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './app.js';

/**
 * One public page as HTML, for the build (`build.ts`): the same app the browser runs, before any answer from the
 * server. `StrictMode` as in `main.tsx`, so the browser takes over exactly this tree.
 */
export const renderPage = (pathname: string): string =>
  renderToString(
    <StrictMode>
      <App at={{ pathname, search: '' }} />
    </StrictMode>,
  );
