// Headless Chrome over the DevTools protocol, for the browser runs (ui.e2e.ts, site.e2e.ts): importing it starts Chrome
// at a computer's size. Pictures land in e2e/.tmp/<the run's name>.
import { basename } from 'node:path';

/** The site as Cloudflare Pages serves it (e2e/pages.ts) on one origin, the API on another, as in production. */
export const base = 'http://localhost:3001';
export const apiBase = 'http://localhost:3000';
const out = `${import.meta.dir}/.tmp/${basename(Bun.main, '.e2e.ts')}`;
let failed = 0;
export const ok = (name: string, cond: boolean, detail: unknown = '') => {
  if (!cond) failed++;
  console.log(
    `${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : `  -> ${JSON.stringify(detail)}`}`,
  );
};

const port = 9400 + (Date.now() % 500);
process.on('exit', () => chrome?.kill());
await Bun.$`rm -rf ${out}`.quiet();
await Bun.$`mkdir -p ${out}`.quiet();
var chrome = Bun.spawn(
  [
    Bun.env['CHROME'] ?? 'google-chrome',
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${out}/profile`,
    '--no-first-run',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdout: 'ignore', stderr: 'ignore' },
);
let page: any;
for (let i = 0; i < 50 && !page; i++) {
  await Bun.sleep(200);
  try {
    page = (
      (await (
        await fetch(`http://127.0.0.1:${port}/json/list`)
      ).json()) as any[]
    ).find((t) => t.type === 'page');
  } catch {}
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map<number, (v: any) => void>();
const problems: string[] = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data));
  if (m.id) pending.get(m.id)?.(m.result ?? m.error);
  else if (m.method === 'Runtime.exceptionThrown')
    problems.push(
      m.params.exceptionDetails.exception?.description ??
        m.params.exceptionDetails.text,
    );
  else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
    problems.push(
      m.params.args.map((a: any) => a.value ?? a.description).join(' '),
    );
  else if (
    m.method === 'Log.entryAdded' &&
    m.params.entry.level === 'error' &&
    !/status of 40[134]/.test(m.params.entry.text)
  )
    problems.push(m.params.entry.text);
});
const send = (method: string, params: object = {}) =>
  new Promise<any>((r) => {
    const n = ++id;
    pending.set(n, r);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
export const js = async (expression: string) => {
  const r = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails)
    throw new Error(
      r.exceptionDetails.exception?.description ?? r.exceptionDetails.text,
    );
  return r.result?.value;
};
await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 1280,
  height: 900,
  deviceScaleFactor: 1,
  mobile: false,
});

// Helpers inside the page: type like a person (React's own setter and an input event), click by visible text, wait.
const helpers = `
  window.__t = {
    type(selector, value, index = 0) {
      const el = document.querySelectorAll(selector)[index];
      if (!el) throw new Error('no ' + selector);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    click(text, scope = 'button, a, label') {
      const el = [...document.querySelectorAll(scope)].find((e) => e.textContent.trim() === text);
      if (!el) throw new Error('no ' + scope + ' reading ' + text);
      el.click();
    },
    text() { return document.body.innerText; },
    async until(test, ms = 5000) {
      const end = Date.now() + ms;
      while (Date.now() < end) { if (test()) return true; await new Promise((r) => setTimeout(r, 100)); }
      return false;
    },
  };`;
// In every page from its start, so they are there after a link that loads a new one too.
await send('Page.addScriptToEvaluateOnNewDocument', { source: helpers });
export const go = async (path: string) => {
  await send('Page.navigate', { url: `${base}${path}` });
  await Bun.sleep(600);
  // The page is up once the app rendered something other than its spinner.
  await js(
    `__t.until(() => document.querySelector('main') && !document.querySelector('.spinner'), 8000)`,
  );
};
/** How many things in the site's bar lie over the one before them or leave the screen. */
export const barFaults = `(() => {
  const items = [document.querySelector('.brand'), ...document.querySelectorAll('header nav > *')].filter(e => e.offsetWidth > 0).map(e => e.getBoundingClientRect());
  return items.filter((r, at) => r.right > innerWidth || (at > 0 && r.left < items[at - 1].right)).length;
})()`;
/** Asked from outside the page, so it may leave for another one while this waits. */
export const until = async (test: string, ms = 5000): Promise<boolean> => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await js(`!!(${test})`).catch(() => false)) === true) return true;
    await Bun.sleep(100);
  }
  return false;
};
export const shot = async (name: string) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  await Bun.write(`${out}/${name}.png`, Buffer.from(r.data, 'base64'));
};
export const desktop = () =>
  send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
export const phone = (width = 390) =>
  send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
/** The whole page at the current width, for the record (e2e/.tmp). */
export const fullShot = async (name: string) => {
  await Bun.sleep(400);
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
  });
  await Bun.write(`${out}/${name}.png`, Buffer.from(r.data, 'base64'));
};
export const has = (text: string) =>
  `__t.text().includes(${JSON.stringify(text)})`;
/** One element of the page, with a margin round it, at the current width (e2e/.tmp). */
export const elementShot = async (name: string, selector: string) => {
  const element = `document.querySelector(${JSON.stringify(selector)})`;
  await js(`${element}.scrollIntoView({ block: 'center' })`);
  await Bun.sleep(400);
  const box = await js(
    `(() => { const r = ${element}.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`,
  );
  const margin = 16;
  const r = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: {
      x: Math.max(0, box.x - margin),
      y: Math.max(0, box.y - margin),
      width: box.width + 2 * margin,
      height: box.height + 2 * margin,
      scale: 1,
    },
  });
  await Bun.write(`${out}/${name}.png`, Buffer.from(r.data, 'base64'));
};

/** The run's last check and its end: nothing on any page went to the console as an error. */
export const finish = (): never => {
  ok(
    'no console errors or exceptions on any page',
    problems.length === 0,
    problems,
  );
  ws.close();
  chrome.kill();
  console.log(failed === 0 ? '\nall passed' : `\n${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
};
