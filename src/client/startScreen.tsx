import { engine, InputAction, InputModifier, inputSystem, PointerEventType, PointerLock } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { clipping, COLLECTED, dateline, Edition, EDITIONS, editionFor, GAZETTE, MISSING, notice, tally, WITNESSES } from '../shared/gazette'
import { HOW_TO_PLAY } from '../shared/howToPlay'
import { OPENER, openerPicture, openerVoice } from '../shared/opener'
import { shipShelf } from '../shared/ship'
import { points } from '../shared/standing'
import { CHAPTERS, storyOf } from '../shared/story'
import { t } from './i18n'
import { duckMusic } from './music'
import { RADIO_EPISODES } from './radioScript'
import { narrate, playGlobal, SFX } from './sfx'
import { nowPlaying, tapeUi } from './tapeDeck'
import { CHROME as UI, cycleMusic, framed, houseUi, hubClue, HubPage, type HubPageId, hubUi, hud, hudLayout, kudosHud, musicLabel, startUi, storyHud, tapesHud, toast, upgradeHud, zoomUi } from './ui'

/**
 * The paper: the front page of the Antrom Valley Gazette (src/shared/gazette.ts). It is the
 * start screen, the story so far, the back issues and the ending, all on one sheet.
 *
 * On arrival it is the first thing a player sees and it does three jobs at once. It sets up
 * the story (the edition for the chapter of their own story they have reached), it says what to
 * do next (the corner box: what witnesses saw on the first page, the open chapter's assignment
 * after that), and it gives the scene a moment to draw in behind it.
 *
 * The player is a local who goes out to look at the light and is beamed up by mistake: going
 * outside is what gets a player taken, and the opening is lived in that order
 * (`stage`; src/shared/opener.ts has the words):
 *   1. 'start'   the start screen: the key art, the wordmark and ENTER. Nothing plays until it is
 *                pressed, and the music is off until the player is on the ship.
 *   2. 'house'   the street in the morning: the player walks up to their house and we follow
 *                them in, across the living room, to the TV (client/earthZoom.ts, houseUi)
 *   3. 'reel'    on the TV, the morning news: the anchor at his desk, and beside him three
 *                exhibits that say what is going on (cattle are being taken, the county office
 *                says otherwise, a ship feeds them to a black hole), each a picture with a
 *                narrator's line under it and the official explanation stamped on it. About
 *                twenty seconds.
 *   4. 'menu'    the same broadcast: the exhibits draw back over the anchor's shoulder and go
 *                on turning there, the reel's last line is printed under him (the county
 *                office says to stay indoors; for a player who has fired a cow before, a local
 *                resident has been returned again), and COMING UP, three buttons, comes up
 *                beside him. GO OUTSIDE, HOW TO PLAY (read there and put down again), READ THE
 *                PAPER. E, F or a click skips the walk and the reel to here.
 *   5. 'paper'   only if asked for: the kitchen table, with the paper on it. Its own GO OUTSIDE
 *                does what the menu's does; F or BACK puts it down again.
 *   6. 'taken'   GO OUTSIDE: the ship is heard, its light comes down (on the living room, or on
 *                the table, which falls away below), the ship says what it has caught ("That is
 *                not a cow.") and the screen whites out (TAKEN.total seconds; E or F cuts it
 *                short)
 *   7. 'beam'    the white clears on the ship, in its tractor beam (client/arrival.ts)
 *   8. 'aboard'  the beam sets them down and the music comes on. A player who has not fired a
 *                cow yet, and did not read HOW TO PLAY from the menu, is shown it here
 *                (src/shared/howToPlay.ts) as their briefing: the four steps of the loop, each
 *                with a picture and its control, in plain words. START PLAYING puts it down,
 *                and the ship puts a player who has not played yet straight into the pod for
 *                their first round (startUi.onFly, client/game.ts): the deck is where they
 *                come back to, by choice. Anyone else is given the deck.
 * The paper sets the scene; it does not teach the game, and the inside of the ship is not shown
 * until the player has been taken to it. The same HOW TO PLAY sheet opens any time from the dock's
 * button and from the crew guide by the door (ui.tsx, startUi.onGuide).
 *
 * Later the paper is opened from the dock (ui.tsx, storyHud.onRead) to read the new edition or
 * leaf back through the ones already filed, and once, by client/story.ts, for the ending.
 *
 * Both are full screen: generated art covers the screen from edge to edge (a farmhouse table
 * under the paper, the ship's deck behind HOW TO PLAY) and nothing of the scene shows through.
 *
 * While a sheet is up the player stands still. From the first frame until they stand free on
 * the deck nothing else may take the screen (zoomUi.active is the scene-wide "a cinematic owns
 * the screen" flag) and toasts wait (ui.tsx holds them while startUi.arriving), so the welcome
 * line is said when the player can act on it, not behind the paper or the beam.
 *
 * It can always be left: the button, or E, or F. It never waits on the server; if the player's
 * story has not arrived after WAIT_FOR_NEWS seconds it prints the first edition, and reprints
 * the right one if the word comes while the page is still up.
 *
 * THE TV AS THE MENU (ui.tsx hubUi, the owner's direction of 2026-12-09). When it is on, which
 * is how the scene runs, the player is never set down on the ship and stages 7 and 8 are not
 * used. The menu on the TV is the whole game's menu:
 *   GO OUTSIDE       taken as above, then straight into the pod and up for a round (client/game.ts).
 *                    When the round is left the TV is on again ('away' is the stage in between).
 *   LAUNCH ALL COWS  the cargo bay's cows go to the black hole; the shot of it, then the TV again.
 *   SHIP, SUITS, BOARD, CREW   a page each, over the broadcast (ui.tsx HubPage)
 *   TAPES            the bench, over the whole screen (client/tapeDeck.tsx); a tape that is
 *                    playing is printed under the anchor
 *   PAPER            the table, with every edition filed so far to leaf through
 *   HOW TO PLAY, MUSIC
 * W, S, A and D move between the buttons, E presses the one they are on and F goes back; the
 * pointer is asked for as well, so they can be clicked. Under the anchor is whatever there is
 * to say: the tape, what just happened (a toast becomes this line), or the open chapter.
 */

const WAIT_FOR_NEWS = 4
const FADE_IN = 0.35
const FADE_OUT = 0.3
/** How quiet the dome's music is behind the paper. */
const MUSIC_BEHIND = 0.3

const PAPER = Color4.fromHexString('#efe6cfff')
const INK = Color4.fromHexString('#1b1712ff')
const FADED = Color4.fromHexString('#4a4136ff')
const RED = Color4.fromHexString('#7a1f14ff')
const PHOTO_TINT = Color4.fromHexString('#fff4dcff')

/** Why the paper is up: just arrived, the ending, or leafing through the issues from the dock. */
let reading: 'arrival' | 'ending' | 'issues' = 'arrival'
/** On arrival: the edition printed, -1 until the player's story is known or the wait runs out. */
let shown = -1
/** The printed edition is the player's own, not the stand-in for a story that has not arrived. */
let latched = false
/** From the dock: the edition being looked at. */
let viewing = 0
/** The sheet that is up is HOW TO PLAY, not the paper. */
let guide = false
/** Seconds after HOW TO PLAY comes up on the deck in which a press or a click is not taken as leaving it. */
let guard = 0
const TURN_GUARD = 0.35
/**
 * On arrival, how far the player has come: the start screen, walking up to the house, the reel
 * on the TV's news, the menu on it (HOW TO PLAY is read from there with `guide` set), reading the
 * paper at the table, being taken, in the ship's beam, on the deck.
 */
let stage: 'start' | 'house' | 'reel' | 'menu' | 'paper' | 'taken' | 'beam' | 'aboard' | 'away' = 'paper'
/** The TV as the menu: the page that is up over the broadcast, '' for the menu itself. */
let page: HubPageId | '' = ''
/** ...the buttons, in the order the keys move through them: two full width, then two to a row */
const HUB_ITEMS = ['outside', 'launch', 'ship', 'suits', 'board', 'crew', 'tapes', 'paper', 'guide', 'music'] as const
type HubItem = (typeof HUB_ITEMS)[number]
/** ...the one the keys are on */
let pick = 0
/** ...and how many times the player has come back to the TV this visit */
let trips = 0
/** The opening is being played, so the paper has the menu behind it. The scene always plays it; the tests of the paper start at the paper. */
let opening = false
/** The camera is in the house (houseUi.start said so). It is given back when the player is taken. */
let inHouse = false
/** ENTER has been pressed and the start screen is going dark; `dark` is 0 to 1, the black over the screen, which clears again on the street. */
let leaving = false
let dark = 0
const DARK_IN = 0.3
const DARK_OUT = 0.7
/** Seconds into the start screen, the walk, the shot or the menu. */
let clock = 0
/** The reel: which exhibit is up. */
let shot = 0
/** This shot's line, or the menu's, has been started; and this shot's stamp has come down. */
let spoken = false
let stamped = false
/** Seconds the news has been on the TV, the reel and the menu together: its ticker crawls by it. */
let air = 0
/** At the menu: the exhibit in the picture over the anchor's shoulder, and the seconds it has been there. They take turns (OPENER.news.turn). */
let showing = 0
let turned = 0
const TURN_IN = 0.3
/** 0 to 1: the exhibits' picture drawing back from the reel's place to the anchor's shoulder, as the menu comes up. */
let settle = 1
const SETTLE = 0.5
/** The picture over his shoulder is still the reel's last exhibit, pushed in as the reel left it. */
let pushed = false
/** The menu's heading (a returning player's is OPENER.menu.again), and whether it is settled: it is once it is said, or once the player's story is known. */
let menuLine: { says: string; voice: string } = OPENER.menu
let menuSet = false
/** HOW TO PLAY has been read from the menu, so it is not shown again on the deck. */
let briefed = false
/** Where the player was when they went outside: at the menu (the news, on the TV), or at the table with the paper. */
let takenFrom: 'menu' | 'paper' = 'paper'
/** 0 to 1: the paper coming to rest on the table when it is opened from the menu. */
let sheet = 1
const SHEET_IN = 0.45
/** Seconds into the start screen, the walk or the menu before a press counts (a key still down from the screen before does not). */
const SKIP_AFTER = 0.5
/** Seconds into being taken. */
let taken = 0
/** What the ship says as it takes them (gazette.ts COLLECTED). */
let collected = ''
/** Seconds the beam has had the player. */
let beamed = 0
/**
 * Being taken, in seconds. The paper is gone by `paper` and the ship's line is up from `line`;
 * the light and the fall build until `white`, and the screen is white a moment before `total`,
 * when the beam takes over. From `skip` on, E or F cuts straight to the white.
 */
const TAKEN = { total: 2.4, white: 1.65, paper: 0.3, line: 0.25, skip: 0.4 }
/** The beam sets a player down within four seconds. If it has not by now, the screen lets go by itself. */
const LAND_BY = 10
let waited = 0
/** 0 hidden .. 1 fully shown */
let fade = 0
/** which button the pointer is over */
let hover = ''
/** the frame after the paper is put down: lets go of the screen without passing the same E press on */
let release = -1
/** the music has been turned down for the sheet that is up */
let ducked = false

/** The beam has set down a player who is not known to have played: once the screen lets go of them, the ship flies them to their first round. */
let flyDue = false
/** A player who has not fired a cow yet (or whose story is not known) is shown how to play on arrival, unless they have just read it. */
const guideDue = () => !briefed && (!storyHud.synced || storyHud.chapter === 0)
/** The player is known to have fired a cow before. */
const returning = () => storyHud.synced && storyHud.chapter > 0
/** The server has said this player's story is at its beginning. Until it has, nobody is taken anywhere on a guess. */
const newcomer = () => storyHud.synced && storyHud.chapter === 0
/** How loud the music may be: off from the start screen until the beam has set the player down, low behind any sheet after that. */
const quiet = () => (hubUi.on ? MUSIC_BEHIND : reading === 'arrival' && stage !== 'aboard' ? 0 : MUSIC_BEHIND)

const hold = () => {
  if (!InputModifier.has(engine.PlayerEntity)) InputModifier.createOrReplace(engine.PlayerEntity, { mode: InputModifier.Mode.Standard({ disableAll: true }) })
}
const letGo = () => {
  if (InputModifier.has(engine.PlayerEntity)) InputModifier.deleteFrom(engine.PlayerEntity)
}
const pressedE = () => inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)
const pressedF = () => inputSystem.isTriggered(InputAction.IA_SECONDARY, PointerEventType.PET_DOWN)
const pressed = () => pressedE() || pressedF()
const key = (action: InputAction) => inputSystem.isTriggered(action, PointerEventType.PET_DOWN)
/** The tapes are laid out over the TV (client/tapeDeck.tsx): the keys are the bench's until it is put away. */
const benchUp = () => tapeUi.open || tapeUi.shown > 0

