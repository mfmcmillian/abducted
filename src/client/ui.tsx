import { tutorialEnding, TUTORIAL_ENDING_TEXT } from './tutorialEnding'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { t } from './i18n'
import ReactEcs, { Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { dragOffsetPx, startDrag } from './drag'
import { musicLevel, setMusicLevel } from './music'
import { RADIO_EPISODES } from './radioScript'
import { tierFor } from '../shared/cosmos'
import { FLIR, flirLine } from '../shared/batSignals'
import { CREW_RANKS, drawTickets, formatLong, GOLDEN, HOLE_CALL, rankFor, secondsToNextWeek, toNextRank } from '../shared/crew'
import { KUDOS } from '../shared/gameConfig'
import type { BeamState } from '../shared/pasture'
import { roman, SHIP, shipShelf } from '../shared/ship'
import { DRAW_PERIOD, DRAW_SUIT, SUIT_IDS, suitLook } from '../shared/suits'
import { emptyWeek, ordinal, points, standingLines } from '../shared/standing'
import { CHAPTERS } from '../shared/story'
import { CAST, lineFor } from '../shared/crewCast'
import { COACH, HOW_TO_PLAY, stepHeading } from '../shared/howToPlay'
import { objective } from '../shared/objective'

/** The last cosmos tier that still puts a tape on the bench by the door; past it the hole only grows. */
const LAST_TAPE_TIER = Math.max(...RADIO_EPISODES.map((e) => e.tier))

/** One-line toast at the bottom centre of the screen. */
let toastText = ''
let toastUntil = 0
/** Who is saying it, over a spoken line that has a speaker (the crew on the deck); '' for everything else. */
let toastWho = ''
let now = 0

/** While a subtitle line is on screen, ordinary toasts wait their turn instead of replacing it. */
let subtitleUntil = 0
let heldToast: { text: string; seconds: number } | null = null

/**
 * The start screen (client/startScreen.tsx). `open`: a full-screen sheet is up (the paper or HOW
 * TO PLAY). `arriving`: the opening still has the player, from the first frame until they stand
 * free on the deck (the paper, being taken, the beam, a new player's briefing). While either is
 * true nothing else is said: toasts wait, and the longest one that arrived (the welcome) is shown
 * when the player can act on it.
 * `onGuide` opens the same screen at HOW TO PLAY; false when something else has the screen.
 * `onLanded` is called by the arrival beam (client/arrival.ts) when it sets the player down; true
 * when HOW TO PLAY takes a new player from there and keeps the controls.
 * `onFly` is called once the screen has let go of a player who has not played yet: the ship puts
 * them in the pod for their first round (client/game.ts), so nobody starts out lost on the deck.
 */
export const startUi = { open: false, arriving: false, onGuide: (): boolean => false, onLanded: (): boolean => false, onFly: () => {} }

/**
 * The opening's set: the street, the house and the TV inside the Earth (client/earthZoom.ts
 * builds them and owns the camera; client/startScreen.tsx plays the opening). `start` puts the
 * camera in the street and walks the player's double up to the house, in through the window
 * and across the living room to the TV; `onTv` is called when the TV's snow fills the view.
 * It is false, and nothing has happened, if the set cannot be used. `toTv` cuts straight to
 * the TV; `end` gives the camera back to the player.
 */
export const houseUi = { start: (_onTv: () => void): boolean => false, toTv: () => {}, end: () => {} }

/**
 * Which step a guided player is on, 1 to 4 (src/shared/howToPlay.ts COACH), or 0 when they
 * are not being guided. Written by client/onboarding.ts, drawn by `Coach`.
 */
export const guideHud = { step: 0 }

/**
 * What is said at the foot of the screen (the pick up prompt, toasts, the coach) moves up by
 * `lift` pixels while something taller than the room under it is there: the card of a tape
 * that is playing (client/tapeDeck.tsx), which writes it.
 */
export const speechUi = { lift: 0 }

/**
 * The tapes, for the dock's TAPES button: `fresh` while there is one the player has not played, and
 * `onOpen` lays them out over the screen as a click on the bench by the door does. Written by client/radio.ts.
 */
export const tapesHud = { fresh: false, onOpen: () => {} }

/**
 * The TV is the game's menu (the owner's direction of 2026-12-09, docs/V1-DIRECTION.md). The
 * player is never set down on the ship: the morning news on the TV in their living room stays
 * on, COMING UP is the menu, and the ship is only seen in the shots (being taken up for a round,
 * the cargo bay's cows going to the black hole). What the dock's tabs showed are pages of that
 * menu (`HubPage`). client/startScreen.tsx owns the TV and fills in the functions.
 *
 * `on` is set once, by src/index.ts. With it off every screen behaves as it did when the ship
 * was walked, which is how the tests of those screens still run them.
 * `atMenu`: the menu is up with nothing over it. `home`: the TV has the screen (the menu, or
 * anything read from it). `leave` gives the camera back for a shot, false if the TV does not
 * have it. `toMenu` puts the player back in front of the TV, with a line about where they have
 * been. `note` is what is said under the anchor for `noteLeft` more seconds: at the TV nothing
 * is said over the menu, so a toast becomes that line.
 */
export const hubUi = {
  on: false,
  atMenu: (): boolean => false,
  home: (): boolean => false,
  leave: (): boolean => false,
  toMenu: (_note = '') => {},
  note: '',
  noteLeft: 0
}

export function toast(text: string, seconds = 7) {
  // at the TV it is the line under the anchor (client/startScreen.tsx)
  if (hubUi.on && startUi.open) {
    if (text) {
      hubUi.note = text
      hubUi.noteLeft = seconds
    }
    return
  }
  if (text && (startUi.open || startUi.arriving)) {
    if (!heldToast || seconds >= heldToast.seconds) heldToast = { text, seconds }
    return
  }
  if (text && now < subtitleUntil) {
    heldToast = { text, seconds }
    return
  }
  toastText = text
  toastUntil = now + seconds
  toastWho = ''
}

/**
 * A spoken line (the tour, the archive, the crew). Takes the toast slot and keeps it until the line
 * is over; '' clears it. `who` heads it with whoever is speaking (client/crewCast.ts).
 */
export function subtitle(text: string, seconds = 0, who = '') {
  toastText = text
  toastUntil = now + seconds
  toastWho = text ? who : ''
  subtitleUntil = text ? toastUntil : 0
}

function releaseHeldToast() {
  if (!heldToast || startUi.open || startUi.arriving || now < subtitleUntil) return
  const held = heldToast
  heldToast = null
  toast(held.text, held.seconds)
}

/** `feeding`: the round's cows are on their way to the black hole and the shot of it has the screen (client/volley.ts). */
export type HudMode = 'hidden' | 'practice' | 'countdown' | 'playing' | 'finalizing' | 'results' | 'feeding'
/**
 * The round's cows, on the results screen: there are none (`none`), the server has not taken the
 * round yet (`wait`), they can be fed to the black hole (`ready`), the server has been asked
 * (`sending`), or it is settled (`done`: fed, or no longer there to feed).
 */
export type FeedState = 'none' | 'wait' | 'ready' | 'sending' | 'done'
export type { BeamState }

/** Cow game HUD state, written by client/game.ts. */
export const hud = {
  mode: 'hidden' as HudMode,
  score: 0,
  cows: 0,
  /** golden cows caught this round */
  golden: 0,
  /** seconds the golden cow on the field has left; 0 when there is none */
  goldenLeft: 0,
  /** multiplier the next catch will get */
  combo: 1,
  secondsLeft: 0,
  beam: 'ready' as BeamState,
  /** the bar under the beam's name: how wide the ring has grown, how far the charge is, how much cooldown is left (0..1) */
  beamBar: 0,
  /** what the last drop was worth, said in the middle of the screen for `left` seconds: 'TRIPLE' and its points, or the combo going */
  callout: { title: '', points: 0, gold: false, lost: false, left: 0 },
  /** seconds of the stampede left; 0 when the herds are not running as one */
  stampede: 0,
  /** near the fence */
  edge: false,
  /** practice: has the tutorial cow been caught */
  practiceDone: false,
  practiceHint: '',
  /** 3, 2, 1, GO */
  countdown: '',
  /** `paid`: kudos the server paid for the round (0 until it answers) */
  results: { score: 0, cows: 0, golden: 0, attempts: 0, successes: 0, bestDrop: 0, best: 0, isBest: false, paid: 0, saved: '' },
  /** this week's leaderboard and where this pilot stands on it, for the results screen (written by client/game.ts) */
  week: emptyWeek(),
  /** FEED THE BLACK HOLE on the results screen: where the round's cows stand, and what the hole took and paid once it has */
  feed: { state: 'none' as FeedState, cows: 0, golden: 0, kudos: 0 },
  /** chapters of the story filed when the results came up (-1: not known), so the screen can say when the round filed one */
  storyFrom: -1,
  onSkip: () => {},
  onReplay: () => {},
  /** fire the round's cows at the black hole */
  onFeed: () => {},
  onExit: () => {},
  /** PLAY on the dock: the ship puts the player in the pod for a round. False when it cannot just now. */
  onPlay: (): boolean => false,
  /** BOARD on the dock: ask the server where this pilot stands on the week's board now */
  onBoard: () => {},
  /** quit mid-round and go back down to the dome */
  onLeave: () => {}
}

/** Kudos loop readout (cargo bay / launcher / black hole), written by client/cargo.ts. */
export const kudosHud = {
  synced: false,
  kudos: 0,
  /** lifetime kudos earned: sets the crew rank */
  earned: 0,
  /** cows this player fed the hole today (UTC) */
  today: 0,
  cargo: 0,
  /** how many of the cargo bay cows are golden */
  rare: 0,
  launched: 0,
  /** how many of this player's cows floating outside are golden */
  goldOutside: 0,
  nextHoleIn: 0,
  carrying: false,
  carryingRare: false,
  /** cows floating outside, everyone's */
  floating: 0,
  /** someone has paid for the hole and it is on its way */
  holeCalled: false,
  mass: 0,
  toNext: 0,
  /** the ship's day, written by client/crew.ts */
  day: { target: 0, fed: 0, done: false, streak: 0, bonus: 0, resetIn: 0, crew: [] as { name: string; cows: number; rank: number }[] },
  /** the suits that can be claimed with kudos (the SUITS tab); empty when the World has none configured */
  claims: [] as { id: string; name: string; cost: number; state: string; needs: string }[],
  claimNote: '',
  /** ship upgrades: the level of each part, in SHIP_PARTS order (src/shared/ship.ts) */
  ship: [0, 0, 0, 0] as number[],
  /** fit the next level of a part, for kudos */
  onFit: (_id: string) => {},
  onCallHole: () => {},
  /** LAUNCH ALL COWS on the dock has been pressed and the server has not answered yet */
  launching: false,
  /** fire every cow in the cargo bay at the black hole (client/game.ts) */
  onLaunch: () => {},
  onClaim: (_id: string) => {}
}

/**
 * Story mode readout (src/shared/story.ts), written by client/story.ts. `chapter` is how many
 * chapters this player has filed, `progress` the count towards the open one.
 */
export const storyHud = {
  synced: false,
  chapter: 0,
  progress: 0,
  /** an edition has been printed that this player has not opened yet */
  unread: false,
  /** the note shown once when a chapter is filed; `left` is the seconds it still has on screen */
  banner: { title: '', short: '', lines: [] as string[], left: 0 },
  /** open the paper (client/startScreen.tsx); false when something else has the screen */
  onRead: (_ending = false): boolean => false
}

const GREEN = Color4.create(0.6, 1, 0.75, 1)
const DIM = Color4.create(0.7, 0.8, 0.9, 0.9)

function Toast() {
  const completion = tutorialEnding.active && hud.mode === 'hidden' && !zoomUi.active
  const message = completion ? (tutorialEnding.reward > 0 ? '+' + tutorialEnding.reward + ' KUDOS CONFIRMED\n' : '') + TUTORIAL_ENDING_TEXT : toastText
  if (!completion && (!message || now > toastUntil)) return null
  const { canvas } = hudLayout()
  const width = Math.min(680, canvas.w - canvas.left - canvas.right - 48)
  const fontSize = canvas.w < 900 ? 18 : 22
  const lines = Math.max(1, message.split('\n').reduce((total, line) => total + Math.max(1, Math.ceil(line.length / (width / (fontSize * 0.55)))), 0))
  return (
    <UiEntity
      uiTransform={{
        width: '100%',
        height: '100%',
        positionType: 'absolute',
        position: { top: 0, left: 0 },
        justifyContent: 'center',
        alignItems: 'flex-end',
        flexDirection: 'row',
        padding: { bottom: canvas.bottom + 220 + speechUi.lift }
      }}
    >
      <UiEntity uiTransform={{ width, padding: { top: 18, bottom: 18, left: 24, right: 24 }, flexDirection: 'column' }} uiBackground={framed('plate')}>
        {toastWho && !completion ? <Label value={toastWho} fontSize={canvas.w < 900 ? 13 : 15} color={GOLD} textAlign="middle-center" uiTransform={{ width: '100%', height: 24, flexShrink: 0 }} /> : null}
        <Label value={message} fontSize={fontSize} color={Color4.White()} textAlign="middle-center" uiTransform={{ width: '100%', height: Math.max(40, lines * fontSize * 1.35), flexShrink: 0 }} />
      </UiEntity>
    </UiEntity>
  )
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${r < 10 ? '0' : ''}${r}`
}

const BEAM_LABEL: Record<BeamState, [string, Color4]> = {
  ready: ['BEAM READY', GREEN],
  widening: ['WIDENING...', Color4.create(1, 0.82, 0.4, 1)],
  charging: ['CHARGING...', Color4.create(1, 0.9, 0.4, 1)],
  active: ['BEAM ACTIVE', Color4.create(0.5, 0.95, 1, 1)],
  cooldown: ['COOLDOWN', Color4.create(0.6, 0.6, 0.65, 1)]
}

/** Timer, score, cows and combo across the top; what the last drop was worth under it; readiness and edge warning lower centre. */
function PlayingHud() {
  const inRound = hud.mode === 'playing' || hud.mode === 'finalizing'
  const lastTen = inRound && hud.secondsLeft <= 10
  const [beamKey, beamColor] = BEAM_LABEL[hud.beam]
  const beamText = hud.beam === 'widening' && hud.beamBar >= 1 ? t('LET GO TO DROP') : t(beamKey)
  const call = hud.callout
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, justifyContent: 'flex-start', alignItems: 'center', flexDirection: 'column', padding: { top: 24 } }}
    >
      <UiEntity uiTransform={{ padding: { top: 8, bottom: 8, left: 26, right: 26 }, flexDirection: 'row', alignItems: 'center' }} uiBackground={framed('plate')}>
        <Label value={inRound ? formatTime(hud.secondsLeft) : t('PRACTICE')} fontSize={lastTen ? 34 : 26} color={lastTen ? Color4.create(1, 0.45, 0.4, 1) : Color4.White()} />
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={t('SCORE  {0}', hud.score)} fontSize={26} color={GREEN} />
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={t('COWS  {0}', hud.cows)} fontSize={26} color={Color4.White()} />
        {hud.golden > 0 ? <UiEntity uiTransform={{ width: 36 }} /> : null}
        {hud.golden > 0 ? <Label value={t('GOLDEN  {0}', hud.golden)} fontSize={26} color={GOLD} /> : null}
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={`x${hud.combo.toFixed(2)}`} fontSize={22} color={hud.combo > 1 ? Color4.create(1, 0.85, 0.4, 1) : DIM} />
      </UiEntity>
      <UiEntity uiTransform={{ height: 6 }} />
      {inRound && hud.goldenLeft > 0 ? (
        <UiEntity uiTransform={{ padding: { top: 6, bottom: 6, left: 20, right: 20 }, margin: { bottom: 6 } }} uiBackground={framed('plate-gold')}>
          <Label value={t('GOLDEN COW ON THE FIELD  ·  {0}x KUDOS  ·  {1}s', GOLDEN.multiplier, Math.ceil(hud.goldenLeft))} fontSize={22} color={GOLD} />
        </UiEntity>
      ) : null}
      {inRound && hud.stampede > 0 ? (
        <UiEntity uiTransform={{ padding: { top: 6, bottom: 6, left: 20, right: 20 }, margin: { bottom: 6 } }} uiBackground={framed('plate-gold')}>
          <Label value={t('STAMPEDE  ·  every herd runs as one  ·  {0}s', Math.ceil(hud.stampede))} fontSize={22} color={Color4.create(1, 0.62, 0.35, 1)} />
        </UiEntity>
      ) : null}
      <Label value={t('WASD to fly  ·  click or E drops the beam  ·  hold to widen it')} fontSize={22} color={DIM} />

      {inRound && call.left > 0 ? (
        <UiEntity
          uiTransform={{ positionType: 'absolute', position: { top: '23%' }, padding: { top: 8, bottom: 8, left: 30, right: 30 }, flexDirection: 'column', alignItems: 'center', opacity: Math.min(1, call.left / 0.35) }}
          uiBackground={framed(call.gold ? 'plate-gold' : 'plate')}
        >
          {call.title ? <Label value={t(call.title)} fontSize={36} color={call.lost ? Color4.create(1, 0.5, 0.4, 1) : GOLD} textAlign="middle-center" /> : null}
          {call.points > 0 ? <Label value={'+' + call.points} fontSize={call.title ? 24 : 32} color={GREEN} textAlign="middle-center" /> : null}
          {call.gold ? <Label value={t('golden cow: {0}x kudos', GOLDEN.multiplier)} fontSize={18} color={GOLD} textAlign="middle-center" /> : null}
        </UiEntity>
      ) : null}

      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 116, right: 24 } }}>
        {/* in a round it ends the round early: the results, and the cows caught so far, are still the pilot's */}
        <HudButton id="leave" text={hud.mode === 'playing' ? t('END ROUND') : t('LEAVE GAME')} width={210} click={() => hud.onLeave()} />
      </UiEntity>

      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 150 }, flexDirection: 'column', alignItems: 'center' }}>
        {hud.edge ? <Label value={t('EDGE OF THE PASTURE')} fontSize={22} color={Color4.create(1, 0.5, 0.4, 1)} /> : null}
        <UiEntity uiTransform={{ padding: { top: 6, bottom: 8, left: 18, right: 18 }, flexDirection: 'column', alignItems: 'center' }} uiBackground={framed('plate')}>
          <Label value={beamText} fontSize={24} color={beamColor} />
          <UiEntity uiTransform={{ width: 200, height: 5, margin: { top: 4 }, flexShrink: 0 }} uiBackground={{ color: Color4.create(1, 1, 1, 0.12) }}>
            <UiEntity uiTransform={{ width: Math.round(200 * Math.max(0, Math.min(1, hud.beamBar))), height: 5 }} uiBackground={{ color: beamColor }} />
          </UiEntity>
        </UiEntity>
      </UiEntity>

      {hud.mode === 'practice' ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '20%' }, padding: { top: 14, bottom: 14, left: 30, right: 30 }, flexDirection: 'column', alignItems: 'center' }} uiBackground={framed('plate')}>
          <Label value={hud.practiceDone ? t('GOT ONE!') : t('PRACTICE')} fontSize={28} color={GREEN} textAlign="middle-center" />
          <UiEntity uiTransform={{ height: 6 }} />
          <Label
            value={hud.practiceHint}
            fontSize={20}
            color={Color4.White()}
            textAlign="middle-center"
          />
          {!hud.practiceDone ? (
            <UiEntity uiTransform={{ margin: { top: 12 } }}>
              <HudButton id="skip" text={t('SKIP PRACTICE  (F)')} width={280} click={() => hud.onSkip()} />
            </UiEntity>
          ) : null}
        </UiEntity>
      ) : null}

      {hud.countdown ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '34%' }, padding: { top: 18, bottom: 18, left: 60, right: 60 }, flexDirection: 'column', alignItems: 'center' }} uiBackground={framed('plate')}>
          <Label value={hud.countdown} fontSize={72} color={GREEN} textAlign="middle-center" />
          <Label value={t('3 minutes · catch as many cows as you can')} fontSize={22} color={Color4.White()} textAlign="middle-center" />
          <Label value={t('Tap for one cow. Hold to widen the beam for a herd.')} fontSize={20} color={DIM} textAlign="middle-center" />
        </UiEntity>
      ) : null}

      {hud.mode === 'finalizing' ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '38%' }, padding: { top: 18, bottom: 18, left: 40, right: 40 } }} uiBackground={framed('plate')}>
          <Label value={t('TIME!')} fontSize={48} color={GREEN} textAlign="middle-center" />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

/** Names on the results screen's board are cut to this many letters, so the longest still clears the score. */
const WEEK_NAME = 16

/**
 * This week's top ten, beside the results: the same ten as the board on the dome wall, with this
 * pilot's row lit. A pilot further down than tenth gets a row of their own under the ten.
 */
function WeekBoard() {
  const { S } = hudLayout()
  const w = hud.week
  const lit = Color4.create(0.4, 0.95, 1, 0.16)
  const medals = [GOLD, Color4.create(0.82, 0.9, 1, 1), Color4.create(0.9, 0.56, 0.28, 1)]
  const row = (key: string, place: string, name: string, score: string, color: Color4, mine: boolean) => (
    <UiEntity key={key} uiTransform={{ width: '100%', height: S(26), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }} uiBackground={mine ? { color: lit } : undefined}>
      <Label value={place} fontSize={S(15)} color={color} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(58), height: S(24), margin: { left: S(6) } }} />
      <Label value={name} fontSize={S(15)} color={color} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(186), height: S(24) }} />
      <Label value={score} fontSize={S(15)} color={color} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: S(84), height: S(24), margin: { right: S(6) } }} />
    </UiEntity>
  )
  const below = w.known && w.place > w.entries.length
  return (
    <UiEntity uiTransform={{ width: S(388), margin: { left: S(16) }, padding: { top: S(20), bottom: S(20), left: S(24), right: S(24) }, flexDirection: 'column', flexShrink: 0 }} uiBackground={framed('panel')}>
      <UiEntity uiTransform={{ width: '100%', height: S(30), flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        <Label value={t('THIS WEEK')} fontSize={S(20)} color={GOLD} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(140), height: S(28) }} />
        <Label value={t('new board in {0}', formatLong(secondsToNextWeek(Date.now())))} fontSize={S(13)} color={DIM} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: S(190), height: S(24) }} />
      </UiEntity>
      <UiEntity uiTransform={{ height: S(6), flexShrink: 0 }} />
      {w.entries.length === 0 ? <Label value={t('No rounds on the board yet this week.')} fontSize={S(15)} color={DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: '100%', height: S(26), flexShrink: 0 }} /> : null}
      {w.entries.map((entry, i) => {
        const mine = w.known && w.place === i + 1
        return row(`place-${i}`, ordinal(i + 1), entry.name.toUpperCase().slice(0, WEEK_NAME), points(entry.score), mine ? GREEN : medals[i] ?? Color4.White(), mine)
      })}
      {below ? row('more', '', '. . .', '', DIM, false) : null}
      {below ? row('mine', ordinal(w.place), t('YOU'), points(w.best), GREEN, true) : null}
      {w.champion ? <UiEntity uiTransform={{ height: S(8), flexShrink: 0 }} /> : null}
      {w.champion ? <Label value={t('last week: {0}  ·  {1}', w.champion.toUpperCase().slice(0, WEEK_NAME), points(w.championScore))} fontSize={S(13)} color={DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: '100%', height: S(22), flexShrink: 0 }} /> : null}
    </UiEntity>
  )
}

function Results() {
  const r = hud.results
  const accuracy = r.attempts > 0 ? Math.round((r.successes / r.attempts) * 100) : 0
  // where the round leaves this pilot on the week's board; the board itself goes beside it where there is room
  const week = standingLines(hud.week, r.score, t)
  const { canvas, S } = hudLayout()
  const high = canvas.h - canvas.top - canvas.bottom
  const wide = canvas.w - canvas.left - canvas.right
  const beside = wide >= 1100 && high >= 560
  // the ship's parts go under the round where the screen is tall enough for them; where it is not,
  // one line says which part the kudos would buy
  const strip = high >= 700 && wide >= 800
  const ready = strip || high < 520 ? undefined : shipShelf(kudosHud.ship, kudosHud.kudos).find((part) => part.can)
  // a phone on its side has no room for three more lines: the place and the gap share one
  const short = high < 520
  // the round's cows: fed to the black hole from here, with one button
  const f = hud.feed
  const toFeed = f.state === 'wait' || f.state === 'ready' || f.state === 'sending'
  const pay = f.kudos > 0 ? (r.paid > 0 ? t('+{0} KUDOS FOR THE HAUL  ·  +{1} FROM THE BLACK HOLE', r.paid, f.kudos) : t('+{0} KUDOS FROM THE BLACK HOLE', f.kudos)) : r.paid > 0 ? t('+{0} KUDOS FOR THE HAUL', r.paid) : ''
  // and the story: chapter notes are only shown on the ship, so a chapter this round filed is said here
  const open = storyHud.synced ? CHAPTERS[storyHud.chapter] : undefined
  const filed = storyHud.synced && hud.storyFrom >= 0 && storyHud.chapter > hud.storyFrom ? CHAPTERS[storyHud.chapter - 1] : undefined
  const story = short ? '' : filed ? t('CHAPTER {0} FILED  ·  {1}', storyHud.chapter, t(filed.title).toUpperCase()) : open ? t('CHAPTER {0} OF {1}  ·  {2}', storyHud.chapter + 1, CHAPTERS.length, t(open.goal)) + (open.need > 1 ? `  ·  ${storyHud.progress} / ${open.need}` : '') : ''
  const after = story && filed && wide >= 700 ? (open ? t('Next: {0}', t(open.goal)) : hubUi.on ? t('That was the last chapter. The paper is on the TV.') : t('That was the last chapter. The paper is on the ship.')) : ''
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, justifyContent: 'center', alignItems: 'center', flexDirection: 'row' }}>
      <UiEntity uiTransform={{ padding: { top: 22, bottom: 22, left: 48, right: 48 }, flexDirection: 'column', alignItems: 'center', minWidth: 420 }} uiBackground={framed('panel')}>
        <Label value={t('ROUND OVER')} fontSize={22} color={DIM} textAlign="middle-center" />
        <Label value={points(r.score)} fontSize={short ? 44 : 64} color={GREEN} textAlign="middle-center" />
        {short ? null : <Label value={r.isBest ? t('NEW BEST THIS SESSION') : t('best this session  {0}', points(r.best))} fontSize={18} color={r.isBest ? Color4.create(1, 0.85, 0.4, 1) : DIM} textAlign="middle-center" />}
        {week.head && !short ? <UiEntity uiTransform={{ height: 10 }} /> : null}
        {week.head && !short ? <Label value={week.head} fontSize={week.pending ? 16 : 24} color={week.pending ? DIM : week.lead ? GOLD : Color4.White()} textAlign="middle-center" /> : null}
        {week.detail && !short ? <Label value={week.detail} fontSize={18} color={GREEN} textAlign="middle-center" /> : null}
        {week.note && !short ? <Label value={week.note} fontSize={15} color={DIM} textAlign="middle-center" /> : null}
        {/* a phone on its side: the place and the gap on one line when the line is short enough for the screen */}
        {week.head && short ? <Label value={week.detail && week.head.length + week.detail.length <= 65 ? `${week.head}  ·  ${week.detail}` : week.head} fontSize={14} color={week.pending ? DIM : week.lead ? GOLD : Color4.White()} textAlign="middle-center" /> : null}
        <UiEntity uiTransform={{ height: 14 }} />
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          <Stat label={t('COWS')} value={`${r.cows}`} />
          {r.golden > 0 ? <Stat label={t('GOLDEN')} value={`${r.golden}`} color={GOLD} /> : null}
          <Stat label={t('DROPS')} value={`${r.attempts}`} />
          <Stat label={t('BEST DROP')} value={`${r.bestDrop}`} />
          <Stat label={t('ACCURACY')} value={`${accuracy}%`} />
        </UiEntity>
        <UiEntity uiTransform={{ height: 10 }} />
        {pay ? <Label value={pay} fontSize={short ? 16 : 20} color={GOLD} textAlign="middle-center" /> : null}
        <Label value={r.saved} fontSize={short ? 13 : 16} color={DIM} textAlign="middle-center" />
        {story ? <UiEntity uiTransform={{ height: 6 }} /> : null}
        {story ? <Label value={story} fontSize={15} color={filed ? GOLD : DIM} textAlign="middle-center" /> : null}
        {after ? <Label value={after} fontSize={15} color={Color4.White()} textAlign="middle-center" /> : null}
        <UiEntity uiTransform={{ height: 14 }} />
        {strip ? <ShipStrip /> : null}
        {strip ? <UiEntity uiTransform={{ height: 14 }} /> : null}
        {ready ? <Label value={t('Ship upgrade ready: press {0} to fit {1} for {2} KUDOS.', SHIP_KEYS[ready.id], ready.name + ' ' + roman(ready.level + 1), ready.cost)} fontSize={15} color={GOLD} textAlign="middle-center" /> : null}
        {ready ? <UiEntity uiTransform={{ height: 10 }} /> : null}
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          {toFeed ? (
            <HudButton id="feed" text={f.state === 'sending' ? t('FIRING...') : t('FEED THE BLACK HOLE  (E)')} primary disabled={f.state !== 'ready'} width={S(285)} click={() => hud.onFeed()} />
          ) : (
            <HudButton id="replay" text={t('PLAY AGAIN  (E)')} primary width={240} click={() => hud.onReplay()} />
          )}
          <UiEntity uiTransform={{ width: 12 }} />
          <HudButton id="exit" text={hubUi.on ? t('BACK TO THE TV  (F)') : t('BACK TO THE DOME  (F)')} width={toFeed ? S(250) : 300} click={() => hud.onExit()} />
        </UiEntity>
      </UiEntity>
      {beside ? <WeekBoard /> : null}
    </UiEntity>
  )
}

/** The key that fits each part on the results screen: 1 to 4, in the order of the shelf. */
const SHIP_KEYS: Record<string, number> = {}
shipShelf(null, 0).forEach((part, i) => { SHIP_KEYS[part.id] = i + 1 })

/** A part's level as lights: one for each level there is, lit for each one fitted. */
function Pips(props: { level: number; size: number; on: Color4; off: Color4 }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
      {Array.from({ length: SHIP.levels }, (_v, i) => (
        <UiEntity key={'pip-' + i} uiTransform={{ width: props.size, height: props.size, margin: { right: props.size * 0.4 }, flexShrink: 0 }} uiBackground={{ color: i < props.level ? props.on : props.off }} />
      ))}
    </UiEntity>
  )
}

/**
 * The ship's parts under a finished round (shared/ship.ts): the kudos the round paid can be spent
 * on the next one before it starts. A part that can be paid for is lit; a click or its key (1 to
 * 4, client/game.ts) fits it. The dock's SHIP tab is the same shelf.
 */
function ShipStrip() {
  const k = kudosHud
  const shelf = shipShelf(k.ship, k.kudos)
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
      <Label value={k.synced ? t('SHIP UPGRADES  ·  {0} KUDOS TO SPEND  ·  KEYS 1 TO 4', points(k.kudos)) : t('SHIP UPGRADES')} fontSize={14} color={DIM} textAlign="middle-center" textWrap="nowrap" uiTransform={{ width: 624, height: 20 }} />
      <UiEntity uiTransform={{ height: 6 }} />
      <UiEntity uiTransform={{ flexDirection: 'row' }}>
        {shelf.map((part, i) => {
          const id = 'strip-' + part.id
          const over = hoveredAction === id
          const lit = k.synced && part.can
          const ink = lit ? INK : Color4.White()
          return (
            <UiEntity key={id} uiTransform={{ width: 150, height: 72, margin: { left: i ? 8 : 0 }, padding: { top: 6, bottom: 6, left: 8, right: 8 }, flexDirection: 'column', flexShrink: 0 }}
              uiBackground={framed(lit ? (over ? 'button-hover' : 'button-gold') : over && !part.full ? 'tile-hover' : 'tile')}
              onMouseEnter={() => { hoveredAction = id }} onMouseLeave={() => { hoveredAction = '' }} onMouseDown={() => { if (!part.full) k.onFit(part.id) }}>
              <Label value={`${i + 1}  ${part.name.toUpperCase()}`} fontSize={13} color={ink} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: 134, height: 18 }} />
              <UiEntity uiTransform={{ width: 134, height: 22, flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
                <Pips level={part.level} size={9} on={lit ? INK : GOLD} off={lit ? Color4.create(0, 0, 0, 0.22) : Color4.create(0.3, 0.4, 0.46, 1)} />
                <Label value={part.full ? t('FITTED') : t('{0} KUDOS', part.cost)} fontSize={14} color={part.full ? GOLD : lit ? INK : DIM} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: 94, height: 22 }} />
              </UiEntity>
              <Label value={part.full ? part.now : part.next} fontSize={12} color={lit ? INK : DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: 134, height: 18 }} />
            </UiEntity>
          )
        })}
      </UiEntity>
    </UiEntity>
  )
}

function Stat(props: { label: string; value: string; color?: Color4 }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', margin: { left: 14, right: 14 } }}>
      <Label value={props.value} fontSize={26} color={props.color ?? Color4.White()} textAlign="middle-center" />
      <Label value={props.label} fontSize={18} color={DIM} textAlign="middle-center" />
    </UiEntity>
  )
}

export function hudLayout() {
  const info = UiCanvasInformation.getOrNull(engine.RootEntity)
  const area = info?.interactableArea
  const canvas = { w: info?.width || 1920, h: info?.height || 1080, left: area?.left ?? 0, right: area?.right ?? 0, top: area?.top ?? 0, bottom: area?.bottom ?? 0 }
  const scale = info?.width ? Math.max(0.75, Math.min(1.1, (canvas.h - canvas.top - canvas.bottom) / 900, (canvas.w - canvas.left - canvas.right) / 1100)) : 1
  return { canvas, S: (n: number) => Math.round(n * scale * 100) / 100 }
}

/** Earth zoom overlay state, driven by earthZoom.ts: a white-out level and a hint line. */
export const zoomUi = { active: false, white: 0, hint: '' }

function ZoomOverlay() {
  if (!zoomUi.active && zoomUi.white <= 0) return null
  const { canvas } = hudLayout()
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }}>
      {zoomUi.white > 0.002 ? <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(1, 1, 1, Math.min(1, zoomUi.white)) }} /> : null}
      {zoomUi.hint ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: canvas.h - 80 }, width: canvas.w, justifyContent: 'center' }}>
          <Label value={zoomUi.hint} fontSize={26} color={Color4.create(1, 1, 1, 0.8)} textAlign="middle-center" />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

/**
 * Bat signal: Tic Tac / FLIR. The ship's tracker over the first seconds of the Earth zoom
 * flight, driven by earthZoom.ts: `t` is seconds into the shot, negative while it is off.
 * Drawing only. The zoom keeps its own camera, its E to skip and its way back to the dome.
 */
export const flirUi = { t: -1 }

function FlirOverlay() {
  const time = flirUi.t
  if (time < 0 || time >= FLIR.seconds) return null
  const { canvas } = hudLayout()
  const a = Math.max(0, Math.min(1, time / 0.4, (FLIR.seconds - time) / 0.5))
  const ink = Color4.create(0.85, 1, 0.9, 0.9 * a)
  // the lock box wanders with its contact, until the contact leaves faster than it can follow
  const cx = canvas.w / 2 + Math.sin(time * 0.9) * canvas.w * 0.05
  const cy = canvas.h * 0.4 + Math.cos(time * 1.3) * canvas.h * 0.03
  const gone = Math.max(0, time - FLIR.boltAt)
  const capX = cx - 24 + Math.sin(time * 7) * 3 + gone * gone * canvas.w * 4
  const capY = cy - 9 + Math.cos(time * 5) * 2 - gone * gone * canvas.h * 1.5
  const locked = gone === 0 || Math.floor(time * 6) % 2 === 0
  const BW = 85 // half the lock box
  const BH = 60
  const L = 26 // bracket arm
  const T = 3
  const bar = (left: number, top: number, width: number, height: number) => (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left, top }, width, height }} uiBackground={{ color: ink }} />
  )
  const readout = (value: string, left: number, top: number, align: 'middle-left' | 'middle-right' | 'middle-center', width = 360, fontSize = 18) => (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left, top }, width, height: 30 }}>
      <Label value={value} fontSize={fontSize} font="monospace" color={ink} textAlign={align} uiTransform={{ width: '100%', height: 30 }} />
    </UiEntity>
  )
  const left = canvas.left + 40
  const right = canvas.w - canvas.right - 40
  const top = canvas.top + 40
  return (
    <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: '100%', height: '100%' }} uiBackground={{ color: Color4.create(0.04, 0.05, 0.05, 0.42 * a) }}>
      {locked ? bar(cx - BW, cy - BH, L, T) : null}
      {locked ? bar(cx - BW, cy - BH, T, L) : null}
      {locked ? bar(cx + BW - L, cy - BH, L, T) : null}
      {locked ? bar(cx + BW - T, cy - BH, T, L) : null}
      {locked ? bar(cx - BW, cy + BH - T, L, T) : null}
      {locked ? bar(cx - BW, cy + BH - L, T, L) : null}
      {locked ? bar(cx + BW - L, cy + BH - T, L, T) : null}
      {locked ? bar(cx + BW - T, cy + BH - L, T, L) : null}
      {bar(canvas.w / 2 - 60, canvas.h / 2, 40, 2)}
      {bar(canvas.w / 2 + 20, canvas.h / 2, 40, 2)}
      {bar(canvas.w / 2, canvas.h / 2 - 60, 2, 40)}
      {bar(canvas.w / 2, canvas.h / 2 + 20, 2, 40)}
      <UiEntity uiTransform={{ positionType: 'absolute', position: { left: capX, top: capY }, width: 48, height: 18, borderRadius: 9 }} uiBackground={{ color: Color4.create(1, 1, 1, a) }} />
      {readout('IR  WHT  NAR', left, top, 'middle-left')}
      {readout('Z 2.0', left, top + 28, 'middle-left')}
      {readout('REC 02:14:0' + Math.floor(time), right - 360, top, 'middle-right')}
      {readout(locked && gone === 0 ? 'LOCK' : 'NO LOCK', right - 360, top + 28, 'middle-right')}
      {readout(t(flirLine(time)), 0, canvas.h - 150, 'middle-center', canvas.w, 24)}
    </UiEntity>
  )
}

function Hud() {
  // while the cows are fed the shot has the screen: its one line is the cinematic hint (ZoomOverlay)
  if (hud.mode === 'hidden' || hud.mode === 'feeding') return null
  if (hud.mode === 'results') return <Results />
  return <PlayingHud />
}

/** The prompt for E on the deck: pick up the nearest cow, or (`load`) fire the one in hand from beside the launcher. Written by client/cargo.ts. */
export const pickupHud = { text: '', rare: false, load: false }
function PickupPrompt() {
  if (!pickupHud.text || upgradeHud.cinematic || zoomUi.active || hud.mode !== 'hidden') return null
  const { canvas, S } = hudLayout()
  const waiting = pickupHud.text === t('Picking up...')
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: canvas.bottom + 110 + speechUi.lift }, width: '100%', justifyContent: 'center' }}>
    <UiEntity uiTransform={{ padding: S(12), alignItems: 'center', flexDirection: 'row' }} uiBackground={framed('plate')}>
      <UiEntity uiTransform={{ width: S(38), height: S(38), alignItems: 'center', justifyContent: 'center', margin: { right: S(14) } }} uiBackground={framed('button')}><Label value={waiting ? '...' : 'E'} fontSize={S(22)} color={INK} uiTransform={{ width: '100%', height: S(32) }} /></UiEntity>
      <Label value={waiting ? 'Picking up cow...' : pickupHud.load ? (pickupHud.rare ? 'Fire GOLDEN cow' : 'Fire cow') : pickupHud.rare ? 'Pick up GOLDEN cow' : 'Pick up cow'} fontSize={S(22)} color={pickupHud.rare && !waiting ? GOLD : Color4.White()} uiTransform={{ width: S(pickupHud.rare && !waiting ? 270 : 210), height: S(38) }} />
    </UiEntity>
  </UiEntity>
}
/**
 * `overlay` is drawn over everything else: the start screen. `layer` is drawn over the HUD and
 * under the overlay: the tapes (client/tapeDeck.tsx). Both are passed in so this file does not
 * import them.
 */
export function initUi(overlay?: () => ReactEcs.JSX.Element | null, layer?: () => ReactEcs.JSX.Element | null) {
  engine.addSystem((dt) => {
    now += dt
    releaseHeldToast()
  })
  ReactEcsRenderer.setUiRenderer(() => (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      <Hud />
      <SceneDock />
      <PickupPrompt />
      <Tracker />
      <StoryBanner />
      <Coach />
      <Toast />
      {layer && !hubUi.on ? layer() : null}
      <FlirOverlay />
      <ZoomOverlay />
      {overlay ? overlay() : null}
      {/* with the TV as the menu the tapes are laid out over it, not under it */}
      {layer && hubUi.on ? layer() : null}
    </UiEntity>
  ))
}

export const upgradeHud = { joining: false, notice: '', rewardCount: 0, state: 'Connecting to event service', roster: [] as { address: string; name: string }[], lastWinner: '', lastWinnerName: '', volunteers: 0, owned: false, received: false, active: false, remaining: 0, next: 0, entered: false, cinematic: false, toggle: () => {} }

const SURFACE = Color4.fromHexString('#0b141df5')
const TILE = Color4.fromHexString('#1d2b35ff')
const MINT = Color4.fromHexString('#88ffd0ff')
const GOLD = Color4.fromHexString('#f1cb82ff')
const INK = Color4.fromHexString('#0b141dff')

/**
 * The HUD's chrome: images/ui/*.png, drawn by tools/ui-chrome.cjs. Each frame is a small square
 * stretched as nine slices, a third each side, so its cut corners keep their shape at any size;
 * a framed box has to be at least two corners (two thirds of the texture) wide and high.
 * Should a client not draw slices as intended, FRAMES off puts every box back to a flat colour.
 */
export const CHROME = 'images/ui/'
const FRAMES = true
const FLAT = { panel: SURFACE, plate: SURFACE, 'plate-gold': SURFACE, 'plate-tape': SURFACE, 'plate-tape-gold': SURFACE, tile: TILE, 'tile-hover': Color4.fromHexString('#304550ff'), button: MINT, 'button-hover': Color4.White(), 'button-gold': GOLD }
const SLICES = { top: 1 / 3, bottom: 1 / 3, left: 1 / 3, right: 1 / 3 }
export const framed = (name: keyof typeof FLAT) => (FRAMES ? { textureMode: 'nine-slices' as const, texture: { src: CHROME + name + '.png' }, textureSlices: SLICES } : { color: FLAT[name] })
// The cow loop is the main activity, so its tab opens first; then the ship the kudos fit out; then
// what else the kudos are for; then the week's board; then the crew suits and the draw for the first of them.
let dockTab: 'upgrade' | 'cargo' | 'crew' | 'ship' | 'board' = 'cargo'
const MUSIC_STEPS: { level: number; label: string }[] = [
  { level: 0.8, label: 'ON' },
  { level: 0.3, label: 'LOW' },
  { level: 0, label: 'OFF' }
]
export function cycleMusic() {
  const current = MUSIC_STEPS.findIndex((s) => Math.abs(s.level - musicLevel()) < 0.01)
  setMusicLevel(MUSIC_STEPS[(current + 1) % MUSIC_STEPS.length].level)
}
export const musicLabel = () => MUSIC_STEPS.find((s) => Math.abs(s.level - musicLevel()) < 0.01)?.label ?? 'ON'
let dockClosed = false
let hoveredAction = ''

/**
 * The dock is a menu, read from where the player stands on the deck: it is drawn larger than the
 * readouts of a round, on any screen wide enough to leave the tracker its place beside it.
 */
const DOCK_SCALE = 1.15
function dockLayout() {
  const { canvas, S } = hudLayout()
  const k = canvas.w - canvas.left - canvas.right >= 800 ? DOCK_SCALE : 1
  return { canvas, S: (n: number) => S(n * k) }
}
interface ButtonProps { id: string; text: string; click: () => void; primary?: boolean; gold?: boolean; disabled?: boolean; width?: number | `${number}%`; height?: number; size?: number }
/** A button at the HUD's scale (a round, its results). */
function HudButton(props: ButtonProps) { return button(props, hudLayout().S) }
/** A button at the dock's scale. */
function DockButton(props: ButtonProps) { return button(props, dockLayout().S) }
function button(props: ButtonProps, S: (n: number) => number) {
  const over = hoveredAction === props.id
  const lit = (props.primary || props.gold) && !props.disabled
  const frame = props.disabled ? 'tile' : props.gold ? (over ? 'button-hover' : 'button-gold') : props.primary ? (over ? 'button-hover' : 'button') : over ? 'tile-hover' : 'tile'
  const height = S(props.height || 44)
  return <UiEntity uiTransform={{ width: props.width || '100%', height, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={framed(frame)}
    onMouseEnter={() => { hoveredAction = props.id }} onMouseLeave={() => { hoveredAction = '' }} onMouseDown={() => { if (!props.disabled) props.click() }}>
    <Label value={props.text} fontSize={S(props.size || 17)} color={lit ? INK : props.disabled ? DIM : Color4.White()} textAlign="middle-center" uiTransform={{ width: '100%', height: height - S(12) }} />
  </UiEntity>
}
/** One line of the dock's readout: what it is in small capitals on the left, the number on the right. */
function DockRow(props: { label: string; value: string; color?: Color4 }) {
  const { S } = dockLayout()
  return <UiEntity uiTransform={{ width: '100%', height: S(28), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
    <Label value={props.label} fontSize={S(14)} color={DIM} textAlign="middle-left" uiTransform={{ width: '55%', height: S(28) }} />
    <Label value={props.value} fontSize={S(17)} color={props.color || Color4.White()} textAlign="middle-right" uiTransform={{ width: '45%', height: S(28) }} />
  </UiEntity>
}
function DockText(props: { text: string; size?: number; color?: Color4; height?: number }) {
  const { S } = dockLayout()
  return <Label value={props.text} fontSize={S(props.size || 17)} color={props.color || Color4.White()} textAlign="middle-left" uiTransform={{ width: '100%', height: S(props.height || 28), flexShrink: 0 }} />
}
function DockGap(props: { n?: number }) { return <UiEntity uiTransform={{ height: dockLayout().S(props.n || 12), flexShrink: 0 }} /> }
/** How tall the folded dock is, in HUD units: its header and PLAY, and the story strip when there is a new page to read. */
const foldedDock = () => (storyHud.unread ? 204 : 124)
/** Where the dock is: it can be dragged, and it stays on the screen. */
function dockBox() {
  const { canvas, S } = dockLayout()
  const width = Math.min(S(360), canvas.w - canvas.left - canvas.right - 24)
  const { dx, dy } = dragOffsetPx('kudos')
  const right = Math.max(canvas.right + 12, Math.min(canvas.right + 18 - dx, canvas.w - canvas.left - width - 12))
  const top = Math.max(canvas.top + 16, Math.min(canvas.top + 90 + dy, canvas.h - canvas.bottom - S(dockClosed ? foldedDock() : 830)))
  return { width, right, top }
}
/**
 * Room for something up to `most` wide at the top of the screen, clear of the dock: in the
 * middle of the screen when the dock leaves that free, otherwise in the wider of the two strips
 * beside the dock. Null when that strip is narrower than `least`.
 */
function besideDock(least: number, most: number) {
  const { canvas } = hudLayout()
  const dock = dockBox()
  const dockLeft = canvas.w - dock.right - dock.width
  const onLeft = dockLeft - canvas.left >= dock.right - canvas.right
  const from = (onLeft ? canvas.left : canvas.w - dock.right) + 12
  const to = (onLeft ? dockLeft : canvas.w - canvas.right) - 12
  if (to - from < least) return null
  const width = Math.min(most, to - from)
  return { left: Math.max(from, Math.min((canvas.w + canvas.left - canvas.right - width) / 2, to - width)), width }
}
/**
 * The dock: the game's menu while the player is on the ship. PLAY starts a round from anywhere on
 * the deck, the kudos are in the header, and the tabs under them are the cargo bay (LAUNCH ALL
 * COWS), the ship's parts, the crew, the week's board and the suits. Along the foot are the things
 * to read and listen to: HOW TO PLAY, the paper (STORY), the TAPES, and the music. Folded, it is
 * the header and PLAY.
 */
function SceneDock() {
  // with the TV as the menu there is no dock: what it held is on the TV (client/startScreen.tsx)
  if (hubUi.on || zoomUi.active || hud.mode !== 'hidden') return null
  const { canvas, S } = dockLayout()
  const H = hudLayout().S
  if (upgradeHud.cinematic) return <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: canvas.bottom + 36 }, width: '100%', justifyContent: 'center' }}><Label value="THE UPGRADE  /  E to skip" fontSize={24} color={MINT} /></UiEntity>
  const { width, right, top } = dockBox()
  const k = kudosHud
  // the open chapter is on the tracker at the top of the screen: the dock says it too only where the tracker has no room, or when there is a new page to read
  const strip = storyHud.unread || !besideDock(H(420), H(660))
  return <UiEntity key="dock" uiTransform={{ positionType: 'absolute', position: { right, top }, width, flexDirection: 'column', padding: S(16) }} uiBackground={framed('panel')}>
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', height: S(38) }}>
      <UiEntity uiTransform={{ flexGrow: 1, height: S(38), alignItems: 'center' }} onMouseDown={() => startDrag('kudos')}>
        {/* the wordmark: four to one, as it is drawn */}
        <UiEntity uiTransform={{ width: S(148), height: S(37), flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: CHROME + 'logo.png' } }} />
      </UiEntity>
      <UiEntity uiTransform={{ width: S(100), height: S(38), flexDirection: 'column', justifyContent: 'center', margin: { right: S(8) }, flexShrink: 0 }}>
        <Label value={k.synced ? k.kudos.toLocaleString() : '...'} fontSize={S(20)} color={MINT} textAlign="middle-right" uiTransform={{ width: S(100), height: S(23), flexShrink: 0 }} />
        <Label value="KUDOS" fontSize={S(12)} color={DIM} textAlign="middle-right" uiTransform={{ width: S(100), height: S(15), flexShrink: 0 }} />
      </UiEntity>
      <DockButton id="collapse" text={dockClosed ? '+' : '−'} width={S(40)} click={() => { dockClosed = !dockClosed }} />
    </UiEntity>
    <DockGap n={dockClosed ? 8 : 12} />
    <DockButton id="play" text="<b>PLAY</b>" primary height={dockClosed ? 44 : 56} size={dockClosed ? 20 : 26} click={() => { hud.onPlay() }} />
    {dockClosed ? (storyHud.unread ? <UiEntity uiTransform={{ flexDirection: 'column', width: '100%' }}>
      {/* a folded dock still says when there is a new edition to read */}
      <DockGap n={8} />
      <StoryStrip />
    </UiEntity> : null) : <UiEntity uiTransform={{ flexDirection: 'column', width: '100%' }}>
      <DockGap n={10} />
      {strip ? <StoryStrip /> : null}
      <UiEntity uiTransform={{ flexDirection: 'row', width: '100%' }}>
        <DockButton id="cargo-tab" text="CARGO" size={16} primary={dockTab === 'cargo'} width="20%" click={() => { dockTab = 'cargo' }} />
        <DockButton id="ship-tab" text="SHIP" size={16} primary={dockTab === 'ship'} width="20%" click={() => { dockTab = 'ship' }} />
        <DockButton id="crew-tab" text="CREW" size={16} primary={dockTab === 'crew'} width="20%" click={() => { dockTab = 'crew' }} />
        <DockButton id="board-tab" text="BOARD" size={16} primary={dockTab === 'board'} width="20%" click={() => { dockTab = 'board'; hud.onBoard() }} />
        <DockButton id="upgrade-tab" text="SUITS" size={16} primary={dockTab === 'upgrade'} width="20%" click={() => { dockTab = 'upgrade' }} />
      </UiEntity>
      <DockGap n={14} />
      {dockTab === 'upgrade' ? <SuitsDetails /> : dockTab === 'board' ? <BoardDetails /> : dockTab === 'crew' ? <CrewDetails /> : dockTab === 'ship' ? <ShipDetails /> : <CargoDetails />}
      <DockGap />
      <UiEntity uiTransform={{ flexDirection: 'row', width: '100%', flexShrink: 0 }}>
        {/* lit until the first cow is fired: that is how long a new player needs it */}
        <DockButton id="how" text={HOW_TO_PLAY.open} size={14} height={40} width={strip ? '38%' : '33%'} primary={storyHud.synced && storyHud.chapter === 0} click={() => { startUi.onGuide() }} />
        {/* the paper and its back issues: the strip opens them when it is there */}
        {strip ? null : <DockButton id="story" text="STORY" size={14} height={40} width="20%" click={() => { storyHud.onRead() }} />}
        {/* the tapes, from anywhere on the ship: gold while there is one that has not been played */}
        <DockButton id="tapes" text="TAPES" size={14} height={40} width={strip ? '24%' : '20%'} gold={tapesHud.fresh} click={() => { tapesHud.onOpen() }} />
        <DockButton id="music" text={'MUSIC ' + musicLabel()} size={14} height={40} width={strip ? '38%' : '27%'} click={cycleMusic} />
      </UiEntity>
    </UiEntity>}
  </UiEntity>
}
/** Story mode on the dock: the open chapter, its goal and how far along it is. A click opens the paper. */
function StoryStrip() {
  const { S } = dockLayout()
  const s = storyHud
  const open = CHAPTERS[s.chapter]
  const head = s.unread ? 'NEW FRONT PAGE  /  CLICK TO READ' : !s.synced ? 'STORY' : open ? 'CHAPTER ' + (s.chapter + 1) + ' OF ' + CHAPTERS.length + '  /  ' + open.title.toUpperCase() : 'STORY COMPLETE  /  BACK ISSUES'
  const line = !s.synced ? 'Connecting...' : open ? t(open.goal) : 'The case is closed. Click to read it again.'
  const count = s.synced && open && open.need > 1 ? s.progress + ' / ' + open.need : ''
  const ink = s.unread ? INK : Color4.White()
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: { top: S(6), bottom: S(6), left: S(10), right: S(10) }, margin: { bottom: S(8) }, flexShrink: 0 }}
    uiBackground={framed(s.unread ? 'button-gold' : hoveredAction === 'story' ? 'tile-hover' : 'tile')}
    onMouseEnter={() => { hoveredAction = 'story' }} onMouseLeave={() => { hoveredAction = '' }} onMouseDown={() => { s.onRead() }}>
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', height: S(18), flexShrink: 0 }}>
      <Label value={head} fontSize={S(12)} color={s.unread ? INK : GOLD} textAlign="middle-left" uiTransform={{ flexGrow: 1, height: S(18) }} />
      {count ? <Label value={count} fontSize={S(12)} color={s.unread ? INK : MINT} textAlign="middle-right" uiTransform={{ width: S(70), height: S(18) }} /> : null}
    </UiEntity>
    <DockText text={line} size={15} color={ink} height={24} />
    <UiEntity uiTransform={{ width: '100%', height: S(4), margin: { top: S(4) }, flexShrink: 0 }} uiBackground={{ color: s.unread ? INK : SURFACE }}>
      <UiEntity uiTransform={{ width: (Math.round(100 * (open ? Math.min(1, s.progress / open.need) : 1)) + '%') as `${number}%`, height: '100%' }} uiBackground={{ color: MINT }} />
    </UiEntity>
  </UiEntity>
}

/** The objective as things stand (shared/objective.ts). The sign and the floor lights (client/onboarding.ts) read its place. */
export function objectiveNow() {
  const k = kudosHud
  return objective({ story: storyHud.synced, chapter: storyHud.chapter, progress: storyHud.progress, carrying: k.carrying, carryingRare: k.carryingRare, cargo: k.cargo, rare: k.rare, outside: k.launched, goldOutside: k.goldOutside, floating: k.floating, kudos: k.kudos, earned: k.earned, holeCalled: k.holeCalled, nextHoleIn: k.nextHoleIn, day: k.day })
}
/** the step last shown (its numbers left out, so a countdown is not a new step) and when it changed */
let trackedStep = ''
let trackedAt = -10
/**
 * The tracker: what the player is working towards and the next thing to do about it, at the top
 * of the screen whenever they are on the ship with nothing else in front of them. It is the
 * answer to "what do I do here", for someone who has never played and for someone on chapter
 * five alike. It takes no input. It keeps clear of the dock the way the chapter note does and
 * gives that note its place while it is up; on a screen with no room beside the dock it sits
 * under a folded dock, and an open dock there carries the story strip instead.
 */
function Tracker() {
  if (hubUi.on || zoomUi.active || hud.mode !== 'hidden' || upgradeHud.cinematic || startUi.open) return null
  const { canvas, S } = hudLayout()
  const beside = besideDock(S(420), S(660))
  if (beside && storyHud.banner.left > 0 && besideDock(S(380), S(580))) return null
  if (!beside && !dockClosed) return null
  const dock = dockBox()
  const left = beside ? beside.left : canvas.w - dock.right - dock.width
  const width = beside ? beside.width : dock.width
  const top = beside ? canvas.top + 20 : dock.top + dockLayout().S(foldedDock()) + 8
  const o = objectiveNow()
  const key = o.place + o.step.replace(/\d+/g, '')
  if (key !== trackedStep) { trackedStep = key; trackedAt = now }
  const fresh = now - trackedAt < 1.5
  const inner = width - S(32)
  const lines = (text: string, size: number, room: number) => Math.max(1, Math.ceil(text.length / Math.floor(room / (size * 0.55))))
  // larger type where the box is wide enough to keep its lines few
  const large = width >= S(480)
  const goalSize = S(large ? 24 : 21)
  const stepSize = S(large ? 20 : 17)
  const badge = S(large ? 60 : 54)
  const headSize = S(large ? 15 : 13)
  const stepRoom = inner - badge - S(8)
  const headRoom = inner - (o.count ? S(70) : 0)
  const head = o.head.length * headSize * 0.68 > headRoom ? o.short : o.head
  return <UiEntity key="tracker" uiTransform={{ positionType: 'absolute', position: { left, top }, width, flexDirection: 'column', padding: { top: S(10), bottom: S(12), left: S(16), right: S(16) } }} uiBackground={framed('plate')}>
    <UiEntity uiTransform={{ width: inner, height: S(22), flexDirection: 'row', flexShrink: 0 }}>
      <Label value={head} fontSize={headSize} color={GOLD} textAlign="middle-left" uiTransform={{ width: headRoom, height: S(22), flexShrink: 0 }} />
      {o.count ? <Label value={o.count} fontSize={headSize} color={MINT} textAlign="middle-right" uiTransform={{ width: S(70), height: S(22), flexShrink: 0 }} /> : null}
    </UiEntity>
    <Label value={t(o.goal)} fontSize={goalSize} color={Color4.White()} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: inner, height: lines(o.goal, goalSize, inner) * goalSize * 1.35, flexShrink: 0 }} />
    <UiEntity uiTransform={{ width: inner, height: S(4), margin: { top: S(4) }, flexShrink: 0 }} uiBackground={{ color: TILE }}>
      <UiEntity uiTransform={{ width: (Math.round(100 * o.part) + '%') as `${number}%`, height: '100%' }} uiBackground={{ color: MINT }} />
    </UiEntity>
    <UiEntity uiTransform={{ width: inner, flexDirection: 'row', margin: { top: S(9) }, flexShrink: 0 }}>
      {/* the badge turns white for a moment when the step changes */}
      <UiEntity uiTransform={{ width: badge, height: S(26), margin: { right: S(8) }, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: fresh ? Color4.White() : MINT }}>
        <Label value="<b>NEXT</b>" fontSize={S(14)} color={INK} textAlign="middle-center" uiTransform={{ width: badge, height: S(26) }} />
      </UiEntity>
      <Label value={o.step} fontSize={stepSize} color={Color4.White()} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: stepRoom, height: Math.max(S(26), lines(o.step, stepSize, stepRoom) * stepSize * 1.35), flexShrink: 0 }} />
    </UiEntity>
  </UiEntity>
}
/**
 * A chapter was filed: a note at the top of the screen, once, while nothing else has the screen.
 * It takes no input and covers nothing that is played with: it sits in the middle of the screen
 * when that is clear of the dock, beside the dock when it is not, and on a screen with no room
 * beside the dock it is left out, because the dock's own story strip is already saying it.
 */
function StoryBanner() {
  const b = storyHud.banner
  if (hubUi.on || b.left <= 0 || zoomUi.active || hud.mode !== 'hidden' || upgradeHud.cinematic) return null
  const { canvas, S } = hudLayout()
  const at = besideDock(S(380), S(580))
  if (!at) return null
  const { left, width } = at
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left, top: canvas.top + 20 }, width }}>
    <UiEntity uiTransform={{ width, flexDirection: 'column', padding: { top: S(12), bottom: S(12), left: S(18), right: S(18) }, opacity: Math.min(1, b.left / 0.5) }} uiBackground={framed('plate-gold')}>
      <Label value={width < S(540) ? b.short : b.title} fontSize={S(19)} color={GOLD} textAlign="middle-center" uiTransform={{ width: '100%', height: S(28), flexShrink: 0 }} />
      {b.lines.map((line, i) => <Label key={'story-line-' + i} value={line} fontSize={S(15)} color={Color4.White()} textAlign="middle-center" uiTransform={{ width: '100%', height: S(23), flexShrink: 0 }} />)}
    </UiEntity>
  </UiEntity>
}
/**
 * The coach: the step a guided player is on (shared/howToPlay.ts COACH), kept on screen until they
 * have done it. It sits where toasts are said and gives way to them, so it is what is left when
 * nothing else is being said. It takes no input.
 */
function Coach() {
  const step = COACH[guideHud.step - 1]
  if (!step || hubUi.on || zoomUi.active || hud.mode !== 'hidden' || upgradeHud.cinematic || tutorialEnding.active) return null
  if (toastText && now <= toastUntil) return null
  const { canvas, S } = hudLayout()
  const width = Math.min(S(620), canvas.w - canvas.left - canvas.right - 24)
  const size = S(20)
  const lines = Math.max(1, Math.ceil(step.now.length / Math.floor((width - S(36)) / (size * 0.55))))
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { left: 0, bottom: canvas.bottom + 220 + speechUi.lift }, width: '100%', justifyContent: 'center' }}>
    <UiEntity uiTransform={{ width, flexDirection: 'column', padding: { top: S(10), bottom: S(12), left: S(18), right: S(18) } }} uiBackground={framed('plate')}>
      <Label value={stepHeading(guideHud.step)} fontSize={S(14)} color={GOLD} textAlign="middle-center" uiTransform={{ width: '100%', height: S(22), flexShrink: 0 }} />
      <Label value={t(step.now)} fontSize={size} color={Color4.White()} textAlign="middle-center" textWrap="wrap" uiTransform={{ width: '100%', height: lines * size * 1.35, flexShrink: 0 }} />
    </UiEntity>
  </UiEntity>
}
/** What a rarity is called in, as the client's backpack colours them. */
const RARITY = { EPIC: Color4.fromHexString('#6fb4ffff'), LEGENDARY: Color4.fromHexString('#c08bffff'), MYTHIC: Color4.fromHexString('#ff8be8ff') }
/**
 * One suit on the SUITS tab: its picture, its name and rarity, what it costs, how far along the
 * player is, what is in the way, and the one button that gets it. A suit the player has shows no button.
 * Three of these, the foot under them and the rest of the dock are the height of a 600 px screen.
 */
function SuitCard(props: { id: string; name: string; price: string; part: number; note: string; owned: boolean; action: string; can: boolean; lit: boolean; click: () => void }) {
  const { S } = dockLayout()
  const look = suitLook(props.id)
  return <UiEntity key={'suit-' + props.id} uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', padding: S(7), margin: { bottom: S(5) }, flexShrink: 0 }} uiBackground={framed('tile')}>
    {look ? <UiEntity uiTransform={{ width: S(46), height: S(92), margin: { right: S(10) }, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: look.picture } }} /> : null}
    <UiEntity uiTransform={{ flexGrow: 1, flexDirection: 'column' }}>
      <UiEntity uiTransform={{ width: '100%', height: S(22), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
        <Label value={props.name.toUpperCase().slice(0, 16)} fontSize={S(16)} color={props.owned ? GOLD : Color4.White()} textAlign="middle-left" textWrap="nowrap" uiTransform={{ flexGrow: 1, height: S(22) }} />
        {look ? <Label value={look.rarity} fontSize={S(11)} color={RARITY[look.rarity]} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: S(78), height: S(22), flexShrink: 0 }} /> : null}
      </UiEntity>
      <Label value={props.price} fontSize={S(13)} color={props.owned ? MINT : DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: '100%', height: S(18), flexShrink: 0 }} />
      <UiEntity uiTransform={{ width: '100%', height: S(4), margin: { top: S(2), bottom: S(2) }, flexShrink: 0 }} uiBackground={{ color: SURFACE }}>
        <UiEntity uiTransform={{ width: (Math.round(Math.max(0, Math.min(1, props.part)) * 100) + '%') as `${number}%`, height: '100%' }} uiBackground={{ color: props.owned || props.part >= 1 ? GOLD : MINT }} />
      </UiEntity>
      <Label value={props.note} fontSize={S(13)} color={DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: '100%', height: S(18), flexShrink: 0 }} />
      {props.owned ? null : <UiEntity uiTransform={{ width: '100%', margin: { top: S(3) }, flexShrink: 0 }}>
        {/* 32 is the least a framed button can be on the smallest screen (tests/hud-chrome.cjs) */}
        <DockButton id={'suit-' + props.id} text={props.action} height={32} size={15} primary={props.lit} disabled={!props.can} click={props.click} />
      </UiEntity>}
    </UiEntity>
  </UiEntity>
}
/**
 * The crew suits: the three wearables there are to earn here, in the order they are earned, each
 * with the one thing to do about it. The first is free and goes to a volunteer picked by the draw
 * (server/upgradeServer.ts); the others are claimed with kudos (server/claimServer.ts sends them,
 * with what each costs and needs). Under them, who is in the draw, or what the server last said
 * about a claim or an entry.
 */
function SuitsDetails() {
  const { S } = dockLayout()
  const u = upgradeHud
  const k = kudosHud
  const closed = !u.received ? 'Connecting...' : u.state.startsWith('Event paused') ? 'The draw is paused.' : 'The draw is not running right now.'
  const notice = k.claimNote || (u.notice && !u.notice.startsWith('Entered.') && !u.notice.startsWith('Not entered.') && !u.owned ? u.notice : '')
  const tickets = k.synced ? drawTickets(rankFor(k.earned)) : 0
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <SuitCard id={DRAW_SUIT.id} name={DRAW_SUIT.name} owned={u.owned}
      price={u.owned ? 'IN YOUR BACKPACK' : tickets > 0 ? 'FREE  /  ' + tickets + (tickets === 1 ? ' DRAW TICKET' : ' DRAW TICKETS') : 'FREE  /  WON IN THE DRAW'}
      part={u.owned ? 1 : u.active ? (DRAW_PERIOD - u.next) / DRAW_PERIOD : 0}
      note={u.owned ? 'You can still watch every pick.' : !u.active ? closed : u.entered ? 'You are in. Stay aboard: ' + formatTime(u.next) : 'Next volunteer picked in ' + formatTime(u.next)}
      action={u.joining ? 'CHECKING...' : u.entered ? 'LEAVE THE DRAW' : u.active ? 'VOLUNTEER' : 'DRAW CLOSED'}
      can={u.active && !u.joining} lit={u.active && !u.joining && !u.entered} click={() => u.toggle()} />
    {k.claims.map((item) => {
      const short = item.cost - k.kudos
      const claimed = item.state === 'claimed'
      const pending = item.state === 'pending'
      return <SuitCard id={item.id} name={item.name} owned={claimed}
        price={claimed ? 'IN YOUR BACKPACK' : points(item.cost) + ' KUDOS'}
        part={claimed || pending ? 1 : k.kudos / item.cost}
        note={claimed ? 'Claimed with kudos.' : pending ? 'On its way. It is never sent twice.' : item.needs || 'Claimed with kudos.'}
        action={pending ? 'CONFIRMING...' : short > 0 ? points(short) + ' MORE KUDOS' : 'CLAIM'}
        can={item.state === 'open' && k.synced && short <= 0} lit={item.state === 'open' && k.synced && short <= 0} click={() => k.onClaim(item.id)} />
    })}
    {/* the foot is two lines high either way, so nothing moves when the server speaks */}
    {notice ? <Label value={notice} fontSize={S(14)} color={GOLD} textAlign="middle-left" textWrap="wrap" uiTransform={{ width: '100%', height: S(56), flexShrink: 0 }} /> : <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', flexShrink: 0 }}>
      <DockRow label="VOLUNTEERS ABOARD" value={String(u.roster.length)} />
      <DockRow label="LAST PICKED" value={u.lastWinner ? (u.lastWinnerName || '...').toUpperCase().slice(0, 12) : 'NOBODY YET'} />
    </UiEntity>}
  </UiEntity>
}
/**
 * This week's board on the dock: the same ten as the board on the dome wall and beside a round's
 * results, with this pilot's row lit, and under them where the pilot stands. A short screen gets
 * the top five. Opening the tab asks the server for the pilot's place again (hud.onBoard).
 */
function BoardDetails() {
  const { canvas, S } = dockLayout()
  const w = hud.week
  const top = w.entries.slice(0, canvas.h - canvas.top - canvas.bottom < 700 ? 5 : 10)
  const lit = Color4.create(0.4, 0.95, 1, 0.16)
  const medals = [GOLD, Color4.create(0.82, 0.9, 1, 1), Color4.create(0.9, 0.56, 0.28, 1)]
  const row = (key: string, place: string, name: string, score: string, color: Color4, mine: boolean) => (
    <UiEntity key={key} uiTransform={{ width: '100%', height: S(26), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }} uiBackground={mine ? { color: lit } : undefined}>
      <Label value={place} fontSize={S(15)} color={color} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(52), height: S(24), margin: { left: S(6) }, flexShrink: 0 }} />
      <Label value={name} fontSize={S(15)} color={color} textAlign="middle-left" textWrap="nowrap" uiTransform={{ flexGrow: 1, height: S(24) }} />
      <Label value={score} fontSize={S(15)} color={color} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: S(84), height: S(24), margin: { right: S(6) }, flexShrink: 0 }} />
    </UiEntity>
  )
  const placed = w.known && w.place > 0
  const below = placed && w.place > top.length
  const gap = w.aheadScore - w.best
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <DockText text="BEST ROUND PER PILOT THIS WEEK" size={14} color={GOLD} height={22} />
    <DockGap n={4} />
    {top.length === 0 ? <DockText text="No rounds on the board yet this week." size={15} color={DIM} height={26} /> : null}
    {top.map((entry, i) => {
      const mine = placed && w.place === i + 1
      return row('place-' + i, ordinal(i + 1), entry.name.toUpperCase().slice(0, WEEK_NAME), points(entry.score), mine ? GREEN : medals[i] ?? Color4.White(), mine)
    })}
    {below ? row('more', '', '. . .', '', DIM, false) : null}
    {below ? row('mine', ordinal(w.place), 'YOU', points(w.best), GREEN, true) : null}
    <DockGap n={10} />
    <DockRow label={placed ? 'YOUR PLACE OF ' + w.pilots : 'YOUR PLACE'} value={!w.known ? '...' : placed ? ordinal(w.place) : 'UNRANKED'} color={placed ? GREEN : Color4.White()} />
    {placed ? <DockRow label="YOUR BEST ROUND" value={points(w.best)} /> : null}
    {placed && w.place > 1 && gap > 0 ? <DockRow label={'BEHIND ' + ordinal(w.place - 1)} value={points(gap)} /> : null}
    {w.known && !placed ? <DockText text="Any round with a cow in it puts you on it." size={14} color={DIM} height={22} /> : null}
    <DockRow label="NEW BOARD IN" value={formatLong(secondsToNextWeek(Date.now())).toUpperCase()} />
    {w.champion ? <DockRow label="LAST WEEK" value={w.champion.toUpperCase().slice(0, 11)} /> : null}
  </UiEntity>
}
/** A thin progress bar; `part` is 0..1. */
function DockBar(props: { part: number; color: Color4 }) {
  const { S } = dockLayout()
  const percent = Math.round(Math.max(0, Math.min(1, props.part)) * 100)
  return <UiEntity uiTransform={{ width: '100%', height: S(6), margin: { top: S(4), bottom: S(8) }, flexShrink: 0 }} uiBackground={{ color: TILE }}>
    <UiEntity uiTransform={{ width: (percent + '%') as `${number}%`, height: '100%' }} uiBackground={{ color: props.color }} />
  </UiEntity>
}

/** Why the black hole cannot be called right now, or '' when it can. Mirrors the server's checks. */
function holeCallBlock() {
  const k = kudosHud
  if (k.holeCalled) return 'The black hole is on its way'
  if (k.nextHoleIn <= HOLE_CALL.minLeft) return 'The black hole is nearly here'
  if (k.floating < HOLE_CALL.minFloating) return 'Needs ' + HOLE_CALL.minFloating + ' cows floating outside (' + k.floating + ' now)'
  if (k.kudos < HOLE_CALL.cost) return 'Costs ' + HOLE_CALL.cost + ' kudos'
  return ''
}

/**
 * The cargo bay: how many cows are in it and the button that fires them all at the black hole, then
 * the hole's numbers as a readout. Calling the hole is for cows fired by hand, so it is offered
 * only while there are cows floating outside.
 */
function CargoDetails() {
  const k = kudosHud
  const { S } = dockLayout()
  const blocked = holeCallBlock()
  const day = k.day
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: S(12) }} uiBackground={framed('tile')}>
      <UiEntity uiTransform={{ width: '100%', height: S(22), flexDirection: 'row', flexShrink: 0 }}>
        <Label value="CARGO BAY" fontSize={S(14)} color={DIM} textAlign="middle-left" uiTransform={{ width: '50%', height: S(22) }} />
        <Label value={k.rare > 0 ? k.rare + ' GOLDEN' : ''} fontSize={S(14)} color={GOLD} textAlign="middle-right" uiTransform={{ width: '50%', height: S(22) }} />
      </UiEntity>
      <DockText text={!k.synced ? 'CONNECTING' : k.cargo === 1 ? '1 COW' : k.cargo.toLocaleString() + ' COWS'} size={30} height={44} />
      <DockGap n={6} />
      <DockButton id="launch" gold height={50} size={19} text={k.launching ? 'LAUNCHING...' : k.cargo > 0 ? 'LAUNCH ALL COWS' : 'NO COWS TO LAUNCH'} disabled={!k.synced || k.launching || k.cargo <= 0} click={() => k.onLaunch()} />
      <Label value={k.cargo > 0 ? '+' + KUDOS.perFed + ' KUDOS A COW  /  GOLDEN x' + GOLDEN.multiplier : 'PLAY A ROUND TO CATCH COWS'} fontSize={S(13)} color={DIM} textAlign="middle-center" uiTransform={{ width: '100%', height: S(22), margin: { top: S(4) }, flexShrink: 0 }} />
    </UiEntity>
    {k.carrying ? <DockRow label="IN YOUR HANDS" value={k.carryingRare ? 'GOLDEN COW' : 'COW'} color={k.carryingRare ? GOLD : MINT} /> : null}
    {k.carrying ? <DockText text="Press E at the launcher to fire it." size={14} color={DIM} height={22} /> : null}
    <DockGap n={10} />
    <DockRow label="NEXT BLACK HOLE" value={k.holeCalled ? 'INCOMING' : formatTime(k.nextHoleIn)} color={GOLD} />
    <DockRow label="CREW TARGET TODAY" value={day.target > 0 ? day.fed + ' / ' + day.target : '...'} color={day.done ? GOLD : Color4.White()} />
    <DockRow label={k.toNext <= 0 ? 'BLACK HOLE' : tierFor(k.mass) < LAST_TAPE_TIER ? 'NEXT TAPE IN' : 'HOLE GROWS IN'} value={k.toNext <= 0 ? 'FULL SIZE' : k.toNext + (k.toNext === 1 ? ' COW' : ' COWS')} />
    <DockRow label="FED BY EVERYONE" value={k.mass.toLocaleString()} />
    {k.floating > 0 ? <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', margin: { top: S(8) } }}>
      <DockRow label="YOUR COWS OUTSIDE" value={String(k.launched)} />
      <DockButton id="call-hole" text={'CALL THE HOLE  /  ' + HOLE_CALL.cost + ' KUDOS'} disabled={!k.synced || !!blocked} click={() => k.onCallHole()} />
      <DockText text={blocked || 'Everyone with cows outside is paid double.'} size={14} color={blocked ? DIM : MINT} height={24} />
    </UiEntity> : null}
  </UiEntity>
}

/**
 * The saucer's parts (shared/ship.ts): what is fitted, what the next level does and what it costs.
 * The same shelf is under the results of a round.
 */
function ShipDetails() {
  const k = kudosHud
  const { S } = dockLayout()
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <DockText text="YOUR SAUCER" size={14} color={DIM} height={22} />
    <DockText text={k.synced ? k.kudos.toLocaleString() + ' KUDOS TO SPEND' : 'Connecting...'} size={24} color={MINT} height={38} />
    <DockGap n={8} />
    {shipShelf(k.ship, k.kudos).map((part) => <UiEntity key={'part-' + part.id} uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', padding: S(8), margin: { bottom: S(6) }, flexShrink: 0 }} uiBackground={framed('tile')}>
      <UiEntity uiTransform={{ flexGrow: 1, flexDirection: 'column' }}>
        <UiEntity uiTransform={{ width: '100%', height: S(22), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
          <Label value={part.name.toUpperCase()} fontSize={S(15)} color={part.level > 0 ? GOLD : Color4.White()} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(128), height: S(22), flexShrink: 0 }} />
          <Pips level={part.level} size={S(9)} on={GOLD} off={Color4.create(0.3, 0.4, 0.46, 1)} />
        </UiEntity>
        <Label value={part.full ? part.now : 'Next: ' + part.next} fontSize={S(13)} color={part.full ? MINT : DIM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(180), height: S(20), flexShrink: 0 }} />
      </UiEntity>
      {part.full
        ? <Label value="FITTED" fontSize={S(15)} color={GOLD} textAlign="middle-center" uiTransform={{ width: S(118), height: S(44), flexShrink: 0 }} />
        : <DockButton id={'fit-' + part.id} text={part.cost + ' KUDOS'} width={S(118)} primary={k.synced && part.can} disabled={!k.synced || !part.can} click={() => k.onFit(part.id)} />}
    </UiEntity>)}
  </UiEntity>
}

/** The crew's day: the target everyone feeds the hole towards, and this player's share of it. */
function DayTile() {
  const k = kudosHud
  const { S } = dockLayout()
  const day = k.day
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: S(12), flexShrink: 0 }} uiBackground={framed('tile')}>
    <DockText text={(day.done ? 'TARGET REACHED' : 'DAILY TARGET') + (day.bonus > 0 ? '  /  +' + day.bonus + ' KUDOS EACH' : '')} color={day.done ? GOLD : DIM} size={14} height={24} />
    <DockText text={day.target > 0 ? day.fed + ' / ' + day.target + ' cows fed' : 'Connecting...'} size={23} height={36} color={day.done ? GOLD : Color4.White()} />
    <DockBar part={day.target > 0 ? day.fed / day.target : 0} color={day.done ? GOLD : MINT} />
    <DockRow label="YOU FED TODAY" value={String(k.today)} color={k.today > 0 ? MINT : Color4.White()} />
    {day.streak > 0 ? <DockRow label="SHIP STREAK" value={day.streak + (day.streak === 1 ? ' DAY' : ' DAYS')} color={MINT} /> : null}
    <DockRow label="NEW DAY IN" value={formatLong(day.resetIn).toUpperCase()} />
  </UiEntity>
}

/** Where the player stands with the crew: their rank and the crew's day. What kudos claim is on the SUITS tab. */
function CrewDetails() {
  const k = kudosHud
  const rank = rankFor(k.earned)
  const next = toNextRank(k.earned)
  const from = CREW_RANKS[rank].at
  const span = rank + 1 < CREW_RANKS.length ? CREW_RANKS[rank + 1].at - from : 1
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <DockText text="CREW RANK" size={14} color={DIM} height={22} />
    <DockText text={k.synced ? CREW_RANKS[rank].name.toUpperCase() : 'Connecting...'} size={30} color={MINT} height={44} />
    <DockBar part={next > 0 ? (k.earned - from) / span : 1} color={MINT} />
    {next > 0 ? <DockRow label={'TO ' + CREW_RANKS[rank + 1].name.toUpperCase()} value={next.toLocaleString() + ' KUDOS'} /> : null}
    <DockRow label="KUDOS EARNED" value={k.earned.toLocaleString()} />
    <DockRow label="DRAW TICKETS" value={String(drawTickets(rank))} />
    <DockGap />
    <DayTile />
  </UiEntity>
}

// ---- the pages of the TV's menu ------------------------------------------------------------------

/** What the dock's tabs showed, a page each (hubUi). The tapes, the paper and HOW TO PLAY have screens of their own. */
export type HubPageId = 'ship' | 'suits' | 'board' | 'crew'
const HUB_TITLE: Record<HubPageId, string> = { ship: 'SHIP UPGRADES', suits: 'CREW SUITS', board: 'THIS WEEK', crew: 'THE CREW' }

/** On THE CREW: which chapter's lines are up, -1 for the newest. `hubClue(0)` goes back to the newest. */
let clueAt = -1
const filedNow = () => (storyHud.synced ? Math.max(0, Math.min(CHAPTERS.length, storyHud.chapter)) : 0)
export function hubClue(by: number) {
  const last = filedNow()
  if (by === 0) clueAt = -1
  else clueAt = Math.max(0, Math.min(last, (clueAt < 0 ? last : clueAt) + by))
}

/** How many lines of `size` type the longest of `texts` takes in `width`, erring long. */
const linesIn = (texts: string[], width: number, size: number) => Math.max(1, ...texts.map((text) => Math.ceil((text.length / Math.max(8, Math.floor(width / (size * 0.55)))) * 1.1)))

const NO_LINE = 'Nothing to say until you have fed the black hole a cow.'

/**
 * THE CREW: the three in the suits and what each of them said after each chapter the player has
 * filed (src/shared/crewCast.ts). They say they are aliens. What they are is for the player to
 * work out, and the tapes have the answer. Under them, the player's own rank with the crew.
 */
function CrewPage(props: { inner: number }) {
  const { S } = dockLayout()
  const k = kudosHud
  const last = filedNow()
  const at = clueAt < 0 ? last : Math.min(last, clueAt)
  const size = S(14)
  const textW = props.inner - S(16) - S(40) - S(10)
  const said = CAST.map((member) => { const line = lineFor(member.id, at); return line ? '"' + line + '"' : NO_LINE })
  const lines = linesIn(said, textW, size)
  const rank = rankFor(k.earned)
  const next = toNextRank(k.earned)
  const from = CREW_RANKS[rank].at
  const span = rank + 1 < CREW_RANKS.length ? CREW_RANKS[rank + 1].at - from : 1
  return <UiEntity uiTransform={{ width: props.inner, flexDirection: 'column', flexShrink: 0 }}>
    <DockText text="They say they are aliens. Listen closely." size={13} color={DIM} height={20} />
    <UiEntity uiTransform={{ width: props.inner, height: S(24), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
      <Label value={at === 0 ? 'BEFORE YOUR FIRST COW' : 'AFTER CHAPTER ' + at} fontSize={S(13)} color={GOLD} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: props.inner * 0.7, height: S(24), flexShrink: 0 }} />
      <Label value={at + ' / ' + last} fontSize={S(13)} color={DIM} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: props.inner * 0.3, height: S(24), flexShrink: 0 }} />
    </UiEntity>
    {CAST.map((member, i) => {
      const look = suitLook(SUIT_IDS[member.suit])
      const quiet = said[i] === NO_LINE
      return <UiEntity key={'cast-' + member.id} uiTransform={{ width: props.inner, flexDirection: 'row', alignItems: 'center', padding: S(8), margin: { bottom: S(6) }, flexShrink: 0 }} uiBackground={framed('tile')}>
        <UiEntity uiTransform={{ width: S(40), height: S(80), margin: { right: S(10) }, flexShrink: 0 }} uiBackground={look ? { textureMode: 'stretch', texture: { src: look.picture } } : { color: SURFACE }} />
        <UiEntity uiTransform={{ width: textW, flexDirection: 'column', flexShrink: 0 }}>
          <Label value={member.label} fontSize={S(13)} color={GOLD} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: textW, height: S(20), flexShrink: 0 }} />
          <Label value={said[i]} fontSize={size} color={quiet ? DIM : Color4.White()} textAlign="top-left" textWrap="wrap" uiTransform={{ width: textW, height: lines * size * 1.3, flexShrink: 0 }} />
        </UiEntity>
      </UiEntity>
    })}
    <UiEntity uiTransform={{ width: props.inner, flexDirection: 'row', justifyContent: 'space-between', flexShrink: 0 }}>
      <DockButton id="clue-earlier" text="EARLIER  (A)" height={36} size={14} width={props.inner / 2 - S(4)} disabled={at <= 0} click={() => hubClue(-1)} />
      <DockButton id="clue-later" text="LATER  (D)" height={36} size={14} width={props.inner / 2 - S(4)} disabled={at >= last} click={() => hubClue(1)} />
    </UiEntity>
    <DockGap />
    <DockRow label="YOUR CREW RANK" value={k.synced ? CREW_RANKS[rank].name.toUpperCase() : '...'} color={MINT} />
    <DockBar part={next > 0 ? (k.earned - from) / span : 1} color={MINT} />
    {next > 0 ? <DockRow label={'TO ' + CREW_RANKS[rank + 1].name.toUpperCase()} value={points(next) + ' KUDOS'} /> : null}
  </UiEntity>
}

/** How high a page's body is, in the dock's units, erring high: a body with less room than this is scrolled. */
function hubBodyHeight(page: HubPageId, inner: number) {
  const { canvas, S } = dockLayout()
  const k = kudosHud
  if (page === 'ship') return 22 + 38 + 8 + shipShelf(k.ship, k.kudos).length * 68
  if (page === 'suits') return (1 + k.claims.length) * 124 + 58
  if (page === 'board') {
    const rows = Math.min(hud.week.entries.length, canvas.h - canvas.top - canvas.bottom < 700 ? 5 : 10)
    return 26 + Math.max(1, rows) * 26 + 52 + 10 + 28 * 5 + 22 + 12 + 196
  }
  const size = S(14)
  const textW = inner - S(16) - S(40) - S(10)
  const lines = linesIn(CAST.flatMap((member) => member.lines), textW, size)
  // in the dock's units: the type is already scaled, so its height is divided back
  const card = 16 + Math.max(80, 20 + (lines * size * 1.3) / Math.max(0.01, S(1))) + 6
  return 20 + 24 + CAST.length * card + 36 + 12 + 28 + 18 + 28
}

/**
 * A page of the TV's menu: one framed panel in the middle of `area`, its name and the player's
 * kudos across the top, BACK along the foot, and between them what the dock's tab of that name
 * showed. On a screen too short for the whole of it the middle scrolls, and BACK stays put.
 */
export function HubPage(props: { page: HubPageId; area: { left: number; top: number; width: number; height: number }; onBack: () => void }) {
  const { S } = dockLayout()
  const k = kudosHud
  const pad = S(16)
  const width = Math.min(S(400), props.area.width - 24)
  const inner = width - pad * 2
  const chrome = pad * 2 + S(34) + S(10) + S(10) + S(40)
  const room = Math.max(S(60), props.area.height - 24 - chrome)
  const need = S(hubBodyHeight(props.page, inner))
  const scroll = need > room
  const left = props.area.left + (props.area.width - width) / 2
  const top = props.area.top + Math.max(12, (props.area.height - chrome - Math.min(need, room)) / 2)
  return <UiEntity key="hub-page" uiTransform={{ positionType: 'absolute', position: { left, top }, width, flexDirection: 'column', padding: pad }} uiBackground={framed('panel')}>
    <UiEntity uiTransform={{ width: inner, height: S(34), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
      <Label value={'<b>' + HUB_TITLE[props.page] + '</b>'} fontSize={S(18)} color={GOLD} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: inner * 0.58, height: S(30), flexShrink: 0 }} />
      <Label value={k.synced ? points(k.kudos) + ' KUDOS' : '...'} fontSize={S(15)} color={MINT} textAlign="middle-right" textWrap="nowrap" uiTransform={{ width: inner * 0.42, height: S(30), flexShrink: 0 }} />
    </UiEntity>
    <UiEntity uiTransform={{ height: S(10), flexShrink: 0 }} />
    <UiEntity key="hub-body" uiTransform={scroll ? { width: inner, height: room, flexDirection: 'column', overflow: 'scroll', flexShrink: 0 } : { width: inner, flexDirection: 'column', flexShrink: 0 }}>
      <UiEntity uiTransform={{ width: inner, flexDirection: 'column', flexShrink: 0 }}>
        {props.page === 'ship' ? <ShipDetails /> : props.page === 'suits' ? <SuitsDetails /> : props.page === 'crew' ? <CrewPage inner={inner} /> : <BoardDetails />}
        {props.page === 'board' ? <DockGap /> : null}
        {props.page === 'board' ? <DayTile /> : null}
      </UiEntity>
    </UiEntity>
    <UiEntity uiTransform={{ height: S(10), flexShrink: 0 }} />
    <DockButton id="hub-back" text="BACK  (F)" height={40} size={15} click={props.onBack} />
  </UiEntity>
}
