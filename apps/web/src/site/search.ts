/** One page the search can find. */
export interface SearchEntry {
  readonly name: string;
  readonly kind: string;
  readonly path: string;
  /** More words to find it by: what its card says. */
  readonly text: string;
}

/** The game's icon of an entry (scripts/database/icons.py), 64 or 128 px wide: beside its page's own address. */
export const iconOf = (path: string, width: 64 | 128): string =>
  `/img${path}-${width}.webp`;

/** Lower case, no accents, an apostrophe gone and any other mark a space: `Hunter's Call` is `hunters call`. */
export const plain = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** How many typing errors a word of this length may have. */
const slack = (length: number): number => (length < 4 ? 0 : length < 8 ? 1 : 2);

/**
 * The fewest typing errors that turn `typed` into the start of `word`: a letter missing, added, changed, or two swapped.
 * The start, because the search answers while the word is still being typed.
 */
export const typos = (typed: string, word: string): number => {
  let before: number[] = [];
  let last = Array.from({ length: word.length + 1 }, (_, at) => at);
  for (let i = 1; i <= typed.length; i++) {
    const row = [i];
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1];
      let best = Math.min(
        (last[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (last[j - 1] ?? 0) + (same ? 0 : 1),
      );
      if (
        i > 1 &&
        j > 1 &&
        typed[i - 1] === word[j - 2] &&
        typed[i - 2] === word[j - 1]
      )
        best = Math.min(best, (before[j - 2] ?? 0) + 1);
      row.push(best);
    }
    before = last;
    last = row;
  }
  return Math.min(...last);
};

/** How well one typed word finds one entry: 0 is not at all. */
const wordScore = (
  typed: string,
  name: readonly string[],
  text: readonly string[],
): number => {
  if (name.includes(typed)) return 100;
  if (name.some((word) => word.startsWith(typed))) return 80;
  if (typed.length > 2 && name.some((word) => word.includes(typed))) return 50;
  const errors = Math.min(...name.map((word) => typos(typed, word)));
  if (errors <= slack(typed.length)) return 40 - 10 * errors;
  if (text.includes(typed)) return 15;
  return typed.length > 2 && text.some((word) => word.startsWith(typed))
    ? 10
    : 0;
};

/** The entries that hold every typed word, best first: a name counts before a card's words, and a typing error last. */
export const search = (
  entries: readonly SearchEntry[],
  typed: string,
  most = 12,
): readonly SearchEntry[] => {
  const query = plain(typed);
  if (query === '') return [];
  const words = query.split(' ');
  return entries
    .map((entry) => {
      const name = plain(entry.name);
      const names = name.split(' ');
      const text = plain(`${entry.kind} ${entry.text}`).split(' ');
      const scores = words.map((word) => wordScore(word, names, text));
      if (scores.includes(0)) return { entry, score: 0 };
      const whole = name === query ? 200 : name.startsWith(query) ? 100 : 0;
      return {
        entry,
        score: whole + scores.reduce((sum, one) => sum + one, 0),
      };
    })
    .filter(({ score }) => score > 0)
    .toSorted(
      (a, b) => b.score - a.score || (a.entry.name < b.entry.name ? -1 : 1),
    )
    .slice(0, most)
    .map(({ entry }) => entry);
};
