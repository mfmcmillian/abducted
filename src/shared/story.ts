/**
 * Story mode: each player's own way through the Antrom Valley story. No SDK imports: the
 * server, the client and the tests all load this file.
 *
 * The player is a local the ship beamed up by mistake, who would rather stay: the story is how
 * they go from "that is not a cow" to one of the crew. That is what they are told. What it is,
 * the radio's tapes say a chapter at a time (tools/radio-script.json): the crew are the people
 * taken before them, in suits, and the mistake was not one. It has six chapters, one for each
 * tape. A chapter is one goal, made of things the game already has (the pasture round, feeding
 * the black hole, golden cows, ship upgrades, kudos), in the order a new player meets them, and
 * every one of them can be done without leaving the saucer. Filing a chapter gets the player the next clipping from the crew's files,
 * an older front page of the Gazette (src/shared/gazette.ts), and puts the next tape on the
 * radio for that player, whatever the rest of the World has done. Filing the
 * sixth is the ending.
 *
 * Progress is counted from the moment a chapter opens and belongs to the wallet: the server
 * moves it on (src/server/kudosServer.ts) from events it has checked itself, and the client is
 * only told where the story stands. It pays nothing: kudos still come only from rounds, the
 * black hole and the ship's day.
 */

/** What a chapter counts. Each is something the server sees happen. */
export type GoalKind =
  /** cows fired at the black hole: a round's cows from the results screen, or one from the launcher by hand */
  | 'launched'
  /** cows brought back from a pasture round */
  | 'caught'
  /** cows of yours the black hole (or a raider) took */
  | 'fed'
  /** golden cows of yours the hole took */
  | 'golden'
  /** a part fitted to the ship (src/shared/ship.ts), or one already on it when the chapter opens */
  | 'fitted'
  /** kudos earned */
  | 'kudos'

export interface Chapter {
  /** the chapter's name: where the player stands with the crew */
  title: string
  kind: GoalKind
  need: number
  /** what to do: one short sentence, a single line on a phone */
  goal: string
  /** how, for someone who has not done it before */
  tip: string
}

/** What the first level of any ship part costs, as the chapter that asks for one says it (tests/story.cjs holds it to src/shared/ship.ts). */
export const PART_PRICE = 100

export const CHAPTERS: Chapter[] = [
  { title: 'Not a Cow', kind: 'launched', need: 1, goal: 'Fire your first cow at the black hole.', tip: 'Catch cows in a round, then press FEED THE BLACK HOLE when it ends.' },
  { title: 'Useful', kind: 'caught', need: 8, goal: 'Catch 8 cows in the pasture.', tip: 'Tap for one cow. Hold to widen the beam and take a herd.' },
  { title: 'Feeding Time', kind: 'fed', need: 8, goal: 'Feed the black hole 8 cows.', tip: 'FEED THE BLACK HOLE after a round fires every cow you caught.' },
  { title: 'The Gold One', kind: 'golden', need: 1, goal: 'Feed the black hole a golden cow.', tip: 'One cow turns gold twice a round. Catch it before it fades.' },
  { title: 'Kitted Out', kind: 'fitted', need: 1, goal: 'Fit a part to your saucer.', tip: `Any part's first level is ${PART_PRICE} kudos. Keys 1 to 4 after a round.` },
  { title: 'One of the Crew', kind: 'kudos', need: 300, goal: 'Earn 300 kudos, any way you know.', tip: 'A cow pays when you catch it and again when the hole eats it.' }
]

/** `chapter` is how many chapters are filed (0 to CHAPTERS.length); `n` is the count towards the open one. */
export interface StoryState {
  chapter: number
  n: number
}

/** Something that happened to one wallet, as counted by the server. */
export type StoryEvent = Partial<Record<GoalKind, number>>

const whole = (value: unknown, low: number, high: number) => {
  const n = Math.floor(Number(value))
  return Number.isFinite(n) ? Math.max(low, Math.min(high, n)) : low
}

/** A wallet's story from whatever was saved for it (nothing, for a wallet from before story mode). */
export function storyOf(saved?: Partial<StoryState> | null): StoryState {
  const chapter = whole(saved?.chapter, 0, CHAPTERS.length)
  const open = CHAPTERS[chapter]
  return { chapter, n: open ? whole(saved?.n, 0, open.need - 1) : 0 }
}

/** The chapter being played, or undefined when the story is over. */
export const openChapter = (state: StoryState): Chapter | undefined => CHAPTERS[state.chapter]

export const storyOver = (state: StoryState) => state.chapter >= CHAPTERS.length

/**
 * The story after `event`. `filed` is the chapter this event completed, if it did. One event
 * files at most one chapter and what is left over does not carry into the next, so every
 * chapter is played from its own beginning.
 */
export function storyStep(state: StoryState, event: StoryEvent): { state: StoryState; filed: Chapter | null } {
  const open = openChapter(state)
  const gained = open ? whole(event[open.kind], 0, 1e9) : 0
  if (!open || gained <= 0) return { state, filed: null }
  if (state.n + gained >= open.need) return { state: { chapter: state.chapter + 1, n: 0 }, filed: open }
  return { state: { chapter: state.chapter, n: state.n + gained }, filed: null }
}

/** '3 of 8', or '' for a goal that is a single thing to do. */
export function progressText(state: StoryState) {
  const open = openChapter(state)
  return open && open.need > 1 ? `${state.n} of ${open.need}` : ''
}
