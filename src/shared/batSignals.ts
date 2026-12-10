/**
 * Community bat signals: the timing and the words, with no SDK imports so the tests can load
 * this file directly. A bat signal is a reference a UFO community recognises at a glance; the
 * source research is the DR-001 workbook and the agreed set is in docs/V1-DIRECTION.md and
 * design/gdd.md section 10. Everything here is fiction spoken by the ship: no real witness,
 * case or footage is presented as fact, and no line uses an em dash.
 */

// ---- Disclosure in two weeks -------------------------------------------------------------
//
// A briefing that is always a fortnight away. The board counts a fake fourteen days down in a
// few minutes, reaches zero, postpones itself by two weeks and starts again. It runs off the
// wall clock so everyone aboard watches the same postponement, and it touches no game state.

export const DISCLOSURE = {
  /** one whole cycle, countdown plus the postponed card (real seconds) */
  periodSeconds: 480,
  /** how long the postponed card stays up at the end of a cycle */
  postponedSeconds: 20,
  /** the last stretch of the countdown ticks in real seconds, so the zero can be watched */
  finalSeconds: 10,
  /** what the board claims is left at the start of a cycle: two weeks */
  fakeSeconds: 14 * 86400,
  /** postponements are counted from the 1947 press release, the first one */
  sinceMs: Date.UTC(1947, 6, 8)
}

export interface DisclosureState {
  /** true while the postponed card is showing */
  postponed: boolean
  /** seconds the board claims are left (0 while postponed) */
  left: number
  /** how many times the briefing has been postponed so far */
  count: number
}

export function disclosureState(nowMs: number): DisclosureState {
  const d = DISCLOSURE
  const s = (nowMs - d.sinceMs) / 1000
  const cycle = Math.floor(s / d.periodSeconds)
  const into = s - cycle * d.periodSeconds
  const running = d.periodSeconds - d.postponedSeconds
  if (into >= running) return { postponed: true, left: 0, count: cycle + 1 }
  const realLeft = running - into
  const left =
    realLeft <= d.finalSeconds
      ? realLeft
      : d.finalSeconds + ((realLeft - d.finalSeconds) / (running - d.finalSeconds)) * (d.fakeSeconds - d.finalSeconds)
  return { postponed: false, left, count: cycle }
}

const two = (n: number) => (n < 10 ? '0' : '') + n

/** 1209600 -> '14d 00h 00m 00s' */
export function formatDisclosure(left: number) {
  const s = Math.max(0, Math.ceil(left))
  return `${two(Math.floor(s / 86400))}d ${two(Math.floor((s % 86400) / 3600))}h ${two(Math.floor((s % 3600) / 60))}m ${two(s % 60)}s`
}

/** 5221304 -> '5,221,304' (the scene runtime has no reliable toLocaleString) */
export function formatCount(n: number) {
  const digits = String(Math.max(0, Math.floor(n)))
  let out = ''
  for (let i = 0; i < digits.length; i++) out += (i > 0 && (digits.length - i) % 3 === 0 ? ',' : '') + digits[i]
  return out
}

// ---- Roswell 1947 / crash retrieval --------------------------------------------------------
//
// One classified crate and an archive that cannot keep its story straight. Entries unlock with
// the shared cosmos tier, one per tier, so the contradictions pile up as the crew feeds the hole.

export const ARCHIVE_ENTRIES: { text: string; stencil: string }[] = [
  { text: 'Archive entry 1. Crate recovered 1947, New Mexico desert. Contents: one weather balloon.', stencil: 'CONTENTS:\nWEATHER BALLOON' },
  { text: 'Archive entry 2. Correction. Contents: not a weather balloon. Disregard entry 1.', stencil: 'CONTENTS:\nNOT A WEATHER BALLOON' },
  { text: 'Archive entry 3. No crate was recovered in 1947. Disregard this crate.', stencil: 'THIS CRATE\nDOES NOT EXIST' },
  { text: 'Archive entry 4. Crash retrieval is not a function of this ship. Contents: cattle feed.', stencil: 'CONTENTS:\nCATTLE FEED' },
  { text: 'Archive entry 5. Entries 1 to 4 are missing. Do not open the crate. Continue loading.', stencil: 'CONTENTS:\n[REDACTED]' }
]

/** How many archive entries a World at this cosmos tier can read. */
export function archiveUnlocked(tier: number) {
  return Math.max(1, Math.min(ARCHIVE_ENTRIES.length, Math.floor(tier) + 1))
}

export const ARCHIVE_SEALED = { text: 'Further entries are sealed. Feed the black hole to declassify them.', stencil: 'CONTENTS:\n[SEALED]' }

/**
 * What the crate shows after one more click. `cursor` is the step shown last (-1 before the
 * first click). Returns the next step and the entry for it; the sealed notice takes the last
 * step for as long as some entries are still locked.
 */
export function archiveStep(cursor: number, tier: number) {
  const open = archiveUnlocked(tier)
  const steps = open < ARCHIVE_ENTRIES.length ? open + 1 : open
  const next = (cursor + 1) % steps
  return { cursor: next, entry: next < open ? ARCHIVE_ENTRIES[next] : ARCHIVE_SEALED }
}

// ---- Tic Tac / FLIR ------------------------------------------------------------------------
//
// The ship's tracker during the first seconds of the Earth zoom: a lock box, a small white
// capsule and an operator who does not know what he is looking at. The capsule leaves faster
// than the box can follow, and the log files it as nothing. The joke is on the explanation.

export const FLIR = {
  /** the overlay starts this long into the flight, once the launch white-out has cleared */
  from: 0.8,
  seconds: 8,
  /** when the capsule accelerates out of the frame */
  boltAt: 5.9,
  lines: [
    { at: 0, text: 'IR TRACK  ·  WHITE HOT' },
    { at: 1.2, text: 'CONTACT: SMALL WHITE CAPSULE' },
    { at: 2.8, text: 'NO WINGS. NO EXHAUST. NO COWS.' },
    { at: 4.4, text: 'WHAT AM I SEEING?' },
    { at: 6.2, text: 'LOCK LOST. LOGGED AS NOTHING. CONTINUE DESCENT.' }
  ]
}

/** The caption for `t` seconds into the tracking shot; '' outside it. */
export function flirLine(t: number) {
  if (t < 0 || t >= FLIR.seconds) return ''
  let text = ''
  for (const line of FLIR.lines) if (line.at <= t) text = line.text
  return text
}

// ---- ayy lmao ------------------------------------------------------------------------------

export const GREY = {
  /** the phrase is the whole joke: keep it exact */
  line: 'ayy lmao',
  /** seconds between reactions on one client */
  cooldownSeconds: 240,
  /** the beat between a raider vaporising a cow and the Grey looking in */
  delaySeconds: 1.2,
  riseSeconds: 0.5,
  holdSeconds: 3.5,
  dropSeconds: 0.35
}
