import { MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { App } from './app.js';
import { Layout } from './components/layout.js';
import { DatabasePage } from './pages/database.js';
import { Router } from './router.js';
import { SessionProvider } from './session.js';
import type { DatabasePage as Page } from './site/database.js';
import { theme } from './theme.js';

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

/** One page of the game database as plain HTML, in the site's frame: no React takes it over in the browser. */
export const renderStill = (page: Page): string =>
  renderToStaticMarkup(
    <MantineProvider theme={theme} forceColorScheme="dark">
      <Router at={{ pathname: page.path, search: '' }}>
        <SessionProvider>
          <Layout still>
            <DatabasePage page={page} />
          </Layout>
        </SessionProvider>
      </Router>
    </MantineProvider>,
  );
