// `bun run e2e` (e2e/run.sh): the public pages as a visitor uses them, in headless Chrome: the game database, its search
// and its icons, and the menu a phone has. Screenshots land in e2e/.tmp/site.
import {
  barFaults,
  desktop,
  finish,
  fullShot,
  go,
  has,
  js,
  ok,
  phone,
  shot,
  until,
} from './browser.js';

const iconsLoad = (selector: string) =>
  `Promise.all([...document.querySelectorAll('${selector}')].map(i => { i.loading = 'eager'; return i.decode().then(() => i.naturalWidth > 0, () => false); })).then(r => r.length > 0 && r.every(Boolean))`;
const type = (text: string) =>
  js(`__t.type('.db-search input', ${JSON.stringify(text)})`);

// 1. A skill's page: its own title, its icon, and the supports that fit it, each with a page that leads back.
await go('/database/skills/leap-slam');
ok(
  'a skill has a page with its own title, its card and its icon',
  (await js('document.title')) === 'Leap Slam: melee skill · Gravoth' &&
    (await js(has('Leaps up to 8 m'))) &&
    (await js(iconsLoad('.db-heading img'))),
  await js('document.title'),
);
ok(
  'every support that fits it is there with its icon',
  (await js(iconsLoad('.db-links img'))) === true,
);
await js(
  `document.querySelector('.db-links a[href="/database/supports/wide-reach"]').click()`,
);
ok(
  'a support leads back to the skills it fits',
  await until(
    `location.pathname === '/database/supports/wide-reach' && !!document.querySelector('.db-links a[href="/database/skills/leap-slam"]')`,
  ),
);

// 2. The search: by name with a typing error, by a word on the card, and Enter opens the best.
await go('/database');
ok(
  'the database lists every skill and support',
  (await js(`document.querySelectorAll('.db-links a').length`)) > 150,
);
await type('whirlwnid');
ok(
  'the search forgives a typing error and shows the icon',
  (await until(
    `document.querySelector('.db-search-found a')?.textContent.startsWith('Whirlwind')`,
  )) && (await js(iconsLoad('.db-search-found img'))),
);
await fullShot('database-search');
await type('damage');
ok(
  'a word on many cards lists the first 20 and says how many there are',
  await until(
    `document.querySelectorAll('.db-search-found a').length === 20 && /^[0-9]+ found, the first 20 here$/.test(document.querySelector('.db-search-count').textContent)`,
  ),
  await js(`document.querySelector('.db-search-count').textContent`),
);
await type('whirlwnid');
await until(`document.querySelectorAll('.db-search-found a').length < 20`);
await js(`document.querySelector('.db-search').requestSubmit()`);
ok(
  'Enter opens the best it found',
  await until(`location.pathname === '/database/skills/whirlwind'`),
);

// 3. The bar of the narrowest phone: Boards and the account in it, the rest in the menu, from a page with the app and
// from one without.
await phone(360);
for (const path of ['/updates', '/database/skills/leap-slam']) {
  await go(path);
  ok(
    `at 360 px nothing in the bar of ${path} lies over another or leaves the screen`,
    (await js(barFaults)) === 0 &&
      (await js('document.documentElement.scrollWidth')) <= 360,
    await js(barFaults),
  );
  ok(
    `Boards and the account are in the bar of ${path}`,
    await until(
      `(() => { const seen = [...document.querySelectorAll('header .nav-link')].filter(a => a.offsetWidth > 0).map(a => a.getAttribute('href')); return seen.length === 2 && seen[0] === '/boards' && ['/sign-in', '/account'].includes(seen[1]); })()`,
    ),
  );
  await js(`document.querySelector('.menu-button').click()`);
  ok(
    `the menu opens on ${path} with the database and the updates`,
    (await js(
      `(() => { const m = document.querySelector('#site-menu'); return m.matches(':popover-open') && [...m.querySelectorAll('a')].map(a => a.getAttribute('href')).join(); })()`,
    )) === '/database,/updates',
  );
}
await shot('menu-phone');
await js(`document.querySelector('#site-menu a[href="/updates"]').click()`);
ok('its links open', await until(`location.pathname === '/updates'`));
await js(`document.querySelector('.menu-button').click()`);
await js(`document.querySelector('#site-menu a[href="/updates"]').click()`);
ok(
  'and it closes on a page that needs no loading',
  (await js(
    `document.querySelector('#site-menu').matches(':popover-open')`,
  )) === false,
);
await go('/database/supports/cast-on-critical');
await fullShot('support-phone');
await go('/database/supports');
await fullShot('supports-phone');
ok(
  'the longest list fits a phone',
  (await js('document.documentElement.scrollWidth')) <= 360,
);
await desktop();
await go('/database');
ok(
  'on a computer the database is in the bar, and there is no menu',
  (await js(
    `document.querySelector('header .nav-link[href="/database"]').offsetWidth > 0 && document.querySelector('.menu-button').offsetWidth === 0`,
  )) === true,
);

finish();
