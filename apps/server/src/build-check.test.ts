import { describe, expect, it } from 'bun:test';
import { ruinContradiction } from './boards/build-check.js';

describe("decision 313: a Ruin board's score against the save", () => {
  const ruin = { key: 'ruin', season: 1 };
  const ruin25 = { key: 'ruin25', season: 1 };
  const facts = {
    ruinSeason: 1,
    ruinSeasonBest: 30,
    ruinSeasonFastestMs: 400_000,
  };
  it('takes the season best and anything slower than its fastest', () => {
    expect(ruinContradiction(ruin, 30, facts)).toBeUndefined();
    expect(ruinContradiction(ruin25, 400_000, facts)).toBeUndefined();
    expect(ruinContradiction(ruin25, 500_000, facts)).toBeUndefined();
  });
  it('flags more than the season holds, or another season', () => {
    expect(ruinContradiction(ruin, 31, facts)).toContain('is 30');
    expect(ruinContradiction(ruin25, 399_999, facts)).toContain('400000');
    expect(ruinContradiction({ key: 'ruin', season: 2 }, 1, facts)).toContain(
      'season 2 is 0',
    );
    expect(
      ruinContradiction(ruin25, 400_000, { ...facts, ruinSeasonFastestMs: 0 }),
    ).toContain('no Ruin 25 clear');
  });
  it('contradicts nothing from a checker before the record, or on another board', () => {
    expect(ruinContradiction(ruin, 200, {})).toBeUndefined();
    expect(
      ruinContradiction({ key: 'marks', season: 0 }, 99, facts),
    ).toBeUndefined();
  });
});
