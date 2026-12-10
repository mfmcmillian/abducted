/**
 * Where everything sits on the pasture leaderboard (src/client/game.ts `createLeaderboard`), with
 * nothing of the engine in it: the board's picture is drawn from these numbers
 * (tools/scoreboard-art.cjs) and the test measures them (tests/scoreboard.cjs).
 *
 * The board fills three window panes, sill to head. It used to fill one, scaled to half size, with
 * letters a fifth of the size these are. On the left is a title column: the name, a saucer, last
 * week's champion and when the week ends. It is on the side the pod stands in front of, so from the
 * middle of the deck the pod hides the picture and not the scores. The ten rows have the rest.
 *
 * Metres, x from the middle of the board (the reader's right is +x), y up from its bottom edge.
 */
export const SCORE_BOARD = {
  /** window panes the board covers */
  panes: 3,
  rows: 10,
  /** width of the title column */
  title: 4.4,
  /** the frame round the picture */
  rim: 0.22,
  rowPitch: 0.62,
  rowHigh: 0.52,
  /** letters of a pilot's name that are shown */
  nameLetters: 12,
  /** letters of the champion's name that fit the title column */
  championLetters: 13,
  /** TextShape font sizes */
  type: { row: 4.1, crew: 2.4, head: 2.6, empty: 3.4, championLabel: 2.1, champion: 3.2, note: 1.5 },
  /**
   * How wide a TextShape sets, at most: metres for each character for each unit of font size. A
   * TextShape's em is a tenth of a metre for each unit of font size; a monospace letter is 0.5 to 0.6
   * of an em wide and a sans-serif capital about 0.65 on average, and these allow a quarter more. The
   * columns are sized with them so nothing runs into its neighbour.
   */
  advance: { mono: 0.075, sans: 0.078 },
  /** capital letters stand about 0.7 of an em tall */
  capital: 0.07,
  /** the one-pane board this replaced: font size 1.7 on a layout drawn at about half scale */
  before: { type: 1.7, scale: 0.503, width: 5.28 }
}

export function scoreBoardLayout(w: number, h: number) {
  const B = SCORE_BOARD
  const a = B.advance.mono * B.type.row
  const left = -w / 2
  const divider = left + B.title
  const rowsLeft = divider + 0.36
  const rowsRight = w / 2 - B.rim - 0.26
  const rank = rowsLeft
  const name = rank + 4.6 * a
  const crew = name + (B.nameLetters + 0.8) * a
  const cows = rowsRight
  const score = cows - 4.5 * a
  const headY = h - B.rim - 0.42
  const firstRow = headY - 0.66
  return {
    w,
    h,
    divider,
    /** the strips behind the rows */
    stripLeft: rowsLeft - 0.16,
    stripRight: rowsRight + 0.1,
    /** left edges of the rank, name and crew rank; right edges of the score and the cows */
    rank,
    name,
    crew,
    score,
    cows,
    headY,
    rowY: (i: number) => firstRow - i * B.rowPitch,
    /** the middle of the rows, for the line an empty board shows */
    rowsMiddle: (rowsLeft + rowsRight) / 2,
    rowsWidth: rowsRight - rowsLeft,
    /** the title column: its middle, how wide its words can be, and where they go */
    titleX: left + B.title / 2,
    titleWidth: B.title - 2 * (B.rim + 0.2),
    championLabelY: 3.0,
    championY: 2.42,
    championScoreY: 1.84,
    noteY: [1.14, 0.8]
  }
}
