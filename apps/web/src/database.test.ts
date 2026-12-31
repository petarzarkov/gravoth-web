import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { SITE_ORIGIN, isScriptPage } from '@gravoth/contracts/site';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UPDATES } from './content/updates.js';
import {
  DATABASE_PAGES,
  DATABASE_VERSION,
  LEVELS_PER_TIER,
  SEARCH_ENTRIES,
  SKILLS,
  SKILL_SHELVES,
  SUPPORTS,
  SUPPORT_SHELVES,
  skillPath,
  skillsOf,
  supportPath,
  supportsOf,
  tiersOf,
} from './site/database.js';
import { SITE_PAGES, pageOf } from './site/pages.js';
import { iconOf, plain, search, typos } from './site/search.js';

const PUBLIC = `${import.meta.dir}/../public`;

const found = (typed: string) =>
  search(SEARCH_ENTRIES, typed).map(({ name }) => name);

describe('the lists', () => {
  test('are of the newest released version', () => {
    expect<string | undefined>(DATABASE_VERSION).toBe(UPDATES[0]?.version);
  });

  test('every skill and support is on one shelf, and has an address of its own', () => {
    const skills = SKILL_SHELVES.flatMap(({ entries }) => entries);
    const supports = SUPPORT_SHELVES.flatMap(({ entries }) => entries);
    expect(skills.map(({ id }) => id).toSorted()).toEqual(
      SKILLS.map(({ id }) => id).toSorted(),
    );
    expect(supports.map(({ id }) => id).toSorted()).toEqual(
      SUPPORTS.map(({ id }) => id).toSorted(),
    );
    for (const { entries } of [...SKILL_SHELVES, ...SUPPORT_SHELVES])
      expect(entries.length).toBeGreaterThan(0);
    const paths = DATABASE_PAGES.map(({ path }) => path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).toMatch(/^\/database(\/[a-z-]+)*$/);
  });

  test('a support shows only the tiers a stone can give it', () => {
    for (const support of SUPPORTS) {
      const tiers = tiersOf(support);
      expect(support.firstTier).toBe(
        Math.ceil(support.stone / LEVELS_PER_TIER),
      );
      expect(tiers.at(-1)?.name).toBe('Tier VII');
    }
    const auras = SUPPORTS.find(({ id }) => id === 'far_banner');
    expect(auras?.stone).toBe(12);
    expect(auras && tiersOf(auras)[0]?.name).toBe('Tier II');
  });

  test('every skill and support has its icon in both sizes, and no icon is left over', async () => {
    const files = ['skills', 'supports'].flatMap((kind) =>
      readdirSync(`${PUBLIC}/img/database/${kind}`).map(
        (file) => `/img/database/${kind}/${file}`,
      ),
    );
    const paths = [...SKILLS.map(skillPath), ...SUPPORTS.map(supportPath)];
    expect(files.toSorted()).toEqual(
      paths.flatMap((path) => [iconOf(path, 64), iconOf(path, 128)]).toSorted(),
    );
    for (const file of files)
      expect(Bun.file(`${PUBLIC}${file}`).size).toBeLessThan(10_000);
  });

  test('a support names only skills there are, and each side lists the other', () => {
    for (const support of SUPPORTS) {
      expect(skillsOf(support)).toHaveLength(support.skills.length);
      expect(support.skills.length).toBeGreaterThan(0);
      for (const skill of skillsOf(support))
        expect(supportsOf(skill)).toContain(support);
    }
  });
});

