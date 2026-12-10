/**
 * The tapes on the bench by the door: which of them a player has, which one plays next and what
 * the recorder's counter reads. No SDK imports: the client and the tests both load this file.
 *
 * There are seven cassettes. Six are the story (tools/radio-script.json), numbered and named in
 * marker on a strip of masking tape; tape n is on the bench once the player has filed chapter
 * n - 1 of their story (src/shared/story.ts) or the whole World has fed the black hole that far
 * (src/shared/cosmos.ts), whichever comes first, so the first is there from the start. The
 * seventh has nothing written on it (the cargo check, client/missingTime.ts) and is there from
 * the start as well. In a list of tapes the six come first, in order, and the blank one last.
 */

export interface TapeCue {
  who: string
  text: string
  at: number
  seconds: number
}

export interface Tape {
  id: string
  title: string
  /** how far the player's story or the World's feeding has to have got for it to be on the bench */
  tier: number
  src: string
  seconds: number
  cues: TapeCue[]
}

/**
 * `new`: it has turned up since the player arrived and they have not played it through.
 * `have`: on the bench. `playing`: in the recorder, running. `missing`: not on the bench yet.
 */
export type SlotState = 'new' | 'have' | 'playing' | 'missing'

export interface TapeSlot {
  /** index into the list of tapes */
  tape: number
  state: SlotState
  /** 1 to 6 for a tape of the story, 0 for the one with nothing written on it */
  number: number
  /** missing: the chapter of the story that puts it on the bench when it is filed */
  chapter: number
  /** missing: that chapter is the one the player is on */
  open: boolean
}

/**
 * What is written on a cassette: '02' and 'Day two' from '02 / Day two'. Both empty for the blank
 * one, whose title ('Cargo check / Missing time') is what the code calls it, not something on it.
 */
export function written(tape: Tape) {
  const numbered = /^(\d+) \/ (.+)$/.exec(tape.title)
  return numbered ? { number: numbered[1], name: numbered[2] } : { number: '', name: '' }
}

/** The bench as it stands: one slot a tape, in the order they are listed. */
export function shelf(tapes: Tape[], at: { reach: number; chapter: number; fresh: number[]; playing: number }): TapeSlot[] {
  let number = 0
  return tapes.map((tape, i) => {
    const story = written(tape).name !== ''
    if (story) number++
    const missing = tape.tier > at.reach
    return {
      tape: i,
      state: missing ? 'missing' : at.playing === i ? 'playing' : at.fresh.includes(i) ? 'new' : 'have',
      number: story ? number : 0,
      chapter: missing ? tape.tier : 0,
      open: missing && at.chapter === tape.tier - 1
    }
  })
}

/**
 * The tape to reach for: the one in the recorder; failing that the lowest new one; failing that
 * the one after the last played (round to the first again); and for someone who has played
 * nothing this visit, the latest tape of the story they have. -1 if there is none at all.
 */
export function upNext(slots: TapeSlot[], last: number) {
  const have = slots.filter((s) => s.state !== 'missing')
  if (!have.length) return -1
  const playing = have.find((s) => s.state === 'playing')
  if (playing) return playing.tape
  const fresh = have.find((s) => s.state === 'new')
  if (fresh) return fresh.tape
  const at = have.findIndex((s) => s.tape === last)
  if (at >= 0) return have[(at + 1) % have.length].tape
  const story = have.filter((s) => s.number > 0)
  return (story.length ? story[story.length - 1] : have[0]).tape
}

/** The slot `by` places along from `from`, round the ends: every slot can be looked at, the missing ones too. */
export function step(slots: TapeSlot[], from: number, by: number) {
  const n = slots.length
  if (!n) return -1
  const at = Math.max(0, slots.findIndex((s) => s.tape === from))
  return slots[(((at + by) % n) + n) % n].tape
}

/** What a line of the tape prints: the words, without the recorder's own [REC ...] stamp. */
export const spoken = (cue: TapeCue) => cue.text.replace(/\[REC [^\]]*\]\s*/g, '')

/** A line that is a noise and not somebody speaking: '[Two knocks from inside the hatch]'. */
export const isSound = (cue: TapeCue) => /^\[[^\]]*\]$/.test(spoken(cue))

/** How long a line stays up after it has been said, if the next has not started. */
export const LINGER = 0.5

/** The line being said `t` seconds into a tape, or null between lines. */
export function cueAt(tape: Tape, t: number): TapeCue | null {
  let on: TapeCue | null = null
  for (const cue of tape.cues) if (cue.at <= t) on = cue
  return on && t < on.at + on.seconds + LINGER ? on : null
}

const two = (n: number) => (n < 10 ? '0' : '') + n

/** '0:07' */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  return Math.floor(s / 60) + ':' + two(s % 60)
}

/**
 * The counter on the blank tape, which was recorded with the clock showing: it starts at
 * 02:14:00 and, `jumpAt` seconds in, is suddenly eleven minutes later. Nobody on the tape notices.
 */
export function recClock(t: number, jumpAt: number) {
  const s = Math.max(0, Math.floor(t < jumpAt ? t : t - jumpAt))
  const minute = (t < jumpAt ? 14 : 25) + Math.floor(s / 60)
  return 'REC 02:' + two(minute) + ':' + two(s % 60)
}