const reader = () => storyOf(storyHud.synced ? { chapter: storyHud.chapter, n: storyHud.progress } : null)

/** The player's name for the last edition, on one line. Labels read <b> and <i>, so a name brings no tags of its own. */
function readerName() {
  const name = (getPlayer()?.name || '').replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim().slice(0, 16).trim()
  return name || 'A local resident'
}

/** ENTER: the start screen goes dark, and comes up again on the street. */
function play() {
  if (stage !== 'start' || leaving || clock < SKIP_AFTER) return
  leaving = true
  hover = ''
  playGlobal(SFX.uiClick, 0.8)
}

/**
 * The start screen is dark: the camera goes to the street, where the player walks up to their
 * house (client/earthZoom.ts). If the set cannot be used the reel is shown by itself.
 */
function toHouse() {
  leaving = false
  clock = 0
  air = 0
  inHouse = houseUi.start(onTv)
  if (!inHouse) return cut(0)
  stage = 'house'
  // the street in the morning; the narrator's first line takes its place
  narrate(SFX.openerMorning, 0.35)
}

/** The camera has reached the TV and its snow fills the view: the news comes on, with the reel. */
function onTv() {
  if (stage !== 'house') return
  narrate(null)
  cut(0)
}

/** The reel moves on to exhibit `index`. */
function cut(index: number) {
  stage = 'reel'
  shot = index
  clock = 0
  dark = 0
  spoken = false
  stamped = false
  settle = 0
  pushed = false
  playGlobal(SFX.openerSlide, 0.6)
}

/**
 * The reel is over, or the walk or the reel was skipped: whatever was being said stops and the
 * menu comes up on the TV. Its line is said only if the reel was watched to the end, and then
 * the reel's last exhibit is still in the picture as it draws back over the anchor's shoulder.
 * After a skip the exhibits start from the first, already there.
 */
function toMenu(say: boolean) {
  narrate(null)
  if (stage === 'house') houseUi.toTv()
  if (say) {
    showing = shot
    turned = TURN_IN
    pushed = true
    settle = 0
  } else {
    showing = 0
    turned = 0
    pushed = false
    settle = 1
  }
  stage = 'menu'
  clock = 0
  dark = 0
  spoken = !say
  menuSet = false
  guide = false
  hover = ''
  page = ''
  pick = 0
  if (hubUi.on) {
    ducked = false
    // whatever was said while the opening had the screen is not news any more
    hubUi.noteLeft = 0
    freePointer()
  }
}

// ---- the TV as the menu (hubUi) ---------------------------------------------------------------

/** At the menu the pointer is the player's, so the buttons can be clicked. Where the client does not take the request, the keys still do everything. */
function freePointer() {
  try {
    PointerLock.createOrReplace(engine.CameraEntity, { isPointerLocked: false })
  } catch {
    // no such component here: W, S and E it is
  }
}

/** The music at the TV: low behind the broadcast, and the recorder's own business while a tape plays (client/radio.ts turns it down and gives it back). */
function tvMusic() {
  if (tapeUi.playing >= 0) ducked = false
  else if (!ducked) {
    ducked = true
    duckMusic(MUSIC_BEHIND)
  }
}

/** The line under the anchor once the player has been out: the open chapter of their story and how far along it is. */
function chapterLine() {
  if (!storyHud.synced) return t(menuLine.says)
  const open = CHAPTERS[storyHud.chapter]
  if (!open) return t(OPENER.hub.closed)
  return t(OPENER.hub.chapter, storyHud.chapter + 1, CHAPTERS.length, t(open.goal)) + (open.need > 1 ? '  (' + storyHud.progress + ' / ' + open.need + ')' : '')
}

function closePage() {
  page = ''
  hover = ''
  playGlobal(SFX.uiClick, 0.6)
}

/** A button of the menu is pressed, by a click or by E. */
function act(item: HubItem) {
  if (stage !== 'menu' || guide || page || benchUp() || clock < SKIP_AFTER) return
  pick = HUB_ITEMS.indexOf(item)
  const k = kudosHud
  if (item === 'outside') {
    // not while the cargo bay's cows are being fired: that shot is on its way
    if (!k.launching) choose('outside')
  } else if (item === 'guide' || item === 'paper') choose(item)
  else if (item === 'launch') {
    if (k.synced && !k.launching && k.cargo > 0) k.onLaunch()
    else if (k.synced && !k.launching) toast(t(OPENER.hub.nothing), 6)
  } else if (item === 'tapes') {
    narrate(null)
    spoken = true
    tapesHud.onOpen()
  } else if (item === 'music') {
    cycleMusic()
    playGlobal(SFX.uiClick, 0.6)
  } else {
    page = item
    hover = ''
    if (item === 'board') hud.onBoard()
    if (item === 'crew') hubClue(0)
    playGlobal(SFX.uiClick, 0.8)
  }
}

/** W, S, A and D on the menu: the two wide buttons one under the other, then the grid under them. */
function stepPick(way: 'up' | 'down' | 'left' | 'right') {
  const last = HUB_ITEMS.length - 1
  let to = pick
  if (pick < 2) to = way === 'down' ? pick + 1 : way === 'up' ? Math.max(0, pick - 1) : pick
  else {
    const right = (pick - 2) % 2 === 1
    if (way === 'up') to = pick - 2 >= 2 ? pick - 2 : 1
    else if (way === 'down') to = pick + 2 <= last ? pick + 2 : pick
    else if (way === 'left') to = right ? pick - 1 : pick
    else to = !right && pick + 1 <= last ? pick + 1 : pick
  }
  if (to === pick) return
  pick = to
  playGlobal(SFX.uiClick, 0.35)
}

/** The keys at the menu and on its pages. */
function hubKeys() {
  tvMusic()
  if (benchUp()) return
  if (page) {
    if (pressedF()) closePage()
    else if (page === 'crew') {
      if (key(InputAction.IA_LEFT)) hubClue(-1)
      else if (key(InputAction.IA_RIGHT)) hubClue(1)
    }
    return
  }
  if (clock < SKIP_AFTER) return
  if (key(InputAction.IA_FORWARD)) stepPick('up')
  else if (key(InputAction.IA_BACKWARD)) stepPick('down')
  else if (key(InputAction.IA_LEFT)) stepPick('left')
  else if (key(InputAction.IA_RIGHT)) stepPick('right')
  else if (pressedE()) act(HUB_ITEMS[pick])
}

/** The TV lets go of the screen and the camera, for a round or a shot: 'away' until `back`. */
function away() {
  narrate(null)
  stage = 'away'
  page = ''
  guide = false
  hover = ''
  startUi.open = false
  startUi.arriving = false
  fade = 0
  if (inHouse) houseUi.end()
  inHouse = false
  zoomUi.active = false
  // the cut to the ship is under a white that clears by itself (client/earthZoom.ts)
  zoomUi.white = 1
  ducked = false
  duckMusic(null)
}

/** hubUi.leave: the same, when asked by whoever has a shot to show. False when the TV does not have the screen to give. */
function leave() {
  if (!hubUi.on || !startUi.open || (stage !== 'menu' && stage !== 'paper') || benchUp()) return false
  away()
  return true
}

/**
 * hubUi.toMenu: the round or the shot is over and the player is in front of the TV again, the
 * news still on. `note` is the line under the anchor for the next few seconds. Nothing is said
 * again and nothing has to be skipped; the press that ended the round is not a press here.
 */
function back(note = '') {
  if (!hubUi.on) return
  // what was being said over the round does not follow them home
  toast('')
  narrate(null)
  hold()
  inHouse = houseUi.start(() => {})
  if (inHouse) houseUi.toTv()
  toMenu(false)
  reading = 'arrival'
  sheet = 1
  trips++
  startUi.open = true
  zoomUi.active = true
  zoomUi.hint = ''
  // the news comes up again out of the TV's snow
  fade = 0
  air = 0
  hubUi.note = note
  hubUi.noteLeft = note ? 12 : 0
}

/** A click anywhere on the walk or the reel skips to the menu, as E and F do. */
function skipOpener() {
  if (stage === 'reel' || (stage === 'house' && clock > SKIP_AFTER)) toMenu(false)
}

/** The menu's three buttons: go outside, read how to play, read the paper. Choosing stops the menu's line. */
function choose(what: 'outside' | 'guide' | 'paper') {
  if (stage !== 'menu' || guide || clock < SKIP_AFTER) return
  narrate(null)
  spoken = true
  menuSet = true
  hover = ''
  if (what === 'outside') return take('menu')
  if (what === 'guide') {
    guide = true
    guard = TURN_GUARD
    briefed = true
    playGlobal(SFX.uiClick, 0.8)
    return
  }
  if (hubUi.on) {
    // every edition filed so far is there to leaf through
    viewing = editionFor(storyHud.synced ? storyHud.chapter : 0)
    storyHud.unread = false
  }
  stage = 'paper'
  sheet = 0
  playGlobal(SFX.openerPaper, 0.9)
}

/** The paper, opened from the menu, is put back down. */
/** What the way into a round is called: GO OUTSIDE in the opening and on its paper, PLAY where the TV is the game's menu. */
const outLabel = () => t(hubUi.on ? OPENER.hub.play : WITNESSES.button)

function backToMenu() {
  if (!opening || reading !== 'arrival' || stage !== 'paper' || sheet < 1) return
  stage = 'menu'
  clock = 0
  hover = ''
  playGlobal(SFX.uiClick, 0.6)
}

/** Going outside is what gets a player taken: the ship's light finds them where they are, at the TV or at the table. */
function take(from: 'menu' | 'paper') {
  stage = 'taken'
  taken = 0
  takenFrom = from
  collected = returning() ? COLLECTED.again : COLLECTED.first
  hover = ''
  playGlobal(SFX.uiClick, 0.8)
  playGlobal(SFX.ufoArrive, 0.9)
}

/**
 * The opening, up to the menu (src/shared/opener.ts). The start screen waits for ENTER, goes
 * dark and comes up on the street; the walk ends when the camera is on the TV (onTv); each
 * shot of the reel starts its line, brings its stamp down and gives way to the next, and the
 * last gives way to the menu, where the exhibits go on taking turns over the anchor's shoulder. The menu's line is the one thing that depends on the player: one
 * known to have fired a cow hears that a local resident has been returned again, anyone else
 * that the county office says to stay indoors.
 */
function opener(dt: number) {
  fade = Math.min(1, fade + dt / FADE_IN)
  hold()
  clock += dt
  if (stage === 'reel' || stage === 'menu') {
    air += dt
  }
  // the paper does not wait for the server any longer for having been kept waiting itself
  waited += dt
  if (stage === 'start') {
    if (leaving) {
      dark = Math.min(1, dark + dt / DARK_IN)
      if (dark >= 1) toHouse()
    } else if (pressed()) play()
    return
  }
  if (stage === 'house') {
    dark = Math.max(0, dark - dt / DARK_OUT)
    if (clock > SKIP_AFTER && pressed()) toMenu(false)
    return
  }
  if (stage === 'menu') {
    // HOW TO PLAY, read from the menu, is put down with E, F or its button
    if (guide) {
      guard = Math.max(0, guard - dt)
      if (pressed()) close()
      return
    }
    settle = Math.min(1, settle + dt / SETTLE)
    turned += dt
    if (turned >= OPENER.news.turn) {
      showing = (showing + 1) % OPENER.shots.length
      turned = 0
      pushed = false
    }
    if (!menuSet) {
      menuLine = returning() ? OPENER.menu.again : OPENER.menu
      menuSet = storyHud.synced
    }
    if (!spoken && clock >= OPENER.speakAt) {
      spoken = true
      menuSet = true
      narrate(openerVoice(menuLine.voice))
    }
    if (hubUi.on) return hubKeys()
    if (pressedE()) choose('outside')
    return
  }
  if (pressed()) return toMenu(false)
  const now = OPENER.shots[shot]
  if (!spoken && clock >= OPENER.speakAt) {
    spoken = true
    narrate(openerVoice(now.voice))
  }
  if (!stamped && clock >= now.stampAt) {
    stamped = true
    playGlobal(SFX.openerStamp, 0.9)
  }
  if (clock < now.seconds) return
  if (shot < OPENER.shots.length - 1) cut(shot + 1)
  else toMenu(true)
}

