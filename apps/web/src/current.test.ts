import { describe, expect, test } from 'bun:test';
import type { BuildView, CurrentBuild, EntryView } from '@gravoth/contracts';
import { buildHref, entryHref, heroNow, recordQuery } from './current.js';

const record: BuildView = {
  id: 'rec-1',
  heroId: 'hero-1',
  revision: 4,
  gameVersion: '0.15.3',
  level: 60,
  ascendancy: null,
  dps: 1_000,
  clearDps: 2_000,
  ehp: 7_000,
  life: 1_900,
  energyShield: 0,
  skills: [],
  gear: [],
  talents: {},
  atlas: {},
  auras: [],
  extras: { border: 'ruin_50' },
  summary: {
    dps: 1_000,
    clearDps: 2_000,
    ehp: 7_000,
    life: 1_900,
    energyShield: 0,
  },
  createdAt: '2026-12-13T18:40:00.000Z',
};
const current: CurrentBuild = {
  id: 'now-1',
  revision: 9,
  gameVersion: '0.15.5',
  level: 70,
  ascendancy: 'Lampbearer',
  dps: 5_000,
  clearDps: 9_000,
  ehp: 12_000,
  life: 3_000,
  energyShield: 0,
  border: 'ruin_75',
  verdict: 'verified',
  createdAt: '2026-12-20T09:12:00.000Z',
};
const entry = (extra: Partial<EntryView>): EntryView => ({
  rank: 1,
  id: 'e1',
  score: 88,
  achievedAt: '2026-12-13T18:40:00.000Z',
  recordedAt: '2026-12-13T18:40:00.000Z',
  verdict: 'pending',
  player: {
    userId: null,
    displayName: 'A hidden player',
    avatar: null,
    hidden: true,
  },
  hero: {
    id: 'hero-1',
    name: 'Kestrel',
    class: 'barbarian',
    title: null,
    path: null,
    hardcore: false,
  },
  build: record,
  ...extra,
});

describe('the hero as he is now', () => {
  test("a row whose hero moved on shows his newest build's numbers and opens it, naming the record's", () => {
    const row = entry({ current });
    expect(heroNow(row)).toEqual({
      id: 'now-1',
      level: 70,
      dps: 5_000,
      ehp: 12_000,
      border: 'ruin_75',
      verdict: 'verified',
      changed: true,
    });
    expect(entryHref(row)).toBe('/builds/now-1?record=rec-1');
  });

  test("a hero with one build: his record's build is his current one", () => {
    const row = entry({
      current: { ...current, id: 'rec-1', level: 60, verdict: 'pending' },
    });
    expect(heroNow(row)).toMatchObject({ id: 'rec-1', changed: false });
    expect(entryHref(row)).toBe('/builds/rec-1');
  });

  test("a row from a server before it reads as it did: the record's build", () => {
    const row = entry({});
    expect(heroNow(row)).toEqual({
      id: 'rec-1',
      level: 60,
      dps: 1_000,
      ehp: 7_000,
      border: 'ruin_50',
      verdict: 'pending',
      changed: false,
    });
    expect(entryHref(row)).toBe('/builds/rec-1');
  });

  test('a build link names the record only when it is another build', () => {
    expect(buildHref('a')).toBe('/builds/a');
    expect(buildHref('a', 'a')).toBe('/builds/a');
    expect(buildHref('a', 'b c')).toBe('/builds/a?record=b%20c');
  });

  test('the build page reads which build to show from its query', () => {
    const read = (search: string, id = 'now-1') =>
      recordQuery(new URLSearchParams(search), id);
    expect(read('')).toEqual({ record: null, shown: 'now' });
    expect(read('record=rec-1')).toEqual({ record: 'rec-1', shown: 'now' });
    expect(read('record=rec-1&as=record')).toEqual({
      record: 'rec-1',
      shown: 'record',
    });
    // The record is the build opened, or none: nothing to switch to.
    expect(read('record=now-1&as=record')).toEqual({
      record: null,
      shown: 'now',
    });
    expect(read('as=record')).toEqual({ record: null, shown: 'now' });
  });
});