describe('the search', () => {
  test('a name comes first, whole or half typed, any case and mark', () => {
    expect(found('Clean Through')[0]).toBe('Clean Through');
    expect(found('leap')[0]).toBe('Leap Slam');
    expect(found("hunter's call")[0]).toBe("Hunter's Call");
    expect(found('HUNTERS')[0]).toBe("Hunter's Call");
    expect(found('cast on cr')[0]).toBe('Cast on Critical');
  });

  test('forgives typing errors, more in a longer word and none in a short one', () => {
    expect(found('whirlwnid')[0]).toBe('Whirlwind');
    expect(found('withring pool')[0]).toBe('Withering Pool');
    expect(found('elemntal rupture')[0]).toBe('Elemental Rupture');
    expect(found('valkirye')[0]).toBe('Call the Valkyrie');
    expect(typos('abc', 'abd')).toBe(1);
    expect(found('zz')).toEqual([]);
    expect(found('qqqqqq')).toEqual([]);
  });

  test("finds by the card's words, after the names", () => {
    expect(found('freezes')).toContain('Cast on Freeze');
    const poison = found('poison');
    expect(poison[0]).toBe('Cast on Poison');
    expect(poison).toContain('Virulence');
    expect(found('')).toEqual([]);
    expect(found('  ')).toEqual([]);
  });

  test('every entry is found first by its own name', () => {
    for (const { name } of SEARCH_ENTRIES)
      expect([name, plain(found(name)[0] ?? '')]).toEqual([name, plain(name)]);
  });
});

describe('the built pages', () => {
  let dist = '';
  const file = (name: string) => Bun.file(join(dist, name)).text();

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), 'gravoth-database-'));
    const build = Bun.spawn(['bun', 'build.ts'], {
      cwd: join(import.meta.dir, '..'),
      env: { ...Bun.env, NODE_ENV: 'production', GRAVOTH_WEB_OUT: dist },
      stdout: 'ignore',
      stderr: 'pipe',
    });
    if ((await build.exited) !== 0)
      throw new Error(await new Response(build.stderr).text());
  }, 60_000);

  afterAll(() => rmSync(dist, { recursive: true, force: true }));

  test('each is real HTML with a title, description and address of its own', async () => {
    const all = [...SITE_PAGES, ...DATABASE_PAGES];
    expect(new Set(all.map(({ title }) => title)).size).toBe(all.length);
    expect(new Set(all.map(({ description }) => description)).size).toBe(
      all.length,
    );
    const paths = new Set(DATABASE_PAGES.map(({ path }) => path));
    for (const page of DATABASE_PAGES) {
      expect(page.title).toContain('Gravoth');
      expect(page.title.length).toBeLessThanOrEqual(65);
      expect(page.description.length).toBeGreaterThanOrEqual(50);
      expect(page.description.length).toBeLessThanOrEqual(185);
      const html = await file(`${page.path.slice(1)}.html`);
      expect(html.match(/<title>/g)).toHaveLength(1);
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain(
        `<link rel="canonical" href="${SITE_ORIGIN}${page.path}" />`,
      );
      expect(html).not.toContain('noindex');
      for (const [, href] of html.matchAll(/ (?:href|src)="(\/[^"#?]*)/g)) {
        const path = href ?? '';
        const leads =
          paths.has(path) ||
          pageOf(path) !== undefined ||
          isScriptPage(path) ||
          existsSync(join(dist, path));
        expect([page.path, path, leads]).toEqual([page.path, path, true]);
      }
    }
  });

  test('a page has the search script only, and the app never carries the lists', async () => {
    const [skill] = SKILLS;
    if (skill === undefined) throw new Error('no skills');
    const html = await file(`${skillPath(skill).slice(1)}.html`);
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)];
    expect(scripts.map((match) => match[1])).toEqual([
      expect.stringMatching(/^\/assets\/database-search-/) as unknown as string,
    ]);
    expect(html).not.toContain('modulepreload');
    for (const name of readdirSync(join(dist, 'assets')))
      if (name.endsWith('.js'))
        expect([
          name,
          (await file(`assets/${name}`)).includes(skill.terms),
        ]).toEqual([name, false]);
  });

  test('the sitemap lists them, and the search list leads to them', async () => {
    const sitemap = await file('sitemap.xml');
    for (const { path } of DATABASE_PAGES)
      expect(sitemap).toContain(`<loc>${SITE_ORIGIN}${path}</loc>`);
    expect(JSON.parse(await file('database/search.json'))).toEqual([
      ...SEARCH_ENTRIES,
    ]);
  });
});
