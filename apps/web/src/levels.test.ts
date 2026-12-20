import { describe, expect, test } from 'bun:test';
import type { BuildView } from '@gravoth/contracts';
import { uncappedLevels, withTrueLevels } from './levels.js';

/**
 * A level-70 hero's build as a game before v0.15.5 stored it: skills and auras clamped to 40, items to 100, and the true
 * numbers in `extras.uncapped` (BuildSnapshotJson.cs: skills by id, gear by slot).
 */
const stored = {
  skills: [
    { id: 'cleave', name: 'Cleave', level: 40, slot: 0, supports: [] },
    {
      id: 'war_cry',
      level: 40,
      slot: 1,
      supports: [{ id: 'echo', level: 3 }],
    },
    { id: 'leap_slam', level: 12, slot: 5, supports: [] },
    { id: 'vigour', level: 40, slot: 6, supports: [] },
  ],
  auras: [{ id: 'vigour', level: 40, reservedPercent: 25 }],
  gear: [
    {
      slot: 'MainHand',
      name: 'Grief Edge',
      base: 'Rusted Greataxe',
      rarity: 'Rare',
      itemLevel: 100,
      lines: [],
    },
    {
      slot: 'Helm',
      name: 'Iron Cap',
      base: 'Iron Cap',
      rarity: 'Normal',
      itemLevel: 64,
      lines: [],
    },
  ],
  extras: {
    tag: 'x',
    uncapped: {
      skills: { cleave: 70, war_cry: 68, vigour: 66 },
      gear: { MainHand: 118 },
    },
  },
} satisfies Pick<BuildView, 'skills' | 'auras' | 'gear' | 'extras'>;

describe('true levels', () => {
  test("a stored build in the old shape reads its skills', aura's and items' true numbers", () => {
    const shown = withTrueLevels(stored);
    expect(shown.skills.map((skill) => [skill.id, skill.level])).toEqual([
      ['cleave', 70],
      ['war_cry', 68],
      ['leap_slam', 12],
      ['vigour', 66],
    ]);
    expect(shown.auras[0]?.level).toBe(66);
    expect(shown.gear.map((item) => [item.slot, item.itemLevel])).toEqual([
      ['MainHand', 118],
      ['Helm', 64],
    ]);
    // A support's level is its tier, never clamped; the rest of the build is as it was.
    expect(shown.skills[1]?.supports).toEqual([{ id: 'echo', level: 3 }]);
    expect(shown.skills[0]?.name).toBe('Cleave');
    expect(shown.extras).toBe(stored.extras);
    // The stored build itself is not changed.
    expect(stored.skills[0]?.level).toBe(40);
  });

  test('a build of v0.15.5 or later has nothing to raise', () => {
    const current = {
      ...stored,
      skills: [{ id: 'cleave', level: 70, slot: 0, supports: [] }],
      extras: { tag: 'x' },
    };
    expect(withTrueLevels(current)).toBe(current);
  });

  test('a lower or equal number in extras.uncapped never lowers a level', () => {
    const shown = withTrueLevels({
      ...stored,
      extras: { uncapped: { skills: { cleave: 30 }, gear: { MainHand: 100 } } },
    });
    expect(shown.skills[0]?.level).toBe(40);
    expect(shown.gear[0]?.itemLevel).toBe(100);
  });

  test('whatever in extras.uncapped is not a level is left out', () => {
    expect(uncappedLevels({})).toEqual({ skills: new Map(), gear: new Map() });
    expect(uncappedLevels({ uncapped: 'yes' }).skills.size).toBe(0);
    expect(uncappedLevels({ uncapped: [1, 2] }).skills.size).toBe(0);
    const read = uncappedLevels({
      uncapped: {
        skills: { a: '70', b: 70.5, c: 0, d: -3, e: 1e9, f: 55 },
        gear: [118],
      },
    });
    expect([...read.skills]).toEqual([['f', 55]]);
    expect(read.gear.size).toBe(0);
  });
});