function close() {
  if (!startUi.open || guard > 0 || stage === 'taken' || sheet < 1) return
  // HOW TO PLAY, read from the menu, goes back to it
  if (stage === 'menu') {
    if (!guide) return
    guide = false
    clock = 0
    hover = ''
    playGlobal(SFX.uiClick, 0.8)
    return
  }
  // On arrival, answering the paper is what gets the player taken: the ship comes for them at the table
  if (reading === 'arrival' && stage === 'paper') return take('paper')
  // Any other sheet (HOW TO PLAY on the deck, the paper from the dock, the ending) is simply put down
  startUi.open = false
  startUi.arriving = false
  release = 0.15
  ducked = false
  duckMusic(null)
  playGlobal(SFX.uiClick, 0.8)
  letGo()
}

/**
 * The white-out is complete: the house or the table is gone and the ship's beam
 * (client/arrival.ts) has the player, still held. Under the white the camera is given back.
 * The music stays off until the beam sets them down.
 */
function handOver() {
  if (hubUi.on) {
    away()
    // the pod takes them up for a round (client/game.ts hud.onPlay); if it cannot, the TV is still on
    if (!hud.onPlay()) back(t(OPENER.hub.busy))
    return
  }
  stage = 'beam'
  beamed = 0
  startUi.open = false
  fade = 0
  if (inHouse) houseUi.end()
  inHouse = false
  zoomUi.white = 1
}

/**
 * The beam has set the player down (startUi.onLanded, called by client/arrival.ts), and the
 * music comes on. A player who has not fired a cow yet, and did not read HOW TO PLAY from the
 * menu, gets their briefing here, on the ship: true, and HOW TO PLAY keeps the controls until
 * it is put down. Anyone else is let go: false.
 */
function landed() {
  if (stage !== 'beam') return false
  stage = 'aboard'
  flyDue = !returning()
  if (!guideDue()) {
    ducked = false
    duckMusic(null)
    startUi.arriving = false
    release = 0.15
    return false
  }
  // the music comes on low, behind the briefing
  ducked = true
  duckMusic(MUSIC_BEHIND)
  guide = true
  guard = TURN_GUARD
  hover = ''
  startUi.open = true
  return true
}

/**
 * Open the screen again after arrival: the paper at the newest edition with the back issues to
 * leaf through (`issues`), the last edition alone (`ending`), or HOW TO PLAY (`guide`). False,
 * and nothing happens, while anything else has the screen or the player's controls.
 */
function show(what: 'issues' | 'ending' | 'guide') {
  if (hubUi.on) {
    // at the TV both are read from the menu, and put down onto it
    if (!hubUi.atMenu() || clock < SKIP_AFTER) return false
    choose(what === 'guide' ? 'guide' : 'paper')
    return true
  }
  if (startUi.open || fade > 0 || release >= 0) return false
  if (zoomUi.active || hud.mode !== 'hidden' || upgradeHud.cinematic || InputModifier.has(engine.PlayerEntity)) return false
  reading = what === 'ending' ? 'ending' : 'issues'
  guide = what === 'guide'
  guard = 0
  if (!guide) {
    viewing = editionFor(storyHud.chapter)
    storyHud.unread = false
    storyHud.banner.left = 0
  }
  hover = ''
  startUi.open = true
  zoomUi.active = true
  return true
}

function turn(by: number) {
  const to = Math.max(0, Math.min(editionFor(storyHud.chapter), viewing + by))
  if (to === viewing) return
  viewing = to
  playGlobal(SFX.uiClick, 0.5)
}

function system(dt: number) {
  if (hubUi.on) {
    if (hubUi.noteLeft > 0) hubUi.noteLeft = Math.max(0, hubUi.noteLeft - dt)
    // out on a round or watching a shot: whoever has the screen gives it back (hubUi.toMenu)
    if (stage === 'away') return
  }
  if (stage === 'start' || stage === 'house' || stage === 'reel' || stage === 'menu') return opener(dt)
  if (stage === 'taken') {
    taken += dt
    hold()
    if (taken > TAKEN.skip && taken < TAKEN.white && pressed()) taken = TAKEN.white
    if (taken >= TAKEN.total) handOver()
    return
  }
  if (startUi.open) {
    if (!ducked && !(hubUi.on && tapeUi.playing >= 0)) {
      ducked = true
      duckMusic(quiet())
    }
    fade = Math.min(1, fade + dt / FADE_IN)
    guard = Math.max(0, guard - dt)
    if (reading === 'arrival' && !latched) {
      waited += dt
      if (storyHud.synced) {
        shown = editionFor(storyHud.chapter)
        latched = true
      } else if (waited >= WAIT_FOR_NEWS) shown = 0
    }
    if (stage === 'paper') sheet = Math.min(1, sheet + dt / SHEET_IN)
    hold()
    if (hubUi.on && stage === 'paper') {
      tvMusic()
      // A and D leaf through the editions, as the two buttons in the corner do
      if (sheet >= 1 && key(InputAction.IA_LEFT)) turn(-1)
      else if (sheet >= 1 && key(InputAction.IA_RIGHT)) turn(1)
    }
    if (fade >= 1) {
      // with the menu behind it, F puts the paper back down; otherwise F answers it as E does
      if (pressedE()) close()
      else if (pressedF()) {
        if (opening && reading === 'arrival' && stage === 'paper') backToMenu()
        else close()
      }
    }
    return
  }
  if (stage === 'beam') {
    // the beam always sets a player down; if it never does, nobody is left standing in the white
    beamed += dt
    if (beamed >= LAND_BY) {
      zoomUi.white = 0
      if (!landed()) letGo()
    }
  }
  if (fade > 0) fade = Math.max(0, fade - dt / FADE_OUT)
  if (release >= 0) {
    release -= dt
    if (release < 0) {
      zoomUi.active = false
      // the first time the screen lets go of a new player, the ship takes them up (asked here, not on landing: their story may have arrived since)
      if (flyDue && newcomer()) startUi.onFly()
      flyDue = false
    }
  }
}

/**
 * `fromStart`: play the opening from the start screen. The scene always does (src/index.ts); the
 * tests of the paper itself start at the paper, with no menu behind it. Either way the music
 * is off until the player is on the ship.
 */
export function initStartScreen(fromStart = true) {
  if (fromStart) {
    opening = true
    stage = 'start'
    clock = 0
  }
  ducked = true
  duckMusic(0)
  startUi.open = true
  startUi.arriving = true
  startUi.onLanded = landed
  zoomUi.active = true
  storyHud.onRead = (ending = false) => show(ending ? 'ending' : 'issues')
  startUi.onGuide = () => show('guide')
  hubUi.atMenu = () => hubUi.on && startUi.open && stage === 'menu' && !guide && !page && !benchUp()
  hubUi.home = () => hubUi.on && startUi.open && (stage === 'menu' || stage === 'paper')
  hubUi.leave = leave
  hubUi.toMenu = back
  engine.addSystem(system)
}

// ---- drawing ----------------------------------------------------------------------------

/** Lines a text takes in a column, erring long: the labels are top aligned, so spare room is only white space. */
function rows(text: string, width: number, size: number, caps = false, bold = false) {
  const perLine = Math.max(4, Math.floor(width / (size * (caps ? 0.72 : 0.55) * (bold ? 1.08 : 1))))
  return Math.max(1, Math.ceil((text.length / perLine) * 1.12))
}

type Align = 'top-left' | 'top-center' | 'middle-center' | 'middle-left' | 'middle-right'

/** The layout is drawn in design units and scaled to the screen by `k`. */
function pen(k: number) {
  const u = (n: number) => Math.round(n * k * 100) / 100
  const text = (value: string, size: number, width: number, opts: { caps?: boolean; bold?: boolean; italic?: boolean; align?: Align; color?: Color4; lead?: number; lines?: number; sans?: boolean; key?: string } = {}) => {
    const lines = opts.lines ?? rows(value, width, size, opts.caps, opts.bold)
    // <b> and <i> are the two tags UiText supports (ui_text.proto)
    const shown = opts.bold ? `<b>${value}</b>` : opts.italic ? `<i>${value}</i>` : value
    return (
      <Label
        key={opts.key}
        value={shown}
        fontSize={u(size)}
        font={opts.sans ? 'sans-serif' : 'serif'}
        color={opts.color ?? INK}
        textAlign={opts.align ?? 'top-left'}
        textWrap="wrap"
        uiTransform={{ width: u(width), height: u(lines * (opts.lead ?? size * 1.3)), flexShrink: 0 }}
      />
    )
  }
  const rule = (width: number, thick = 1, gap = 8) => <UiEntity uiTransform={{ width: u(width), height: Math.max(1, u(thick)), margin: { top: u(gap), bottom: u(gap) }, flexShrink: 0 }} uiBackground={{ color: INK }} />
  const photo = (name: string, width: number) => (
    <UiEntity uiTransform={{ width: u(width), height: u((width * 9) / 16), padding: Math.max(1, u(2)), flexShrink: 0 }} uiBackground={{ color: INK }}>
      <UiEntity uiTransform={{ width: '100%', height: '100%' }} uiBackground={{ textureMode: 'stretch', texture: { src: `images/gazette/${name}.jpg` }, color: PHOTO_TINT }} />
    </UiEntity>
  )
  /** A button. `quiet` is the outlined kind (turning pages); without `click` it is drawn but dead. */
  const button = (id: string, label: string, width: number, height: number, size: number, click?: () => void, quiet = false) => {
    const over = hover === id && !!click
    return (
      <UiEntity
        key={id}
        uiTransform={{ width: u(width), height: u(height), justifyContent: 'center', alignItems: 'center', flexShrink: 0, borderWidth: quiet ? Math.max(1, u(1)) : 0, borderColor: click ? INK : FADED }}
        uiBackground={{ color: quiet ? (over ? INK : Color4.create(0, 0, 0, 0)) : over ? RED : INK }}
        onMouseEnter={() => { hover = id }}
        onMouseLeave={() => { if (hover === id) hover = '' }}
        onMouseDown={click}
      >
        <Label value={`<b>${label}</b>`} fontSize={u(size)} color={quiet ? (over ? PAPER : click ? INK : FADED) : PAPER} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
      </UiEntity>
    )
  }
  return { u, text, rule, photo, button }
}

/**
 * The box in the corner of the page (gazette.ts `notice`): what witnesses saw on the first page,
 * the crew's note with the open chapter's assignment on the current one, a FILED slip on a back
 * issue, the MISSING notice on
 * the last. It always holds the way out, and from the dock the two buttons that turn the pages.
 */
function Corner(props: { k: number; width: number; index: number; compact?: boolean }) {
  const { u, text, button } = pen(props.k)
  const compact = !!props.compact
  const inner = props.width - (compact ? 0 : 28)
  const story = reader()
  const last = editionFor(story.chapter)
  const ending = props.index >= CHAPTERS.length
  const n = notice(props.index, story, readerName())
  // opened from the opening's menu, the paper can be put back down
  const behind = opening && reading === 'arrival' && stage === 'paper'
  // ...and when that menu is the game's (hubUi), the editions filed so far are leafed through from here
  const leafing = (reading === 'issues' || (hubUi.on && behind)) && last > 0
  const half = (inner - 8) / 2
  // a slip of a few words reads centred; the full page's assignment reads as an ad, from the left
  const align: Align = compact || ending ? 'top-center' : 'top-left'
  return (
    <UiEntity
      uiTransform={{ width: u(props.width), flexDirection: 'column', alignItems: 'center', padding: compact ? 0 : u(12), borderWidth: compact ? 0 : Math.max(1, u(2)), borderColor: INK, flexShrink: 0 }}
    >
      {text(t(compact ? n.short : n.title), compact ? 17 : 24, inner, { caps: true, bold: true, align: 'top-center', lines: 1 })}
      {ending ? text(n.lead, compact ? 15 : 17, inner, { bold: true, align: 'top-center', lines: 1, lead: compact ? 20 : 24 }) : compact ? null : text(t(n.lead), 14, inner, { align: 'top-center', italic: true })}
      <UiEntity uiTransform={{ height: u(4), flexShrink: 0 }} />
      {n.steps.map((step, i) => text(`${i + 1}.  ${t(step)}`, compact ? 14 : 15, inner, { lines: 1, lead: compact ? 20 : 22, key: 'step' + i }))}
      {n.goal ? text(t(n.goal), compact ? 13 : 15, inner, { align, lines: compact ? 1 : 2, lead: compact ? 19 : 21 }) : null}
      {leafing ? (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', justifyContent: 'space-between', margin: { top: u(6) }, flexShrink: 0 }}>
          {button('earlier', t('EARLIER'), half, compact ? 28 : 30, 13, props.index > 0 ? () => turn(-1) : undefined, true)}
          {button('later', t('LATER'), half, compact ? 28 : 30, 13, props.index < last ? () => turn(1) : undefined, true)}
        </UiEntity>
      ) : n.steps.length ? (
        compact ? null : text(t(n.tip), 14, inner, { color: FADED, lines: 1, lead: 22 })
      ) : (
        text(t(n.tip), compact ? 12 : 13, inner, { align, color: ending ? INK : FADED, italic: ending, lines: 2, lead: compact ? 16 : 18 })
      )}
      <UiEntity uiTransform={{ height: u(8), flexShrink: 0 }} />
      {behind ? (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', justifyContent: 'space-between', flexShrink: 0 }}>
          {button('back', t(OPENER.menu.back), 78, compact ? 44 : 46, 14, backToMenu, true)}
          {button('out', ending ? t(MISSING.button) : outLabel(), inner - 86, compact ? 44 : 46, compact ? 18 : 19, close)}
        </UiEntity>
      ) : (
        button('out', reading === 'arrival' && !ending ? outLabel() : t(MISSING.button), inner, compact ? 44 : 46, compact ? 18 : 20, close)
      )}
      {text(t(behind ? OPENER.menu.paperHint : WITNESSES.hint), 12, inner, { align: 'top-center', color: FADED, lines: 1, lead: 20 })}
    </UiEntity>
  )
}

