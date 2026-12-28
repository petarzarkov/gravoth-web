import {
  BOARDS,
  RUIN_SEASON,
  boardOfGameKey,
  gameBoardKey,
  hardcoreTitle,
  isFrozen,
  seasonOf,
  type BoardDefinition,
} from '@gravoth/contracts/constants';
import type { BoardView } from '@gravoth/contracts';

/** What each board counts, for its page and its description (the game's own rules, `Gravoth.Core.Feats.Boards`). */
const ABOUT: Readonly<Record<string, string>> = {
  pit_floor:
    'The deepest floor of the Bone Pit a hero cleared, from the time before the Pit became six trials.',
  chart_tier:
    'The highest tier of chart a hero cleared, from tier 1 to tier 16.',
  map_s16:
    "The fastest clear of a tier 16 chart's map, from the first step inside to its boss's death.",
  marks:
    'The most Marks a hero has earned. Marks are what a hero keeps earning after the last level, 70.',
  first_voice:
    "The fastest win over the First Voice, the boss at the atlas's sealed centre.",
  ruin: 'The highest Ruin a hero has cleared this season. The Ruin is a dial on tier 16 charts that raises the challenge step by step, without end.',
  ruin25:
    'The fastest clear of a chart at Ruin 25 or higher this season. The Ruin is a dial on tier 16 charts that raises the challenge step by step.',
};

export const aboutBoard = (key: string): string => {
  const about = ABOUT[key] ?? '';
  return isFrozen(key)
    ? `${about} This board is closed: its records stand, and no new one lands on it.`
    : about;
};

/** A board with one of its seasons: the boards that have a page. A seasonal board keeps a page for every season so far. */
export interface SiteBoard {
  readonly board: BoardDefinition;
  readonly season: number;
  /** The key in its address, `ruin_s1`. */
  readonly gameKey: string;
}

const ALL: readonly SiteBoard[] = BOARDS.flatMap((board) =>
  seasonOf(board) === 0
    ? [{ board, season: 0, gameKey: board.key }]
    : Array.from({ length: RUIN_SEASON }, (_, at) => ({
        board,
        season: RUIN_SEASON - at,
        gameKey: gameBoardKey(board.key, RUIN_SEASON - at),
      })),
);

/** This season's boards, then the lasting ones, then past seasons, then the closed ones. */
const place = ({ board, season }: SiteBoard): number =>
  isFrozen(board.key) ? 3 : season === 0 ? 1 : season === RUIN_SEASON ? 0 : 2;

export const SITE_BOARDS: readonly SiteBoard[] = ALL.toSorted(
  (a, b) => place(a) - place(b),
);

/** The board an address names (`ruin_s1`, `hc_ruin_s1`), or undefined when no board has that key. */
export const siteBoardOf = (gameKey: string): SiteBoard | undefined => {
  const found = boardOfGameKey(gameKey);
  return found === null
    ? undefined
    : SITE_BOARDS.find(
        ({ board, season }) =>
          board.key === found.key && season === found.season,
      );
};

/** A board's page: a season's board by the game's seasonal key (decision 313: `/boards/ruin_s1`), which names its season. */
export const boardHref = (
  board: Pick<BoardView, 'key' | 'hardcore'> & { season?: number },
) =>
  `/boards/${gameBoardKey(board.key, board.season ?? 0)}${board.hardcore ? '?hardcore=true' : ''}`;

/** What the page can say of a board before the server answers: everything but its records. */
export const boardViewOf = (
  { board, season }: SiteBoard,
  hardcore: boolean,
): Pick<
  BoardView,
  'key' | 'title' | 'sort' | 'format' | 'season' | 'hardcore' | 'frozen'
> => ({
  key: board.key,
  title: hardcore ? hardcoreTitle(board.title) : board.title,
  sort: board.sort,
  format: board.format,
  season,
  hardcore,
  frozen: isFrozen(board.key),
});
