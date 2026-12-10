import { CREW_RANKS, rankFor, toNextRank } from './crew'
import { CHAPTERS, PART_PRICE } from './story'

/**
 * The objective: what this player is working towards and the one thing to do about it right
 * now. No SDK imports: the client and the tests both load this file.
 *
 * The HUD's tracker (client/ui.tsx `Tracker`) prints it at the top of the screen for everyone,
 * all the time they are on the ship, and the sign and floor lights (client/onboarding.ts) stand
 * where `place` is. It is worked out from what the client already knows (the open chapter, what
 * is in the player's hands, the cargo bay, the cows outside), so it changes the moment they do.
 *
 * What is being worked towards is the open chapter of the story (shared/story.ts); once the
 * story is over it is the crew's daily target, then the next rank, so there is always one.
 *
 * The round is the game, so on the ship the next step is nearly always a round (PLAY on the dock,
 * or the pod it leads to): a round's cows are fed to the black hole from its results screen. Nobody is sent to the cargo bay. A player who has
 * picked a cow up by choice is still told where it goes.
 */

/** Where on the ship the next step is done, or '' when it is not a place (the dock, or waiting). */
export type Place = 'pod' | 'cargo' | 'launcher' | ''

/** What the client knows about this player. Everything defaults to a player nothing is known about yet. */
export interface Standing {
  /** the server has said where the story stands */
  story: boolean
  /** chapters filed, and the count towards the open one */
  chapter: number
  progress: number
  carrying: boolean
  carryingRare: boolean
  /** cows this player can take from the cargo bay, and how many of those are golden */
  cargo: number
  rare: number
  /** this player's cows floating outside, and how many of those are golden */
  outside: number
  goldOutside: number
  /** everybody's cows floating outside */
  floating: number
  kudos: number
  earned: number
  holeCalled: boolean
  nextHoleIn: number
  day: { target: number; fed: number; done: boolean }
}

export interface Objective {
  /** small capitals over the goal: which chapter, or what else is being worked towards */
  head: string
  /** the same in less room, for a narrow screen */
  short: string
  goal: string
  /** '3 / 8', or '' for a goal that is one thing */
  count: string
  /** 0..1 for the bar */
  part: number
  /** the next thing to do, in one or two short sentences */
  step: string
  place: Place
  /** a chapter of the story is open: the player is still being shown the way round */
  guided: boolean
}

const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds))
  return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`
}

interface Step { step: string; place: Place }

const POD: Step = { step: 'Press PLAY to fly a round. Feed the black hole when it ends.', place: 'pod' }
const LAUNCHER: Step = { step: 'Carry your cow to the launcher and press E to fire it.', place: 'launcher' }

/** The loop itself: what is in your hands goes to the launcher, and otherwise it is back to the pasture. */
function loop(s: Standing): Step {
  return s.carrying ? LAUNCHER : POD
}

/** The next step towards the open chapter. Each chapter counts a different thing (shared/story.ts), so each has its own way there. */
function next(s: Standing): Step {
  const open = CHAPTERS[s.chapter]
  const base = loop(s)
  if (!s.story || !open) return base
  const wait = s.holeCalled ? 'any moment' : 'in ' + clock(s.nextHoleIn)
  switch (open.kind) {
    case 'fed':
      if (s.carrying || s.outside <= 0) return base
      return { step: `Your cows are outside. The black hole takes them ${wait}. Catch more meanwhile.`, place: 'pod' }
    case 'golden':
      if (s.carryingRare) return { step: 'Carry your golden cow to the launcher and press E to fire it.', place: 'launcher' }
      if (s.carrying) return base
      if (s.goldOutside > 0) return { step: `Your golden cow is outside. The black hole takes it ${wait}.`, place: '' }
      return { step: 'Press PLAY. Twice a round one cow turns gold: catch it, then feed the black hole.', place: 'pod' }
    case 'fitted':
      if (s.carrying) return base
      if (s.kudos >= PART_PRICE) return { step: 'Open SHIP on the dock and fit a part to your saucer.', place: '' }
      return { step: `A part costs ${PART_PRICE} kudos, you have ${s.kudos}. Press PLAY and fly a round to earn more.`, place: 'pod' }
    default:
      return base
  }
}

export function objective(s: Standing): Objective {
  const o = working(s)
  return { ...o, short: o.short || o.head, ...next(s) }
}

/** What is being worked towards: the open chapter, or after the story the crew's day, then the next rank. */
function working(s: Standing): Omit<Objective, 'step' | 'place' | 'short'> & { short?: string } {
  const open = s.story ? CHAPTERS[s.chapter] : undefined
  if (open) {
    const count = open.need > 1 ? `${s.progress} / ${open.need}` : ''
    return { head: `CHAPTER ${s.chapter + 1} OF ${CHAPTERS.length}  /  ${open.title.toUpperCase()}`, short: `CHAPTER ${s.chapter + 1}  /  ${open.title.toUpperCase()}`, goal: open.goal, count, part: Math.min(1, s.progress / open.need), guided: true }
  }
  // before the server has spoken there is only the loop to point at
  if (!s.story) return { head: 'NIGHT SHIFT', goal: 'Catch cows and feed them to the black hole.', count: '', part: 0, guided: false }
  // the story is over: the crew's day, then the next rank
  if (s.day.target > 0 && !s.day.done) {
    return { head: "TODAY'S CREW TARGET", goal: 'Feed the black hole with the whole crew.', count: `${s.day.fed} / ${s.day.target}`, part: Math.min(1, s.day.fed / s.day.target), guided: false }
  }
  const rank = rankFor(s.earned)
  const left = toNextRank(s.earned)
  if (left > 0) {
    const from = CREW_RANKS[rank].at
    return { head: `NEXT RANK  /  ${CREW_RANKS[rank + 1].name.toUpperCase()}`, goal: `Earn ${left.toLocaleString('en-US')} more kudos.`, count: '', part: (s.earned - from) / (CREW_RANKS[rank + 1].at - from), guided: false }
  }
  return { head: 'NIGHT SHIFT', goal: 'Keep the black hole fed.', count: '', part: 1, guided: false }
}