const FULL = { w: 1080, h: 690, pad: 26 }

/** The whole front page: when it was printed, the lead story with its picture, the official of the day, the count, the corner box. */
function FullPage(props: { k: number; story: Edition; index: number }) {
  const { u, text, rule, photo } = pen(props.k)
  const { story } = props
  const inner = FULL.w - FULL.pad * 2
  const left = 650
  const right = inner - left - 29
  const shot = 400
  const column = left - shot - 16
  const log = RADIO_EPISODES[props.index]
  return (
    <UiEntity uiTransform={{ width: u(FULL.w), height: u(FULL.h), flexDirection: 'column', padding: u(FULL.pad) }} uiBackground={{ textureMode: 'stretch', texture: { src: 'images/gazette/paper.jpg' }, color: Color4.White() }}>
      <UiEntity uiTransform={{ width: u(inner), height: u(20), flexDirection: 'row', flexShrink: 0 }}>
        {text(t(dateline(props.index)), 12, inner / 3, { align: 'middle-left', color: FADED, lines: 1, lead: 20 })}
        {text(t(GAZETTE.motto), 12, inner / 3, { align: 'middle-center', color: FADED, lines: 1, lead: 20 })}
        {text(t(GAZETTE.price), 12, inner / 3, { align: 'middle-right', color: FADED, lines: 1, lead: 20 })}
      </UiEntity>
      {text(t(GAZETTE.name), 48, inner, { bold: true, align: 'middle-center', lines: 1, lead: 66 })}
      <UiEntity uiTransform={{ width: u(inner), height: Math.max(2, u(3)), flexShrink: 0 }} uiBackground={{ color: INK }} />
      {rule(inner, 1, 3)}
      <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', margin: { top: u(8) }, flexGrow: 1 }}>
        <UiEntity uiTransform={{ width: u(left), flexDirection: 'column' }}>
          {text(t(story.headline), 38, left, { caps: true, bold: true, lead: 52 })}
          {text(t(story.deck), 19, left, { color: FADED, italic: true, lead: 27 })}
          {rule(left, 1, 6)}
          <UiEntity uiTransform={{ width: u(left), flexDirection: 'row', flexShrink: 0 }}>
            <UiEntity uiTransform={{ width: u(shot), flexDirection: 'column', margin: { right: u(16) } }}>
              {photo(story.photo, shot)}
              <UiEntity uiTransform={{ height: u(5), flexShrink: 0 }} />
              {text(t(story.caption), 12, shot, { color: FADED, italic: true, lead: 17 })}
            </UiEntity>
            {text(t(story.body), 16, column, { lead: 21 })}
          </UiEntity>
          <UiEntity uiTransform={{ flexGrow: 1 }} />
          {rule(left, 1, 6)}
          {[0, 2].map((first) => (
            <UiEntity key={'briefs' + first} uiTransform={{ width: u(left), flexDirection: 'row', flexShrink: 0 }}>
              {GAZETTE.briefs.slice(first, first + 2).map((brief, i) => text(t(brief), 13, left / 2 - 1, { color: FADED, lines: 1, lead: 19, key: 'brief' + i }))}
            </UiEntity>
          ))}
          {rule(left, 1, 6)}
          {text(log ? t('THE REST OF IT, ON TAPE BY THE SHIP\'S DOOR:') + '  ' + t('TAPE') + ' ' + t(log.title) : t(MISSING.footer), 13, left, { color: FADED, lines: 1, lead: 20 })}
        </UiEntity>
        <UiEntity uiTransform={{ width: Math.max(1, u(1)), height: '100%', margin: { left: u(14), right: u(14) } }} uiBackground={{ color: INK }} />
        <UiEntity uiTransform={{ width: u(right), flexDirection: 'column' }}>
          {text(t(story.office.headline), 21, right, { caps: true, bold: true, lead: 27 })}
          <UiEntity uiTransform={{ height: u(4), flexShrink: 0 }} />
          {text(t(story.office.body), 15, right, { lead: 20 })}
          {rule(right, 1, 8)}
          {text(t(clipping(props.index) ? GAZETTE.crewCount : GAZETTE.count), 13, right, { caps: true, bold: true, lines: 1, lead: 22 })}
          {tally(Math.max(0, kudosHud.mass), reader()).map((line, i) => text(t(line), 14, right, { lines: 1, lead: 20, key: 'tally' + i }))}
          <UiEntity uiTransform={{ flexGrow: 1 }} />
          <Corner k={props.k} width={right} index={props.index} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

const WIDE = { w: 720, h: 380, pad: 18 }
const TALL = { w: 420, h: 640, pad: 18 }

/** Small screens: the headline, the photograph and the way in. Nothing that needs small print. */
function BriefPage(props: { k: number; story: Edition; index: number; tall: boolean }) {
  const { u, text, rule, photo } = pen(props.k)
  const { story, tall } = props
  const page = tall ? TALL : WIDE
  const inner = page.w - page.pad * 2
  const shot = tall ? inner : 330
  const side = tall ? inner : inner - shot - 16
  // when it was printed: on a small screen it is the one thing that says a page is a hundred years old.
  // On a tall screen it heads the words; on a wide one it sits over the picture, where there is room.
  const when = text(t(dateline(props.index)), 11, shot, { color: FADED, lines: 1, lead: 16, key: 'when' })
  const picture = (
    <UiEntity uiTransform={{ width: u(shot), flexDirection: 'column', margin: tall ? { top: u(8), bottom: u(8) } : { right: u(16) }, flexShrink: 0 }}>
      {tall ? null : when}
      {photo(story.photo, shot)}
      <UiEntity uiTransform={{ height: u(4), flexShrink: 0 }} />
      {text(t(story.caption), 11, shot, { color: FADED, italic: true, lead: 15 })}
    </UiEntity>
  )
  const words = [
    tall ? when : null,
    text(t(story.headline), tall ? 25 : 23, side, { caps: true, bold: true, lead: tall ? 34 : 32, key: 'headline' }),
    text(t(story.deck), tall ? 15 : 14, side, { color: FADED, italic: true, lead: 20, key: 'deck' })
  ]
  return (
    <UiEntity uiTransform={{ width: u(page.w), height: u(page.h), flexDirection: 'column', padding: u(page.pad) }} uiBackground={{ textureMode: 'stretch', texture: { src: 'images/gazette/paper.jpg' }, color: Color4.White() }}>
      {text(t(GAZETTE.name), tall ? 19 : 30, inner, { bold: true, align: 'middle-center', lines: 1, lead: tall ? 30 : 40 })}
      {rule(inner, 2, 4)}
      {tall ? (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'column', flexGrow: 1 }}>
          {words}
          {picture}
          <UiEntity uiTransform={{ flexGrow: 1 }} />
          <Corner k={props.k} width={inner} index={props.index} compact />
        </UiEntity>
      ) : (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', flexGrow: 1 }}>
          {picture}
          <UiEntity uiTransform={{ width: u(side), flexDirection: 'column' }}>
            {words}
            <UiEntity uiTransform={{ flexGrow: 1 }} />
            <Corner k={props.k} width={side} index={props.index} compact />
          </UiEntity>
        </UiEntity>
      )}
    </UiEntity>
  )
}

// ---- how to play ------------------------------------------------------------------------

const NIGHT = Color4.fromHexString('#0b141dff')
const MINT = Color4.fromHexString('#88ffd0ff')
const GOLD = Color4.fromHexString('#f1cb82ff')
const PALE = Color4.fromHexString('#c3d3deff')
const WHITE = Color4.White()

const GUIDE_FULL = { w: 1200, h: 690, pad: 22 }
const GUIDE_WIDE = { w: 720, h: 356, pad: 14 }
const GUIDE_TALL = { w: 420, h: 730, pad: 14 }

const SHADE = Color4.create(0.02, 0.03, 0.08, 0.66)

/**
 * HOW TO PLAY (src/shared/howToPlay.ts): the four steps of the loop side by side, each a framed
 * card with its picture, its number and name, what to do and the control for it. It has no
 * sheet of its own: it is laid straight onto the full-screen art (StartScreen draws that), in
 * the HUD's colours and plain type, so it reads as the game talking. The full layout adds the
 * wordmark and three lines on what the kudos are for; a phone held sideways has no room for the
 * pictures; an upright phone stacks the steps.
 */
function Guide(props: { k: number; layout: 'full' | 'wide' | 'tall' }) {
  const { u, text } = pen(props.k)
  const g = HOW_TO_PLAY
  // with the TV as the menu nobody is landed on the ship: the last step and the tapes' note say so
  const steps = hubUi.on ? [...g.steps.slice(0, 3), g.tv.step] : g.steps
  const notes = hubUi.on ? [g.notes[0], g.notes[1], { head: g.notes[2].head, text: g.tv.tapes }] : g.notes
  const full = props.layout === 'full'
  const tall = props.layout === 'tall'
  const page = full ? GUIDE_FULL : tall ? GUIDE_TALL : GUIDE_WIDE
  const inner = page.w - page.pad * 2
  const gap = full ? 16 : 8
  const pad = full ? 10 : 9
  const card = tall ? inner : (inner - gap * 3) / 4
  const shot = tall ? 112 : card - pad * 2
  const words = tall ? card - pad * 2 - shot - 10 : card - pad * 2
  const size = full ? { badge: 32, verb: 26, what: 17, whatLines: 5, keys: 15, keysLines: 2 } : tall ? { badge: 22, verb: 16, what: 12, whatLines: 4, keys: 11, keysLines: 1 } : { badge: 22, verb: 16, what: 13, whatLines: 6, keys: 11, keysLines: 2 }
  const out = full ? 380 : tall ? inner : 300
  const mark = 208
  const note = (inner - 28 - gap * 2) / 3
  const over = hover === 'out'
  const picture = (name: string) => <UiEntity uiTransform={{ width: u(shot), height: u((shot * 9) / 16), margin: tall ? undefined : { bottom: u(8) }, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: `images/howto/${name}.jpg` }, color: WHITE }} />
  const stepWords = (n: number) => (
    <UiEntity uiTransform={{ width: u(words), flexDirection: 'column', margin: tall ? { left: u(10) } : undefined, flexShrink: 0 }}>
      <UiEntity uiTransform={{ width: u(words), height: u(size.badge), flexDirection: 'row', alignItems: 'center', margin: { bottom: u(6) }, flexShrink: 0 }}>
        <UiEntity uiTransform={{ width: u(size.badge), height: u(size.badge), justifyContent: 'center', alignItems: 'center', margin: { right: u(8) }, flexShrink: 0 }} uiBackground={{ color: MINT }}>
          <Label value={`<b>${n + 1}</b>`} fontSize={u(size.badge * 0.62)} color={NIGHT} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
        </UiEntity>
        {text(t(steps[n].verb), size.verb, words - size.badge - 8, { sans: true, bold: true, color: WHITE, align: 'middle-left', lines: 1, lead: size.badge })}
      </UiEntity>
      {text(t(steps[n].what), size.what, words, { sans: true, color: PALE, lines: size.whatLines, lead: size.what * 1.32 })}
      <UiEntity uiTransform={{ height: u(5), flexShrink: 0 }} />
      {text(t(steps[n].keys), size.keys, words, { sans: true, color: GOLD, lines: size.keysLines, lead: size.keys * 1.35 })}
    </UiEntity>
  )
  return (
    <UiEntity key="guide-sheet" uiTransform={{ width: u(page.w), height: u(page.h), flexDirection: 'column', alignItems: 'center', padding: u(page.pad) }}>
      {full ? (
        <UiEntity uiTransform={{ width: u(inner), height: u(54), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
          <UiEntity uiTransform={{ width: u(mark), height: u(mark / 4), flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'logo.png' }, color: WHITE }} />
          {text(t(g.title), 38, inner - mark * 2, { sans: true, bold: true, color: MINT, align: 'middle-center', lines: 1, lead: 54 })}
          <UiEntity uiTransform={{ width: u(mark), flexShrink: 0 }} />
        </UiEntity>
      ) : (
        text(t(g.title), tall ? 22 : 24, inner, { sans: true, bold: true, color: MINT, align: 'middle-center', lines: 1, lead: tall ? 30 : 32 })
      )}
      {text(t(g.goal), full ? 19 : tall ? 13 : 14, inner, { sans: true, color: WHITE, align: 'middle-center', lines: tall ? 2 : 1, lead: full ? 28 : tall ? 18 : 20 })}
      {tall ? (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'column', margin: { top: u(gap) }, flexShrink: 0 }}>
          {steps.map((step, n) => (
            <UiEntity key={'step' + n} uiTransform={{ width: u(inner), flexDirection: 'row', padding: u(pad), margin: { top: n ? u(gap) : 0 }, flexShrink: 0 }} uiBackground={framed('panel')}>
              {picture(step.picture)}
              {stepWords(n)}
            </UiEntity>
          ))}
        </UiEntity>
      ) : (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', justifyContent: 'space-between', margin: { top: u(full ? 10 : gap) }, flexShrink: 0 }}>
          {steps.map((step, n) => (
            <UiEntity key={'step' + n} uiTransform={{ width: u(card), flexDirection: 'column', padding: u(pad), flexShrink: 0 }} uiBackground={framed('panel')}>
              {full ? picture(step.picture) : null}
              {stepWords(n)}
            </UiEntity>
          ))}
        </UiEntity>
      )}
      {full ? (
        <UiEntity uiTransform={{ width: u(inner), flexDirection: 'row', justifyContent: 'space-between', margin: { top: u(12) }, padding: { top: u(8), bottom: u(8), left: u(14), right: u(14) }, flexShrink: 0 }} uiBackground={{ color: SHADE }}>
          {notes.map((item, n) => (
            <UiEntity key={'note' + n} uiTransform={{ width: u(note), flexDirection: 'column', flexShrink: 0 }}>
              {text(t(item.head), 13, note, { sans: true, bold: true, color: GOLD, lines: 1, lead: 20 })}
              {text(t(item.text), 14, note, { sans: true, color: PALE, lines: 2, lead: 19 })}
            </UiEntity>
          ))}
        </UiEntity>
      ) : null}
      <UiEntity uiTransform={{ flexGrow: 1 }} />
      <UiEntity
        key="out"
        uiTransform={{ width: u(out), height: u(full ? 52 : 44), justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}
        uiBackground={framed(over ? 'button-hover' : 'button')}
        onMouseEnter={() => { hover = 'out' }}
        onMouseLeave={() => { if (hover === 'out') hover = '' }}
        onMouseDown={close}
      >
        <Label value={`<b>${t(reading === 'arrival' && stage !== 'menu' ? g.start : g.done)}</b>`} fontSize={u(full ? 21 : 18)} color={NIGHT} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
      </UiEntity>
      {text(t(g.hint), 12, out, { sans: true, align: 'top-center', color: PALE, lines: 1, lead: 18 })}
    </UiEntity>
  )
}

