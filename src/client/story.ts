import { engine } from '@dcl/sdk/ecs'
import { EDITIONS, editionFor } from '../shared/gazette'
import { CHAPTERS, storyOf } from '../shared/story'
import { t } from './i18n'
import { RADIO_EPISODES } from './radioScript'
import { playGlobal, SFX } from './sfx'
import { tutorialEnding } from './tutorialEnding'
import { hubUi, hud, kudosHud, storyHud, upgradeHud, zoomUi } from './ui'

/**
 * Story mode, client side (the rules are in src/shared/story.ts, the count is the server's).
 *
 * The server sends where this player's story stands with every wallet update. This keeps the
 * dock's story strip in step and, when a chapter has just been filed, says so once: a note at
 * the top of the screen and a chime, held back until nothing else has the screen, so it never
 * lands on a round, a cinematic or the draw. The note only tells; the new page (an older
 * clipping from the crew's files, or at the end this morning's paper) is read by choice, from
 * the dock, and is the front page on the next arrival.
 *
 * The one time the paper opens by itself is the ending, after the last chapter's note, when
 * the player is standing free with empty hands.
 *
 * With the TV as the game's menu (ui.tsx hubUi) there is no note: a chapter filed is the news
 * anchor's headline until the paper is read, PAPER on the menu turns gold, and the chime is
 * heard when the player is back at the menu. The ending opens the paper there.
 */

const NOTE_SECONDS = 10

/** the note has not had its chime yet */
let chimeDue = false
/** the last edition has been printed and not shown yet */
let endingDue = false

const free = () => !zoomUi.active && hud.mode === 'hidden' && !upgradeHud.cinematic

/** Called for every wallet update from the server (client/cargo.ts). */
export function syncStory(chapter: number, progress: number) {
  const state = storyOf({ chapter, n: progress })
  const known = storyHud.synced
  const before = storyHud.chapter
  storyHud.chapter = state.chapter
  storyHud.progress = state.n
  storyHud.synced = true
  // the first word from the server is where the story already was, not news
  if (!known || state.chapter <= before) return
  const filed = state.chapter
  const next = CHAPTERS[filed]
  const entry = RADIO_EPISODES[filed]
  storyHud.unread = true
  storyHud.banner.title = t('CHAPTER {0} FILED  /  NEW FRONT PAGE ON THE DOCK', filed)
  storyHud.banner.short = t('CHAPTER {0} FILED', filed)
  storyHud.banner.lines = ['"' + t(EDITIONS[editionFor(filed)].headline) + '"']
  // the tape is offered at the foot of the screen at the same moment, with the key that plays it (client/radio.ts)
  if (entry) storyHud.banner.lines.push(t('New tape on the bench by the door: "{0}"', t(entry.title)))
  storyHud.banner.lines.push(next ? t('Next: {0}', t(next.goal)) : t('That was the last chapter. The night shift goes on.'))
  storyHud.banner.left = NOTE_SECONDS
  chimeDue = true
  if (!next) endingDue = true
}

function system(dt: number) {
  if (hubUi.on) {
    if (!hubUi.atMenu()) return
    storyHud.banner.left = 0
    if (chimeDue) {
      chimeDue = false
      playGlobal(SFX.ringChime, 0.7)
    }
    if (endingDue && storyHud.onRead(true)) endingDue = false
    return
  }
  if (!free()) return
  const note = storyHud.banner
  if (note.left > 0) {
    if (chimeDue) {
      chimeDue = false
      playGlobal(SFX.ringChime, 0.7)
    }
    note.left = Math.max(0, note.left - dt)
    return
  }
  // The ending: the last edition is put in the player's hands, once, when they have none full
  if (endingDue && !kudosHud.carrying && !tutorialEnding.active && storyHud.onRead(true)) endingDue = false
}

export function initStory() {
  engine.addSystem(system)
}
