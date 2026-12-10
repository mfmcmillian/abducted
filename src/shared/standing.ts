/**
 * Where a pilot stands on this week's leaderboard, in the words the results screen says it in
 * (src/client/ui.tsx `Results`). The server works out the place (src/server/leaderboardServer.ts
 * `standing`) and sends it when a round is handed in; the top ten arrive with the board itself.
 * Nothing of the engine in here: tests/standing.cjs reads the lines for every case.
 */
export interface WeekEntry {
  name: string
  score: number
  cows: number
  /** crew rank (src/shared/crew.ts) */
  rank: number
}

export interface Week {
  /** this week's top ten, best first */
  entries: WeekEntry[]
  /** last week's best round; '' when there was none */
  champion: string
  championScore: number
  /** this pilot's place this week (1 is first; 0: no round on the board yet) */
  place: number
  /** pilots on this week's board */
  pilots: number
  /** this pilot's best round this week */
  best: number
  /** the pilot one place above, and their score; '' for the leader and for a pilot not on the board */
  ahead: string
  aheadScore: number
  /** the server has said where this pilot stands since the round ended */
  known: boolean
  /** it has not yet, and it is still worth waiting */
  waiting: boolean
}

export const emptyWeek = (): Week => ({ entries: [], champion: '', championScore: 0, place: 0, pilots: 0, best: 0, ahead: '', aheadScore: 0, known: false, waiting: false })

/** 1ST, 2ND, 3RD, 4TH, 11TH, 21ST, 112TH. */
export function ordinal(n: number) {
  const tens = n % 100
  const end = tens >= 11 && tens <= 13 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] ?? 'TH'
  return `${n}${end}`
}

/** 46250 as 46,250. Done by hand: the scene's runtime has no locales, so toLocaleString there prints the bare digits. */
export const points = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

type Say = (text: string, ...args: (string | number)[]) => string
const plain: Say = (text, ...args) => args.reduce<string>((out, arg, i) => out.split(`{${i}}`).join(String(arg)), text)

export interface StandingLines {
  /** the place, in capitals */
  head: string
  /** how far the next place up is, or how far behind second place is */
  detail: string
  /** how the round just flown compares with this pilot's best of the week */
  note: string
  /** first place */
  lead: boolean
  /** still asking the server: `head` says so */
  pending: boolean
}

/**
 * What the results screen says about the week, for a round that scored `round`. `say` is the
 * client's translator (src/client/i18n.ts `t`); the tests leave it out.
 */
export function standingLines(w: Week, round: number, say: Say = plain): StandingLines {
  const none = { head: '', detail: '', note: '', lead: false, pending: false }
  if (!w.known) return w.waiting ? { ...none, head: say('Checking the weekly board...'), pending: true } : none
  if (w.place <= 0) return { ...none, head: say("NOT ON THIS WEEK'S BOARD YET"), detail: say('Any round with a cow in it puts you on it.') }
  const note = round < w.best ? say('Your best round this week is {0}.', points(w.best)) : round > 0 ? say('This round is your best this week.') : ''
  if (w.place === 1) {
    // the board's second row is whoever is chasing
    const second = w.entries[1]
    const gap = second ? w.best - second.score : 0
    const detail = !second ? say('Nobody else has flown this week.') : gap > 0 ? say('{0} ahead of {1} in 2ND', points(gap), second.name) : say('Level with {0} in 2ND', second.name)
    return { head: say('YOU LEAD THE WEEK'), detail, note, lead: true, pending: false }
  }
  const gap = w.aheadScore - w.best
  const above = ordinal(w.place - 1)
  return {
    head: say('{0} OF {1} THIS WEEK', ordinal(w.place), w.pilots),
    detail: gap > 0 ? say('{0} behind {1} in {2}', points(gap), w.ahead, above) : say('Level with {0} in {1}', w.ahead, above),
    note,
    lead: false,
    pending: false
  }
}