type Sheet = { w: number; h: number }

/** Which of a sheet's three layouts fits this screen, and how big to draw it. */
function fit(width: number, height: number, sheets: { full: Sheet; wide: Sheet; tall: Sheet }) {
  const room = (page: Sheet) => Math.min((width - 16) / page.w, (height * 0.94) / page.h)
  const full = room(sheets.full)
  // the full sheets carry 12 to 16 unit print: below this it is too small to read
  if (full >= 0.78) return { page: 'full' as const, k: Math.min(3, full) }
  const tall = height > width
  return { page: tall ? ('tall' as const) : ('wide' as const), k: Math.min(3, room(tall ? sheets.tall : sheets.wide)) }
}
/** The paper's layout for this screen. */
export const fitPage = (width: number, height: number) => fit(width, height, { full: FULL, wide: WIDE, tall: TALL })
/** HOW TO PLAY's layout for this screen. */
export const fitGuide = (width: number, height: number) => fit(width, height, { full: GUIDE_FULL, wide: GUIDE_WIDE, tall: GUIDE_TALL })

/** The two full-screen pictures (images/ui/bg-desk.jpg behind the paper, bg-briefing.jpg behind HOW TO PLAY) are this size. */
const ART = { w: 1280, h: 720 }

type Canvas = ReturnType<typeof hudLayout>['canvas']

/**
 * A spoken line, printed: on the plate the HUD says things on, low on the screen, as wide as
 * the line needs and wrapped where the screen is narrow. `foot` is how far its lower edge is
 * from the bottom of the screen.
 */
function Said(props: { text: string; canvas: Canvas; foot: number }) {
  const { canvas, text } = props
  const size = Math.max(14, Math.min(30, canvas.h * 0.034, canvas.w * 0.045))
  const wide = Math.min(canvas.w - canvas.left - canvas.right - 24, text.length * size * 0.6 + size * 3)
  const perLine = Math.max(8, Math.floor((wide - size * 2) / (size * 0.55)))
  const lines = Math.max(1, Math.ceil((text.length / perLine) * 1.1))
  const high = Math.max(40, size * (0.9 + 1.3 * lines))
  return (
    <UiEntity key="said" uiTransform={{ positionType: 'absolute', position: { left: 0, top: canvas.h - props.foot - high }, width: canvas.w, justifyContent: 'center' }}>
      <UiEntity uiTransform={{ width: wide, height: high, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={framed('plate')}>
        <Label value={text} fontSize={size} color={WHITE} textAlign="middle-center" textWrap="wrap" uiTransform={{ width: wide - size * 2, height: high }} />
      </UiEntity>
    </UiEntity>
  )
}

const STAMP = Color4.fromHexString('#a3271aff')
const BLACK = Color4.create(0, 0, 0, 1)

/** The opening is drawn in these units: 1 on a 1280 x 720 screen, and no smaller than a phone held upright can read. */
const unitOf = (canvas: Canvas) => Math.max(0.5, Math.min(canvas.w / (canvas.h > canvas.w ? 560 : 1280), canvas.h / 720))
/** The bars of the film frame, top and bottom. */
const barOf = (canvas: Canvas) => Math.round(canvas.h * 0.09)

/** "E to skip", in the lower bar. */
function Skip(props: { canvas: Canvas }) {
  const { canvas } = props
  const unit = unitOf(canvas)
  const bar = barOf(canvas)
  return (
    <UiEntity key="skip" uiTransform={{ positionType: 'absolute', position: { left: 0, top: canvas.h - bar }, width: canvas.w, height: bar, justifyContent: 'flex-end', alignItems: 'center', padding: { right: canvas.right + 20 * unit } }}>
      <Label value={t(OPENER.skip)} fontSize={Math.max(11, 14 * unit)} color={PALE} textAlign="middle-right" uiTransform={{ width: 160 * unit, height: bar }} />
    </UiEntity>
  )
}

/** Black over the whole screen, for the cut from the start screen to the street. */
const Dark = () => (dark > 0 ? <UiEntity key="dark" uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(0, 0, 0, dark) }} /> : null)

/**
 * A button of the opening: the HUD's chrome, gold for the one E presses. With a `note` it is set from the left, the note under its name.
 * On the TV's menu (hubUi) a button is also told whether the keys are on it (`on`): the one they are on has a white edge, and the room
 * for that edge is kept on all of them so nothing moves when it does. `plain` is one of the small ones (a dark tile, gold when there is
 * something new behind it) and `dead` one that has nothing to do just now.
 */
function Choice(props: { id: string; label: string; width: number; height: number; size: number; gold?: boolean; top?: number; note?: string; noteSize?: number; on?: boolean; plain?: boolean; dead?: boolean; click: () => void }) {
  const over = hover === props.id && !props.dead
  const noteSize = props.noteSize ?? props.size * 0.6
  const edge = props.on === undefined ? 0 : Math.max(2, Math.round(props.height * 0.05))
  const room = props.width - edge * 2
  const print = room * 0.88
  const dark = !props.dead && (over || props.gold || !props.plain)
  const ink = props.dead ? PALE : dark ? NIGHT : WHITE
  // a small button's name is set bold where it still fits
  const name = !props.plain || wideOf(props.label, props.size, true) <= room - 4 ? `<b>${props.label}</b>` : props.label
  return (
    <UiEntity
      key={props.id}
      uiTransform={{ width: props.width, height: props.height, margin: { top: props.top ?? 0 }, flexDirection: props.note ? 'column' : 'row', justifyContent: 'center', alignItems: 'center', flexShrink: 0, ...(edge ? { borderWidth: edge, borderColor: props.on ? WHITE : Color4.create(0, 0, 0, 0) } : {}) }}
      uiBackground={framed(props.dead ? 'tile' : over ? 'button-hover' : props.gold ? 'button-gold' : props.plain ? 'tile' : 'button')}
      onMouseEnter={() => {
        hover = props.id
        // the keys go on from where the pointer is
        if (props.on !== undefined) pick = Math.max(0, HUB_ITEMS.indexOf(props.id as HubItem))
      }}
      onMouseLeave={() => { if (hover === props.id) hover = '' }}
      onMouseDown={props.click}
    >
      {props.note ? (
        <Label value={name} fontSize={props.size} color={ink} textAlign="middle-left" uiTransform={{ width: print, height: props.size * 1.3, flexShrink: 0 }} />
      ) : (
        <Label value={name} fontSize={props.size} color={ink} textAlign="middle-center" uiTransform={{ width: room, height: props.height - edge * 2 }} />
      )}
      {props.note ? <Label value={props.note} fontSize={noteSize} color={props.dead ? PALE : props.gold && !over ? NOTE_GOLD : NOTE} textAlign="middle-left" uiTransform={{ width: print, height: noteSize * 1.35, flexShrink: 0 }} /> : null}
    </UiEntity>
  )
}

/**
 * Where the key art (images/opening/ship.jpg) has room for what is drawn over it, as fractions
 * of its height: the beam between the ship and the cows, where the wordmark is centred; the
 * cows' chins, above which nothing but the wordmark is drawn; and the grass under them, where
 * ENTER and its hint start.
 */
export const START_ART = { mark: 0.36, faces: 0.62, foot: 0.76 }

/**
 * The start screen: the key art from edge to edge, the wordmark and ENTER. Nothing else is on
 * it and nothing plays behind it. The picture is the two cows going up, so nothing is drawn over
 * their faces: the wordmark sits over the beam above them, and ENTER and its hint sit on the
 * grass below, or as near to it as the screen has room for. The reel's other pictures, the anchor and the TV's glass are asked for
 * here, a pixel each, so they are there when they are wanted.
 */
function Start(props: { canvas: Canvas }) {
  const { canvas } = props
  const room = canvas.w - canvas.left - canvas.right
  const unit = unitOf(canvas)
  const cover = Math.max(canvas.w / ART.w, canvas.h / ART.h)
  const art = { left: (canvas.w - ART.w * cover) / 2, top: (canvas.h - ART.h * cover) / 2, w: ART.w * cover, h: ART.h * cover }
  const mark = Math.min(room - 32, 640 * unit)
  const wide = Math.min(room - 32, 300 * unit)
  const markTop = Math.max(canvas.top + 8 * unit, art.top + art.h * START_ART.mark - mark / 8)
  const footW = wide
  const footH = 64 * unit + 6 * unit + 30 * unit
  const footTop = Math.max(markTop + mark / 4, Math.min(art.top + art.h * START_ART.foot, canvas.h - canvas.bottom - footH - 8 * unit))
  return (
    <UiEntity key="start" uiTransform={{ width: '100%', height: '100%' }}>
      <UiEntity
        key="art"
        uiTransform={{ positionType: 'absolute', position: { left: art.left, top: art.top }, width: art.w, height: art.h }}
        uiBackground={{ textureMode: 'stretch', texture: { src: openerPicture(OPENER.start.picture) }, color: Color4.create(0.62, 0.62, 0.7, fade) }}
      />
      {[...OPENER.shots.map((s) => openerPicture(s.picture)), openerPicture(OPENER.news.picture), UI + 'crt.png'].map((src) => (
        <UiEntity key={'ask-' + src} uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: 1, height: 1 }} uiBackground={{ textureMode: 'stretch', texture: { src }, color: Color4.create(1, 1, 1, 0.01) }} />
      ))}
      <UiEntity key="mark" uiTransform={{ positionType: 'absolute', position: { left: canvas.left + (room - mark) / 2, top: markTop }, width: mark, height: mark / 4 }} uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'logo.png' }, color: Color4.create(1, 1, 1, fade) }} />
      <UiEntity key="foot" uiTransform={{ positionType: 'absolute', position: { left: canvas.left + (room - footW) / 2, top: footTop }, width: footW, height: footH, flexDirection: 'column', alignItems: 'center' }}>
        <Choice id="play" label={t(OPENER.start.button)} width={wide} height={64 * unit} size={Math.max(16, 28 * unit)} gold click={play} />
        <Label key="hint" value={t(OPENER.start.hint)} fontSize={Math.max(11, 14 * unit)} color={PALE} textAlign="middle-center" uiTransform={{ width: wide, height: 30 * unit, margin: { top: 6 * unit }, flexShrink: 0 }} />
      </UiEntity>
      <Dark />
    </UiEntity>
  )
}

/**
 * The walk up to the house. The street is the scene itself, seen by the camera earthZoom.ts
 * has in it; what is drawn over it is the film frame, where and when this is, and the way out.
 */
function House(props: { canvas: Canvas }) {
  const { canvas } = props
  const unit = unitOf(canvas)
  const bar = barOf(canvas)
  const place = Math.max(15, 26 * unit)
  const wide = Math.min(canvas.w - canvas.left - canvas.right - 40 * unit, t(OPENER.title.place).length * place * 0.8 + place * 2)
  // the caption comes up as the black clears and goes again before the camera sets off
  const up = Math.max(0, Math.min(1, clock / 0.6, (OPENER.title.seconds - clock) / 0.6))
  return (
    <UiEntity key="house" uiTransform={{ width: '100%', height: '100%' }}>
      <UiEntity key="bar-top" uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: canvas.w, height: bar }} uiBackground={{ color: BLACK }} />
      <UiEntity key="bar-bottom" uiTransform={{ positionType: 'absolute', position: { left: 0, top: canvas.h - bar }, width: canvas.w, height: bar }} uiBackground={{ color: BLACK }} />
      {up > 0 ? (
        <UiEntity key="caption" uiTransform={{ positionType: 'absolute', position: { left: canvas.left + 20 * unit, top: canvas.h - bar - place * 3.4 - 14 * unit }, width: wide, height: place * 3.4, flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: Color4.create(0.02, 0.03, 0.08, 0.66 * up) }}>
          <Label value={`<b>${t(OPENER.title.place)}</b>`} fontSize={place} font="serif" color={Color4.create(0.94, 0.9, 0.81, up)} textAlign="middle-center" uiTransform={{ width: wide, height: place * 1.5, flexShrink: 0 }} />
          <Label value={t(OPENER.title.when)} fontSize={place * 0.7} font="serif" color={Color4.create(0.76, 0.83, 0.87, up)} textAlign="middle-center" uiTransform={{ width: wide, height: place * 1.1, flexShrink: 0 }} />
        </UiEntity>
      ) : null}
      <Skip canvas={canvas} />
      <Dark />
    </UiEntity>
  )
}

// ---- the morning news: the reel and the menu -----------------------------------------------------
const NAVY = Color4.fromHexString('#0d1730ff')
const STUDIO = Color4.fromHexString('#060c1aff')
const ON_AIR = Color4.fromHexString('#c8102eff')
const SLATE = Color4.fromHexString('#f4f1e6ff')
const NOTE = Color4.fromHexString('#1d3a34ff')
const NOTE_GOLD = Color4.fromHexString('#4a3510ff')
/** How wide a line of print is, by a plain estimate a little over the one tests/lib/gazette-scene.cjs holds a label to. */
const wideOf = (text: string, size: number, bold = false) => text.length * size * (text === text.toUpperCase() ? 0.7 : 0.52) * (bold ? 1.08 : 1)
/** How fast the ticker crawls, in the opening's units a second. */
const CRAWL = 90
/** How far across the anchor's picture his head reaches, and his shoulder: the picture over his shoulder starts to the right of the first, the exhibits' picture to the right of the second. */
const ANCHOR_REACH = 0.33
const SHOULDER_REACH = 0.37

/**
 * The morning news, on the TV (src/shared/opener.ts, `news`): the reel and the menu are one
 * broadcast. The anchor is at his desk, LIVE, with this morning's headline under him and the
 * front page going by, a line at a time, in the ticker along the bottom.
 *
 * During the reel the exhibits are the picture beside him, as big as the wall allows: each one
 * pushed in on slowly, its label in the corner, the narrator's line under it and, when the line
 * is over, the county office's explanation stamped across it.
 *
 * At the menu that picture draws back over his shoulder, where it goes on turning through the
 * three exhibits; the reel's last line is printed under the headline; and COMING UP, the
 * wordmark over the three things to do about it, comes up on the wall. GO OUTSIDE is the paper's
 * own button and does what it does there.
 *
 * On a screen wider than it is high the anchor's picture is the whole screen, kept to its left
 * edge, where he sits. On a phone held upright it is a band across the top with the ticker
 * under it, and the exhibits, then COMING UP, have the rest.
 * Everything is placed by its own numbers, so tests/opener.cjs can hold each piece to the screen
 * and clear of the others. The push in is done with the picture's own coordinates (`uvs`), so
 * nothing has to be cut off at the frame: where they are not honoured the picture is simply still.
 */
function News(props: { canvas: Canvas }) {
  const { canvas } = props
  const N = OPENER.news
  const shots = OPENER.shots
  const reel = stage === 'reel'
  const index = reel ? shot : showing
  const s = shots[index]
  const unit = unitOf(canvas)
  const up = Math.min(1, air / OPENER.cut)
  const tall = canvas.h > canvas.w
  const room = canvas.w - canvas.left - canvas.right
  const edge = (tall ? 12 : 26) * unit
  const at = (left: number, top: number) => ({ positionType: 'absolute' as const, position: { left, top } })
  const mix = (a: number, b: number, k: number) => a + (b - a) * k
  // the TV as the game's menu (hubUi): what is under the anchor then, and what the panel holds
  const H = OPENER.hub
  const hub = hubUi.on && !reel
  const tape = hub ? nowPlaying() : null
  const filed = hub && storyHud.synced && storyHud.unread && storyHud.chapter > 0

  // the anchor's picture
  const cover = Math.max(canvas.w / ART.w, canvas.h / ART.h)
  const bandTop = canvas.top
  const bandH = (canvas.w * ART.h) / ART.w
  const plate = tall ? { left: 0, top: bandTop, w: canvas.w, h: bandH } : { left: 0, top: -(ART.h * cover - canvas.h) * 0.25, w: ART.w * cover, h: ART.h * cover }

  // the ticker, along the bottom of the picture: the front page, a line at a time, round and round
  const tf = Math.max(11, 17 * unit)
  const tk = Math.round(tf * 2.5)
  const tickerTop = tall ? bandTop + bandH : canvas.h - canvas.bottom - tk
  const latest = t(N.latest)
  const latestW = canvas.left + wideOf(latest, tf, true) + tf * 2
  // Each line is its own piece, centred in the room it is given, with a drawn dot between it and the next: how wide the
  // client sets a line is only known roughly, and as one long string the error piled up into a hole where the ticker came round.
  const crawlGap = tf * 1.5
  const crawlDot = Math.max(3, tf * 0.24)
  const runs: { text: string; left: number; w: number }[] = []
  let crawlW = 0
  for (const line of N.crawl) {
    const text = t(line)
    const w = text.length * tf * 0.7
    runs.push({ text, left: crawlW, w })
    crawlW += w + crawlGap
  }
  const off = (air * CRAWL * unit) % crawlW
  const copies = Math.ceil((canvas.w - latestW + crawlGap) / crawlW) + 1
  const crawlAt = (copy: number, run: { left: number }) => latestW + tf * 0.9 + copy * crawlW + run.left - off

  // COMING UP
  const bf = Math.max(13, 24 * unit)
  const sf = Math.max(11, 15 * unit)
  const pad = 18 * unit
  const gap = 10 * unit
  const panelW = tall ? Math.min(room - edge * 2, 460 * unit) : Math.min(room * 0.36, 420 * unit)
  const inner = panelW - pad * 2
  const markW = inner * (tall ? 0.62 : 0.82)
  const nf = Math.max(11, 15 * unit)
  const high = bf * 1.3 + sf * 1.35 + 14 * unit
  const hf = Math.max(11, 14 * unit)
  // ...on the game's menu: two buttons the full width, then four rows of two small ones
  const gf = Math.max(12, 15 * unit)
  const gh = Math.max(32, 38 * unit)
  const gg = gap * 0.8
  const cell = (inner - gg) / 2
  const gridRows = Math.ceil((HUB_ITEMS.length - 2) / 2)
  const panelH = hubUi.on
    ? pad * 2 + markW / 4 + gap * 0.6 + nf * 1.5 + (gap + high) * 2 + gap + gridRows * gh + (gridRows - 1) * gg + gap * 0.6 + hf * 1.7
    : pad * 2 + markW / 4 + gap * 0.6 + nf * 1.5 + (gap + high) * 3 + gap * 0.6 + hf * 1.7
  const panelLeft = tall ? canvas.left + (room - panelW) / 2 : canvas.w - canvas.right - edge - panelW
  const freeTop = tall ? tickerTop + tk : canvas.top
  const freeBottom = tall ? canvas.h - canvas.bottom : tickerTop
  const panelTop = freeTop + Math.max(0, (freeBottom - freeTop - panelH) / 2)

  // under the anchor: the station, this morning's headline and, at the menu, the line that is being said
  const lowLeft = canvas.left + edge
  const lowW = (tall ? canvas.w - canvas.right - edge : panelLeft - edge) - lowLeft
  const station = t(N.station)
  const stf = Math.max(13, 22 * unit)
  const sdf = Math.max(11, 14 * unit)
  const rule = Math.max(2, 4 * unit)
  const stationW = wideOf(station, stf, true) + 22 * unit
  const storyW = tall ? lowW : lowW - stationW - rule
  const inset = 12 * unit
  const print = storyW - inset * 2
  const kf = Math.max(11, 15 * unit)
  // the red slip over the headline: where and when; a tape's name while it plays; a chapter filed and not read yet
  const slip = tape ? tape.title.toUpperCase() : filed ? t(H.filed, storyHud.chapter) : t(N.kicker)
  const kicker = slip.slice(0, Math.max(8, Math.floor((storyW - kf * 1.4) / (kf * 0.7 * 1.08))))
  const kickerW = Math.min(storyW, wideOf(kicker, kf, true) + kf * 1.4)
  const headOf = (text: string) => {
    const f = Math.max(12, Math.min(32 * unit, print / (text.length * 0.7 * 1.08)))
    const lines = wideOf(text, f, true) > print + 0.01 ? 2 : 1
    return { text, f, lines, h: f * 1.25 * lines + 10 * unit }
  }
  // the reel's story is the front page's; a returning player's own headline comes up with their line
  const reelHead = headOf(t(N.headline))
  // a chapter filed and not read yet is the news: the headline is its front page's
  const menuHead = headOf(t(filed ? EDITIONS[editionFor(storyHud.chapter)].headline : menuLine === OPENER.menu.again ? N.again : N.headline))
  const head = reel ? reelHead : menuHead
  const qf = Math.max(13, 20 * unit)
  const perLine = Math.max(8, Math.floor(print / (qf * 0.52)))
  // on the game's menu the line under it is whatever there is to say, in four lines at most: the tape that is playing,
  // what has just happened (ui.tsx toast), the open chapter once the player has been out, and until then the reel's last line
  const most = Math.floor((perLine * 4) / 1.1) - 4
  const told = !hub ? '' : tape ? (tape.who ? tape.who + ':  ' : '') + (tape.text || '. . .') : hubUi.noteLeft > 0 && hubUi.note ? hubUi.note : trips > 0 ? chapterLine() : ''
  const says = told ? (told.length > most ? told.slice(0, most).trimEnd() + '...' : told) : t(menuLine.says)
  const saidLines = Math.max(1, Math.ceil((says.length / perLine) * 1.1))
  const saidH = qf * 1.3 * saidLines + 10 * unit
  const lowBase = tall ? bandTop + bandH - 6 * unit : tickerTop - 16 * unit
  const reelLowTop = lowBase - kf * 1.9 - reelHead.h
  const menuLowTop = lowBase - kf * 1.9 - menuHead.h - saidH
  const lowTop = reel ? reelLowTop : menuLowTop
  const lowH = lowBase - lowTop

  // LIVE, in the corner
  const live = t(N.live)
  const vf = Math.max(11, 15 * unit)
  const dot = vf * 0.55
  const liveMark = wideOf(live, vf, true) + 2
  const liveW = dot + vf * 0.45 + liveMark + vf * 1.3
  const liveTop = tall ? bandTop + 8 * unit : canvas.top + 24 * unit

  // the exhibits' picture, during the reel: as big as the wall beside him (or, upright, the screen under the ticker) allows,
  // over a strip that holds the longest of the narrator's lines
  const frame = Math.max(2, 3 * unit)
  const skipH = hf * 2.2
  const x0 = tall ? canvas.left + edge : Math.max(canvas.left + edge, plate.w * SHOULDER_REACH)
  const x1 = canvas.w - canvas.right - edge
  const y0 = tall ? tickerTop + tk + edge : canvas.top + edge
  const y1 = tall ? canvas.h - canvas.bottom - skipH - 4 * unit : reelLowTop - 10 * unit
  const linesIn = (wide: number) => {
    const per = Math.max(8, Math.floor((wide - inset * 2) / (qf * 0.52)))
    return Math.max(...shots.map((x) => Math.ceil((t(x.says).length / per) * 1.1)))
  }
  let bigPic = x1 - x0 - frame * 2
  let bigLines = 1
  for (let i = 0; i < 3; i++) {
    bigLines = Math.max(bigLines, linesIn(bigPic))
    bigPic = Math.min(bigPic, ((y1 - y0 - (qf * 1.3 * bigLines + 10 * unit) - frame * 2) * ART.w) / ART.h)
  }
  bigLines = Math.max(bigLines, linesIn(bigPic))
  const bigStrip = qf * 1.3 * bigLines + 10 * unit
  const big = { w: bigPic + frame * 2, h: (bigPic * ART.h) / ART.w + bigStrip + frame * 2 }
  const bigLeft = x0 + (x1 - x0 - big.w) / 2
  const bigTop = y0 + (y1 - y0 - big.h) / 2

  // ...and at the menu: over his shoulder, where it is clear of him and of the words under him, with the exhibit's name
  // under it (all of it where all three fit, "EXHIBIT A" where they do not)
  const names = shots.map((x) => t(x.exhibit))
  const lf = Math.max(11, 14 * unit)
  const capH = lf * 1.8
  const smallW = Math.min(tall ? canvas.w * 0.34 : 340 * unit, (tall ? canvas.w - canvas.right - edge : panelLeft - edge * 2) - plate.w * ANCHOR_REACH)
  const smallPic = smallW - frame * 2
  const whole = names.every((name) => wideOf(name, lf, true) + 8 <= smallPic)
  const brief = (name: string) => name.split('/')[0].trim()
  const caption = whole ? names[index] : brief(names[index])
  const small = { left: (tall ? canvas.w - canvas.right - edge : panelLeft - edge * 2) - smallW, top: tall ? bandTop + 8 * unit : canvas.top + 62 * unit, w: smallW, h: (smallPic * ART.h) / ART.w + capH + frame * 2 }
  const shoulder = smallPic >= Math.max(...names.map((name) => wideOf(brief(name), lf, true))) + 8 && small.top + small.h <= menuLowTop - 4

  // where it is now: the reel's, the shoulder's, or on its way from one to the other. With no room over his shoulder it goes with the report.
  const k = reel ? 0 : settle * settle * (3 - 2 * settle)
  const win = shoulder ? { left: mix(bigLeft, small.left, k), top: mix(bigTop, small.top, k), w: mix(big.w, small.w, k) } : { left: bigLeft, top: bigTop, w: big.w }
  const stripH = shoulder ? mix(bigStrip, capH, k) : bigStrip
  const picW = win.w - frame * 2
  const picH = (picW * ART.h) / ART.w
  const pic = { left: win.left + frame, top: win.top + frame }
  const drawn = reel || shoulder || k < 1
  // the picture comes up out of the dark and goes back to it between exhibits (the reel's last stays, for the menu), and is pushed in on toward one point of it
  const show = reel ? Math.max(0, Math.min(1, clock / OPENER.cut, shot === shots.length - 1 ? 1 : (s.seconds - clock) / OPENER.cut)) : Math.max(0, Math.min(1, turned / TURN_IN, (N.turn - turned) / TURN_IN))
  const z = reel ? s.zoom[0] + (s.zoom[1] - s.zoom[0]) * Math.min(1, clock / s.seconds) : pushed ? s.zoom[1] : 1
  const u0 = s.toward[0] * (1 - 1 / z)
  const v1 = 1 - s.toward[1] * (1 - 1 / z)
  const uvs = [u0, v1 - 1 / z, u0, v1, u0 + 1 / z, v1, u0 + 1 / z, v1 - 1 / z]
  const tag = Math.max(11, 15 * unit)

  // the stamp comes down big and settles, across the foot of the picture: what the picture shows can still be seen over it.
  // Over his shoulder it is the word alone, and only where the longest of the three can be read.
  const word = t(s.stamp)
  const fitTo = (wide: number, letters: number) => (wide * 0.9) / (letters * 0.7 + 1.6)
  const down = reel ? clock >= s.stampAt : shoulder && fitTo(smallPic, Math.max(...shots.map((x) => t(x.stamp).length))) >= 11
  const pop = reel && down ? 1 + 0.6 * Math.max(0, 1 - (clock - s.stampAt) / 0.12) : 1
  const sb = Math.min(Math.max(reel ? 14 : 11, picH * 0.1), fitTo(picW, word.length))
  const hs = Math.max(sb * 0.36, Math.min(11, sb * 0.55))
  const slipW = word.length * sb * 0.7 + sb * 1.6
  const slipH = (reel ? hs * 1.5 : 0) + sb * 2.1
  // a rubber stamp's impression: a heavy rule, a gap, and a fine rule inside it
  const border = Math.max(2, sb * 0.09)
  const fine = Math.max(1, border * 0.45)
  const rim = border + Math.min(border * 0.9, sb * 0.1)
  // what is left for the words inside the rules, at the size the slip is this frame
  const within = slipW * pop - (rim + fine) * 2
  const slipLeft = slipW > picW * 0.62 ? pic.left + (picW - slipW) / 2 : pic.left + picW * 0.94 - slipW
  const slipTop = pic.top + Math.min(picH * 0.66, picH * 0.96 - slipH)

  return (
    <UiEntity key="news" uiTransform={{ width: '100%', height: '100%', opacity: up }}>
      {tall ? <UiEntity key="studio" uiTransform={{ ...at(0, 0), width: canvas.w, height: canvas.h }} uiBackground={{ color: STUDIO }} /> : null}
      <UiEntity key="anchor" uiTransform={{ ...at(plate.left, plate.top), width: plate.w, height: plate.h }} uiBackground={{ textureMode: 'stretch', texture: { src: openerPicture(N.picture) }, color: WHITE }} />
      <UiEntity key="live" uiTransform={{ ...at(canvas.left + edge, liveTop), width: liveW, height: vf * 1.9, justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: ON_AIR }}>
        <UiEntity uiTransform={{ width: dot, height: dot, margin: { right: vf * 0.45 }, borderRadius: dot / 2, flexShrink: 0 }} uiBackground={{ color: WHITE }} />
        <Label value={`<b>${live}</b>`} fontSize={vf} color={WHITE} textAlign="middle-center" uiTransform={{ width: liveMark, height: vf * 1.9, flexShrink: 0 }} />
      </UiEntity>
      {drawn ? (
        <UiEntity key="window" uiTransform={{ ...at(win.left, win.top), width: win.w, height: picH + stripH + frame * 2, flexDirection: 'column', borderWidth: frame, borderColor: SLATE, opacity: shoulder ? 1 : 1 - k }} uiBackground={{ color: NAVY }}>
          <UiEntity key="picture" uiTransform={{ width: picW, height: picH, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: openerPicture(s.picture) }, uvs, color: Color4.create(1, 1, 1, show) }} />
          <UiEntity key="under" uiTransform={{ width: picW, height: stripH, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            {reel ? (
              clock >= OPENER.speakAt ? <Label key="said" value={t(s.says)} fontSize={qf} color={WHITE} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: picW - inset * 2, height: qf * 1.3 * bigLines }} /> : null
            ) : (
              <Label key="caption" value={`<b>${caption}</b>`} fontSize={lf} color={GOLD} textAlign="middle-center" uiTransform={{ width: picW, height: stripH }} />
            )}
          </UiEntity>
        </UiEntity>
      ) : null}
      {reel ? (
        <UiEntity key="exhibit" uiTransform={{ ...at(pic.left + 8 * unit, pic.top + 8 * unit), width: Math.min(picW - 16 * unit, names[index].length * tag * 0.74 + tag * 1.6), height: tag * 2.2, justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: SHADE }}>
          <Label value={`<b>${names[index]}</b>`} fontSize={tag} color={GOLD} textAlign="middle-center" uiTransform={{ width: '100%', height: '100%' }} />
        </UiEntity>
      ) : null}
      {drawn && down ? (
        <UiEntity
          key="stamp"
          uiTransform={{ ...at(slipLeft - (slipW * (pop - 1)) / 2, slipTop - (slipH * (pop - 1)) / 2), width: slipW * pop, height: slipH * pop, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', borderWidth: border, borderColor: STAMP, opacity: reel ? 1 : show }}
          uiBackground={{ color: PAPER }}
        >
          <UiEntity key="impression" uiTransform={{ width: slipW * pop - rim * 2, height: slipH * pop - rim * 2, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', borderWidth: fine, borderColor: STAMP, flexShrink: 0 }}>
            {reel ? <Label key="office" value={t(OPENER.office)} fontSize={hs * pop} color={STAMP} textAlign="middle-center" uiTransform={{ width: within, height: hs * 1.5 * pop, flexShrink: 0 }} /> : null}
            <Label key="word" value={`<b>${word}</b>`} fontSize={sb * pop} color={STAMP} textAlign="middle-center" uiTransform={{ width: within, height: sb * 1.3 * pop, flexShrink: 0 }} />
          </UiEntity>
        </UiEntity>
      ) : null}
      <UiEntity key="lower" uiTransform={{ ...at(lowLeft, lowTop), width: lowW, height: lowH }}>
        {tall ? null : (
          <UiEntity key="station" uiTransform={{ width: stationW, height: lowH, flexDirection: 'column', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: NAVY }}>
            <Label value={`<b>${station}</b>`} fontSize={stf} color={WHITE} textAlign="middle-center" uiTransform={{ width: stationW, height: stf * 1.3, flexShrink: 0 }} />
            <Label value={t(N.desk)} fontSize={sdf} color={GOLD} textAlign="middle-center" uiTransform={{ width: stationW, height: sdf * 1.4, flexShrink: 0 }} />
          </UiEntity>
        )}
        {tall ? null : <UiEntity key="rule" uiTransform={{ width: rule, height: lowH, flexShrink: 0 }} uiBackground={{ color: GOLD }} />}
        <UiEntity key="story" uiTransform={{ width: storyW, height: lowH, flexDirection: 'column', flexShrink: 0 }}>
          <UiEntity key="kicker" uiTransform={{ width: kickerW, height: kf * 1.9, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: ON_AIR }}>
            <Label value={`<b>${kicker}</b>`} fontSize={kf} color={WHITE} textAlign="middle-center" uiTransform={{ width: kickerW, height: kf * 1.9 }} />
          </UiEntity>
          <UiEntity key="headline" uiTransform={{ width: storyW, height: head.h, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: SLATE }}>
            <Label value={`<b>${head.text}</b>`} fontSize={head.f} color={NIGHT} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: print, height: head.f * 1.25 * head.lines }} />
          </UiEntity>
          {reel ? null : (
            <UiEntity key="line" uiTransform={{ width: storyW, height: saidH, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: NAVY }}>
              <Label value={says} fontSize={qf} color={WHITE} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: print, height: qf * 1.3 * saidLines }} />
            </UiEntity>
          )}
        </UiEntity>
      </UiEntity>
      {/* the words go under the ticker's heading, which is drawn over them */}
      <UiEntity key="ticker" uiTransform={{ ...at(0, tickerTop), width: canvas.w, height: tk, overflow: 'hidden' }} uiBackground={{ color: STUDIO }}>
        {Array.from({ length: copies }, (_, i) =>
          runs.map((run, j) => (
            <Label key={`crawl-${i}-${j}`} value={run.text} fontSize={tf} color={PALE} textAlign="middle-center" textWrap="nowrap" uiTransform={{ ...at(crawlAt(i, run), 0), width: run.w, height: tk }} />
          ))
        )}
        {Array.from({ length: copies }, (_, i) =>
          runs.map((run, j) => (
            <UiEntity key={`dot-${i}-${j}`} uiTransform={{ ...at(crawlAt(i, run) + run.w + (crawlGap - crawlDot) / 2, (tk - crawlDot) / 2), width: crawlDot, height: crawlDot, borderRadius: crawlDot / 2 }} uiBackground={{ color: GOLD }} />
          ))
        )}
        <UiEntity key="latest" uiTransform={{ ...at(0, 0), width: latestW, height: tk, padding: { left: canvas.left }, justifyContent: 'center', alignItems: 'center' }} uiBackground={{ color: GOLD }}>
          <Label value={`<b>${latest}</b>`} fontSize={tf} color={NIGHT} textAlign="middle-center" uiTransform={{ width: latestW - canvas.left, height: tk }} />
        </UiEntity>
        <UiEntity key="ticker-rule" uiTransform={{ ...at(0, 0), width: canvas.w, height: Math.max(1, 2 * unit) }} uiBackground={{ color: GOLD }} />
      </UiEntity>
      {/* the TV's glass, over the broadcast and under the buttons */}
      <UiEntity key="glass" uiTransform={{ ...at(0, 0), width: canvas.w, height: canvas.h }} uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'crt.png' }, color: WHITE }} />
      {reel ? (
        <Label key="skip" value={t(OPENER.skip)} fontSize={hf} color={PALE} textAlign="middle-right" uiTransform={tall ? { ...at(canvas.left + edge, canvas.h - canvas.bottom - skipH), width: room - edge * 2, height: skipH } : { ...at(panelLeft, lowBase - skipH), width: panelW, height: skipH }} />
      ) : hub ? (
        page ? null : (
          <UiEntity key="menu" uiTransform={{ ...at(panelLeft, panelTop), width: panelW, height: panelH, flexDirection: 'column', alignItems: 'center', padding: pad, opacity: k }} uiBackground={framed('panel')}>
            <UiEntity key="mark" uiTransform={{ width: markW, height: markW / 4, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'logo.png' }, color: WHITE }} />
            <Label key="kudos" value={kudosHud.synced ? points(kudosHud.kudos) + ' KUDOS' : ''} fontSize={nf} color={MINT} textAlign="middle-right" uiTransform={{ width: inner, height: nf * 1.5, margin: { top: gap * 0.6 }, flexShrink: 0 }} />
            <Choice id="outside" label={outLabel()} note={t(N.notes.outside)} noteSize={sf} width={inner} height={high} size={bf} gold top={gap} on={pick === 0} click={() => act('outside')} />
            <Choice id="launch" label={t(H.launch)} note={launchNote()} noteSize={sf} width={inner} height={high} size={bf} top={gap} on={pick === 1} dead={!(kudosHud.synced && !kudosHud.launching && kudosHud.cargo > 0)} click={() => act('launch')} />
            {Array.from({ length: gridRows }, (_, row) => (
              <UiEntity key={'row-' + row} uiTransform={{ width: inner, height: gh, margin: { top: row ? gg : gap }, flexDirection: 'row', justifyContent: 'space-between', flexShrink: 0 }}>
                {/* called, not mounted: each is its own keyed box (a component here takes no key) */}
                {HUB_ITEMS.slice(2 + row * 2, 4 + row * 2).map((item, col) => Choice({ id: item, label: hubLabel(item), width: cell, height: gh, size: gf, plain: true, gold: hubNew(item), on: pick === 2 + row * 2 + col, click: () => act(item) }))}
              </UiEntity>
            ))}
            <Label key="hint" value={t(tape ? H.stop : H.hint)} fontSize={hf} color={PALE} textAlign="middle-center" uiTransform={{ width: inner, height: hf * 1.7, margin: { top: gap * 0.6 }, flexShrink: 0 }} />
          </UiEntity>
        )
      ) : (
        <UiEntity key="menu" uiTransform={{ ...at(panelLeft, panelTop), width: panelW, height: panelH, flexDirection: 'column', alignItems: 'center', padding: pad, opacity: k }} uiBackground={framed('panel')}>
          <UiEntity key="mark" uiTransform={{ width: markW, height: markW / 4, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'logo.png' }, color: WHITE }} />
          <Label key="next" value={`<b>${t(N.next)}</b>`} fontSize={nf} color={GOLD} textAlign="middle-center" uiTransform={{ width: inner, height: nf * 1.5, margin: { top: gap * 0.6 }, flexShrink: 0 }} />
          <Choice id="outside" label={t(WITNESSES.button)} note={t(N.notes.outside)} noteSize={sf} width={inner} height={high} size={bf} gold top={gap} click={() => choose('outside')} />
          <Choice id="guide" label={t(HOW_TO_PLAY.title)} note={t(N.notes.guide)} noteSize={sf} width={inner} height={high} size={bf} top={gap} click={() => choose('guide')} />
          <Choice id="paper" label={t(OPENER.menu.paper)} note={t(N.notes.paper)} noteSize={sf} width={inner} height={high} size={bf} top={gap} click={() => choose('paper')} />
          <Label key="hint" value={t(OPENER.menu.hint)} fontSize={hf} color={PALE} textAlign="middle-center" uiTransform={{ width: inner, height: hf * 1.7, margin: { top: gap * 0.6 }, flexShrink: 0 }} />
        </UiEntity>
      )}
      {/* a page of the game's menu: the broadcast goes dim behind it (the ticker runs on under a wide screen's) */}
      {hub && page ? <UiEntity key="dim" uiTransform={{ ...at(0, 0), width: canvas.w, height: tall ? canvas.h : tickerTop, pointerFilter: 'block' }} uiBackground={{ color: Color4.create(0.01, 0.02, 0.05, 0.78) }} /> : null}
      {hub && page ? <HubPage page={page} area={{ left: canvas.left, top: canvas.top, width: room, height: (tall ? canvas.h - canvas.bottom : tickerTop) - canvas.top }} onBack={closePage} /> : null}
    </UiEntity>
  )
}

/** What a small button of the game's menu is called. */
function hubLabel(item: HubItem) {
  const H = OPENER.hub
  if (item === 'guide') return t(HOW_TO_PLAY.title)
  if (item === 'music') return t(H.music, musicLabel())
  return t(item === 'ship' ? H.ship : item === 'suits' ? H.suits : item === 'board' ? H.board : item === 'crew' ? H.crew : item === 'tapes' ? H.tapes : H.paper)
}

/** A small button is gold while there is something behind it to do: a tape not played, an edition not read, a part or a suit the kudos reach, and HOW TO PLAY until the first cow. */
function hubNew(item: HubItem) {
  const k = kudosHud
  if (item === 'tapes') return tapesHud.fresh
  if (item === 'paper') return storyHud.unread
  if (item === 'guide') return newcomer() && !briefed
  if (item === 'ship') return k.synced && shipShelf(k.ship, k.kudos).some((part) => part.can)
  if (item === 'suits') return k.synced && k.claims.some((claim) => claim.state === 'open' && k.kudos >= claim.cost)
  return false
}

/** Under LAUNCH ALL COWS: what is in the cargo bay. */
function launchNote() {
  const H = OPENER.hub
  const k = kudosHud
  if (!k.synced) return t(H.wait)
  if (k.launching) return t(H.firing)
  if (k.cargo <= 0) return t(H.empty)
  return (k.cargo === 1 ? t(H.one) : t(H.many, k.cargo)) + (k.rare > 0 ? t(H.golden, k.rare) : '')
}

/** What is behind the news, and behind the light that takes the player from in front of it: the TV's snow, darkened, when the camera is on it; black when there is no house. The news comes up out of it, and goes off the air when the ship comes. */
const overTv = () => Color4.create(0.01, 0.02, 0.05, (inHouse ? 0.7 : 1) * fade)

export function StartScreen() {
  if (!startUi.open && fade <= 0) return null
  const { canvas } = hudLayout()
  const whole = { positionType: 'absolute' as const, position: { left: 0, top: 0 }, width: '100%' as const, height: '100%' as const, pointerFilter: 'block' as const }
  if (stage === 'start') {
    return (
      <UiEntity uiTransform={whole} uiBackground={{ color: Color4.create(0, 0, 0, fade) }}>
        <Start canvas={canvas} />
      </UiEntity>
    )
  }
  if (stage === 'house') {
    return (
      <UiEntity uiTransform={whole} onMouseDown={skipOpener}>
        <House canvas={canvas} />
      </UiEntity>
    )
  }
  // the news: the reel, where a click anywhere skips to the menu, and the menu, where only its buttons are clicked
  if (stage === 'reel' || (stage === 'menu' && !guide)) {
    return (
      <UiEntity uiTransform={whole} uiBackground={{ color: overTv() }} {...(stage === 'reel' ? { onMouseDown: skipOpener } : {})}>
        <News canvas={canvas} />
      </UiEntity>
    )
  }
  // Being taken: the ship's light comes down, and builds until it is all there is
  const beat = stage === 'taken' ? taken : 0
  const lift = Math.min(1, beat / TAKEN.total)
  const light = Math.min(1, beat / 1.1)
  const reach = Math.max(canvas.w, canvas.h) * (0.3 + 1.5 * lift)
  const white = Math.max(0, Math.min(1, (beat - TAKEN.white) / (TAKEN.total - TAKEN.white - 0.15)))
  const glow = beat > 0 ? (
    <UiEntity
      key="light"
      uiTransform={{ positionType: 'absolute', position: { left: (canvas.w - reach) / 2, top: (canvas.h - reach) / 2 }, width: reach, height: reach }}
      uiBackground={{ textureMode: 'stretch', texture: { src: UI + 'beam-glow.png' }, color: Color4.create(0.6, 1, 0.82, light) }}
    />
  ) : null
  const line = beat > TAKEN.line ? <Said text={t(collected)} canvas={canvas} foot={canvas.h * 0.17} /> : null
  const whiteOut = white > 0 ? <UiEntity key="white" uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(1, 1, 1, white) }} /> : null
  // ...in front of the TV: the menu is gone, and the light comes down into the living room
  if (stage === 'taken' && takenFrom === 'menu') {
    return (
      <UiEntity uiTransform={whole} uiBackground={{ color: overTv() }}>
        {glow}
        {line}
        {whiteOut}
      </UiEntity>
    )
  }
  const fit = (guide ? fitGuide : fitPage)(canvas.w - canvas.left - canvas.right, canvas.h - canvas.top - canvas.bottom)
  // with the TV as the menu the paper is leafed through from the first time it is opened
  const index = hubUi.on ? viewing : reading === 'arrival' ? shown : viewing
  const story = index < 0 ? null : EDITIONS[index]
  // The art behind covers the whole screen whatever its shape: scaled until both sides reach, centred, the rest cut off
  const cover = Math.max(canvas.w / ART.w, canvas.h / ART.h)
  // ...at the table, as seen from where the player sat: the light finds the table, the paper goes, and the
  // table falls away below, faster and faster
  const size = cover * (1 - 0.62 * lift * lift)
  const shake = 7 * lift * (canvas.h / ART.h)
  // in the player's hands; and, opened from the menu, coming to rest on the table
  const inHand = Math.max(0, 1 - beat / TAKEN.paper) * (reading === 'arrival' && stage === 'paper' ? sheet : 1)
  return (
    <UiEntity
      uiTransform={{
        positionType: 'absolute',
        position: { left: 0, top: 0 },
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        padding: { left: canvas.left, right: canvas.right, top: canvas.top, bottom: canvas.bottom },
        pointerFilter: 'block'
      }}
      uiBackground={{ color: Color4.create(0.02, 0.03, 0.04, fade) }}
    >
      <UiEntity
        key="backdrop"
        uiTransform={{ positionType: 'absolute', position: { left: (canvas.w - ART.w * size) / 2 + Math.sin(beat * 57) * shake, top: (canvas.h - ART.h * size) / 2 + Math.cos(beat * 43) * shake }, width: ART.w * size, height: ART.h * size }}
        uiBackground={{ textureMode: 'stretch', texture: { src: UI + (guide ? 'bg-briefing' : 'bg-desk') + '.jpg' }, color: Color4.create(1 - 0.45 * light, 1, 1 - 0.25 * light, fade) }}
      />
      {glow}
      {guide ? (
        <UiEntity uiTransform={{ opacity: fade, flexShrink: 0 }}>
          <Guide k={fit.k} layout={fit.page} />
        </UiEntity>
      ) : inHand <= 0 ? null : story ? (
        <UiEntity uiTransform={{ opacity: fade * inHand, flexShrink: 0 }}>
          {/* the paper lies on the table: a soft shadow down and to the right of it */}
          <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 12 * fit.k, top: 16 * fit.k }, width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(0, 0, 0, 0.5) }} />
          {fit.page === 'full' ? <FullPage k={fit.k} story={story} index={index} /> : <BriefPage k={fit.k} story={story} index={index} tall={fit.page === 'tall'} />}
        </UiEntity>
      ) : (
        <Label value={t('The presses are rolling...')} fontSize={22} font="serif" color={Color4.create(0.94, 0.9, 0.81, fade * inHand)} textAlign="middle-center" uiTransform={{ width: 420, height: 40 }} />
      )}
      {line}
      {whiteOut}
    </UiEntity>
  )
}
