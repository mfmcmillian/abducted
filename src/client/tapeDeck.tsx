import { Color4 } from '@dcl/sdk/math'
import ReactEcs, { Label, UiEntity } from '@dcl/sdk/react-ecs'
import { COSMOS_TIERS } from '../shared/cosmos'
import { CHAPTERS } from '../shared/story'
import { clock, cueAt, isSound, recClock, spoken, Tape, TapeSlot, written } from '../shared/tapes'
import { t } from './i18n'
import { framed, hubUi, hudLayout } from './ui'

/**
 * What the tapes look like on screen. client/radio.ts owns the recorder (what is playing, what
 * is new, the keys); this file only draws what it is told, in three pieces:
 *
 * - the bench (`open`): the whole screen, the seven cassettes laid out from above. The ones the
 *   player has are there with their names in marker; the ones still to come are an outline and
 *   a number. One is picked at a time and the box under them says what it is, or how to get it.
 * - the card (`playing`): at the foot of the screen while a tape runs. Who is speaking, in
 *   their own colour, what they are saying, and the recorder under it: reels turning, the
 *   tape's name, its counter. It is small and takes no room that is played in, so a tape can
 *   be listened to while working. Nothing is written in the world.
 * - the offer (`offer`): one line in the same place when a new tape has turned up, with the key
 *   that plays it there and then.
 *
 * The frames are the recorder's own (images/ui/plate-tape.png: round corners, edged the colour
 * of masking tape), so the tapes never read as the ship talking. The pictures are drawn by
 * tools/tape-art.cjs.
 *
 * With the TV as the game's menu (ui.tsx hubUi) only the bench is drawn here, over the menu. A
 * tape that is playing is printed under the news anchor instead (client/startScreen.tsx asks
 * `nowPlaying`), and nothing is offered at the foot of the screen: TAPES on the menu turns gold.
 */
export const tapeUi = {
  /** every tape, in the order the bench lays them out: the six of the story, then the blank one */
  tapes: [] as Tape[],
  /** seconds into the blank tape at which its counter jumps (client/missingTime.ts) */
  jumpAt: 0,
  /** the bench as it stands (src/shared/tapes.ts) */
  slots: [] as TapeSlot[],
  /** the bench has the screen; `shown` is how far it has come up, 0 to 1 */
  open: false,
  shown: 0,
  /** the tape being looked at on the bench */
  pick: 0,
  /** the tape in the recorder (-1 for none) and how many seconds in it is; negative while the key is going down */
  playing: -1,
  t: 0,
  /** the tape being offered (-1 for none), the seconds the offer has left, and whether it is the one a new player finds in the recorder */
  offer: -1,
  offerLeft: 0,
  first: false,
  /** cows everyone has fed the hole, for what a missing tape is waiting on */
  mass: 0,
  /** look at a tape */
  onPick: (_tape: number) => {},
  /** play it, or stop it if it is the one playing */
  onUse: (_tape: number) => {},
  /** look at the one `by` along */
  onStep: (_by: number) => {},
  onClose: () => {},
  onStop: () => {}
}

const ART = 'images/tapes/'
/** a cassette picture is this shape (tools/tape-art.cjs) */
const CASSETTE = 480 / 304
const BENCH = 1280 / 720

const CREAM = Color4.fromHexString('#e9d9a8ff')
const FADED = Color4.fromHexString('#b3a785ff')
const GOLD = Color4.fromHexString('#f1cb82ff')
const SKY = Color4.fromHexString('#a9d6ffff')
const INK = Color4.fromHexString('#0b141dff')
const DARK = Color4.fromHexString('#15110dff')
const CLEAR = Color4.create(0, 0, 0, 0)
const WHITE = Color4.White()

/** Who is on the tapes. On the blank one the same two voices are not named. */
export const VOICES: Record<string, { name: string; color: Color4 }> = {
  dale: { name: 'DALE', color: GOLD },
  tammy: { name: 'TAMMY', color: SKY }
}
const UNNAMED: Record<string, string> = { dale: 'A MAN', tammy: 'A WOMAN, FURTHER OFF' }

const two = (n: number) => (n < 10 ? '0' : '') + n
const art = (slot: TapeSlot) => ART + (slot.state === 'missing' ? 'gap-' + slot.number : slot.number ? 'tape-' + slot.number : 'tape-blank') + '.png'

/** A tape's name in type: 'TAPE 02  /  Day two', or what the blank one is called. */
export function tapeTitle(tape: Tape) {
  const w = written(tape)
  return w.name ? t('TAPE') + ' ' + w.number + '  /  ' + t(w.name) : t('UNMARKED TAPE')
}

/** The part of a picture `shape` wide for its height that fills a box `box` wide for its height (bottom left, top left, top right, bottom right). */
function cover(shape: number, box: number) {
  const wide = Math.min(1, box / shape), high = Math.min(1, shape / box)
  const u = (1 - wide) / 2, v = (1 - high) / 2
  return [u, v, u, v + high, u + wide, v + high, u + wide, v]
}

/** A key, drawn the way the HUD draws E on the pick up prompt. */
function Key(props: { name: string; size: number; click?: () => void }) {
  return (
    <UiEntity uiTransform={{ width: props.size, height: props.size, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={framed('button')} {...(props.click ? { onMouseDown: props.click } : {})}>
      <Label value={'<b>' + props.name + '</b>'} fontSize={props.size * 0.56} color={INK} textAlign="middle-center" uiTransform={{ width: props.size, height: props.size * 0.8 }} />
    </UiEntity>
  )
}

// ---- the bench -------------------------------------------------------------------------------

/** Where everything on the bench goes, for this screen. Four cassettes to a row, or two on a screen held upright. */
export function shelfLayout() {
  const { canvas, S } = hudLayout()
  const w = canvas.w - canvas.left - canvas.right, h = canvas.h - canvas.top - canvas.bottom
  const short = h < 520
  const upright = h > w
  const pad = S(short ? 12 : 22), gap = S(short ? 9 : 14), between = S(short ? 10 : 18)
  const wide = Math.min(S(760), w - 2 * pad)
  const head = S(short ? 34 : 76)
  const noteSize = S(15)
  // the longest thing the box under the tapes ever says is about 125 characters
  const noteLines = Math.max(2, Math.ceil(125 / Math.floor((wide - S(40)) / (noteSize * 0.55))))
  const detail = S(short ? 34 : 44) + noteLines * noteSize * 1.3
  const foot = S(short ? 34 : 44)
  const cols = upright ? 2 : 4
  const rows = Math.ceil(tapeUi.slots.length / cols) || 1
  const room = h - 2 * pad - head - detail - foot - 3 * gap
  const cellW = Math.floor(Math.min(S(340), (w - 2 * pad - (cols - 1) * between) / cols, ((room - (rows - 1) * between) / rows) * CASSETTE))
  const cellH = Math.round(cellW / CASSETTE)
  const grid = rows * cellH + (rows - 1) * between
  const top = canvas.top + Math.max(pad, (h - (head + gap + grid + gap + detail + gap + foot)) / 2)
  const gridTop = top + head + gap
  const cells = tapeUi.slots.map((_, i) => {
    const row = Math.floor(i / cols)
    const inRow = Math.min(cols, tapeUi.slots.length - row * cols)
    const rowW = inRow * cellW + (inRow - 1) * between
    return { left: canvas.left + (w - rowW) / 2 + (i % cols) * (cellW + between), top: gridTop + row * (cellH + between) }
  })
  return { canvas, S, short, wide, left: canvas.left + (w - wide) / 2, top, head, detail, foot, noteSize, noteLines, cellW, cellH, cells, detailTop: gridTop + grid + gap, footTop: gridTop + grid + gap + detail + gap }
}

/** What the box under the tapes says about the one being looked at. */
export function describe(slot: TapeSlot): { head: string; side: string; missing: boolean; line: string } {
  const tape = tapeUi.tapes[slot.tape]
  if (slot.state === 'missing') {
    const goal = CHAPTERS[slot.chapter - 1]
    const cows = COSMOS_TIERS[slot.chapter]
    return {
      head: t('TAPE') + ' ' + two(slot.number),
      side: t('NOT HERE YET'),
      missing: true,
      line:
        slot.open && goal
          ? t('Yours when you file chapter {0}: {1}', slot.chapter, t(goal.goal)) + ' ' + t('Or once everyone has fed the hole {0} cows. So far: {1}.', cows, tapeUi.mass)
          : t('Comes after chapter {0} of your story, or once everyone has fed the hole {1} cows.', slot.chapter, cows)
    }
  }
  return {
    head: tapeTitle(tape),
    side: clock(tape.seconds),
    missing: false,
    line: slot.state === 'playing' ? t('In the recorder, playing.') : slot.state === 'new' ? t('New. You have not played it yet.') : slot.number ? t('On the bench. Play it whenever you like.') : t('It was in with the others. Play it whenever you like.')
  }
}

function TapeShelf() {
  const L = shelfLayout()
  const { canvas, S } = L
  const picked = tapeUi.slots.find((s) => s.tape === tapeUi.pick)
  const about = picked ? describe(picked) : null
  const rim = S(L.short ? 4 : 6)
  const key = S(L.short ? 26 : 30)
  const hint = S(15)
  const playing = picked?.state === 'playing'
  return (
    <UiEntity key="tape-bench" uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: canvas.w, height: canvas.h, opacity: tapeUi.shown }}>
      <UiEntity
        key="bench"
        uiTransform={{ positionType: 'absolute', position: { left: 0, top: 0 }, width: canvas.w, height: canvas.h }}
        uiBackground={{ textureMode: 'stretch', texture: { src: ART + 'bench.jpg' }, uvs: cover(BENCH, canvas.w / canvas.h), color: Color4.create(0.86, 0.86, 0.86, 1) }}
      />
      <UiEntity key="head" uiTransform={{ positionType: 'absolute', position: { left: L.left, top: L.top }, width: L.wide, height: L.head, flexDirection: 'column', alignItems: 'center' }}>
        <Label value={'<b>' + t('THE TAPES') + '</b>'} fontSize={S(L.short ? 24 : 34)} color={CREAM} textAlign="middle-center" uiTransform={{ width: L.wide, height: S(L.short ? 34 : 46), flexShrink: 0 }} />
        {L.short ? null : <Label value={t('Left on this bench by the couple the ship took before you.')} fontSize={S(15)} color={FADED} textAlign="middle-center" uiTransform={{ width: L.wide, height: S(26), flexShrink: 0 }} />}
      </UiEntity>
      {tapeUi.slots.map((slot, i) => {
        const on = slot.tape === tapeUi.pick
        return (
          <UiEntity
            key={'slot-' + i}
            uiTransform={{ positionType: 'absolute', position: { left: L.cells[i].left - rim, top: L.cells[i].top - rim }, width: L.cellW + 2 * rim, height: L.cellH + 2 * rim, justifyContent: 'center', alignItems: 'center', borderWidth: S(2), borderColor: on ? CREAM : CLEAR, borderRadius: S(10) }}
            onMouseEnter={() => tapeUi.onPick(slot.tape)}
            onMouseDown={() => tapeUi.onUse(slot.tape)}
          >
            <UiEntity
              uiTransform={{ width: L.cellW, height: L.cellH, flexShrink: 0 }}
              uiBackground={{ textureMode: 'stretch', texture: { src: art(slot) }, color: on || slot.state === 'missing' ? WHITE : Color4.create(0.74, 0.74, 0.74, 1) }}
            />
          </UiEntity>
        )
      })}
      {tapeUi.slots.map((slot, i) => {
        if (slot.state !== 'new' && slot.state !== 'playing') return null
        const word = slot.state === 'new' ? t('NEW') : t('PLAYING')
        const size = S(L.short ? 10 : 12)
        const width = word.length * size * 0.86 + S(14)
        return (
          <UiEntity
            key={'chip-' + i}
            uiTransform={{ positionType: 'absolute', position: { left: L.cells[i].left + L.cellW - width - S(4), top: L.cells[i].top + L.cellH - size * 1.9 - S(4) }, width, height: size * 1.9, justifyContent: 'center', alignItems: 'center', borderRadius: S(4) }}
            uiBackground={{ color: slot.state === 'new' ? GOLD : CREAM }}
          >
            <Label value={'<b>' + word + '</b>'} fontSize={size} color={INK} textAlign="middle-center" textWrap="nowrap" uiTransform={{ width, height: size * 1.5 }} />
          </UiEntity>
        )
      })}
      {about ? (
        <UiEntity key="about" uiTransform={{ positionType: 'absolute', position: { left: L.left, top: L.detailTop }, width: L.wide, height: L.detail, flexDirection: 'column', padding: { top: S(L.short ? 6 : 10), bottom: S(L.short ? 6 : 10), left: S(20), right: S(20) } }} uiBackground={framed('plate-tape')}>
          <UiEntity uiTransform={{ width: L.wide - S(40), height: S(L.short ? 22 : 24), flexDirection: 'row', flexShrink: 0 }}>
            <Label value={about.head} fontSize={S(L.short ? 16 : 19)} color={WHITE} textAlign="middle-left" uiTransform={{ width: (L.wide - S(40)) * 0.6, height: S(L.short ? 22 : 24), flexShrink: 0 }} />
            <Label value={about.side} fontSize={S(L.short ? 12 : 13)} color={about.missing ? GOLD : FADED} textAlign="middle-right" uiTransform={{ width: (L.wide - S(40)) * 0.4, height: S(L.short ? 22 : 24), flexShrink: 0 }} />
          </UiEntity>
          <Label value={about.line} fontSize={L.noteSize} color={CREAM} textAlign="top-left" textWrap="wrap" uiTransform={{ width: L.wide - S(40), height: L.noteLines * L.noteSize * 1.3, flexShrink: 0 }} />
        </UiEntity>
      ) : null}
      <UiEntity key="keys" uiTransform={{ positionType: 'absolute', position: { left: L.left, top: L.footTop }, width: L.wide, height: L.foot, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' }}>
        <UiEntity key="use" uiTransform={{ flexDirection: 'row', alignItems: 'center', height: key, opacity: about && !about.missing ? 1 : 0.35, flexShrink: 0 }} onMouseDown={() => tapeUi.onUse(tapeUi.pick)}>
          <Key name="E" size={key} />
          <Label value={playing ? t('STOP') : t('PLAY')} fontSize={hint} color={WHITE} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: hint * 4.4, height: key, margin: { left: S(8) }, flexShrink: 0 }} />
        </UiEntity>
        <UiEntity key="choose" uiTransform={{ flexDirection: 'row', alignItems: 'center', height: key, margin: { left: S(18), right: S(18) }, flexShrink: 0 }}>
          <Key name="1" size={key} click={() => tapeUi.onStep(-1)} />
          <UiEntity uiTransform={{ width: S(4), height: key, flexShrink: 0 }} />
          <Key name="2" size={key} click={() => tapeUi.onStep(1)} />
          <Label value={t('CHOOSE')} fontSize={hint} color={WHITE} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: hint * 6.4, height: key, margin: { left: S(8) }, flexShrink: 0 }} />
        </UiEntity>
        <UiEntity key="close" uiTransform={{ flexDirection: 'row', alignItems: 'center', height: key, flexShrink: 0 }} onMouseDown={() => tapeUi.onClose()}>
          <Key name="F" size={key} />
          <Label value={t('CLOSE')} fontSize={hint} color={WHITE} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: hint * 5.4, height: key, margin: { left: S(8) }, flexShrink: 0 }} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

// ---- the card ----------------------------------------------------------------------------------

/** The foot of the screen, where the card and the offer go: under the pick up prompt and whatever is being said. */
const FOOT = 14
/** The pick up prompt sits this far up (client/ui.tsx); anything taller than the room under it lifts it and the toasts. */
const PROMPT_AT = 110

/** The size of the card for this tape on this screen: it is as high as its longest line needs, and stays that high. */
export function cardLayout(tape: Tape) {
  const { canvas, S } = hudLayout()
  const width = Math.min(S(720), canvas.w - canvas.left - canvas.right - 24)
  const side = S(18)
  const inner = width - 2 * side
  const size = S(20)
  const per = Math.floor(inner / (size * 0.55))
  const lines = Math.max(2, ...tape.cues.map((cue) => Math.ceil(spoken(cue).length / per)))
  const text = lines * size * 1.3
  const height = S(9) + S(18) + text + S(6) + S(24) + S(5) + S(3) + S(9)
  return { canvas, S, width, side, inner, size, text, height, bottom: canvas.bottom + S(FOOT) }
}

/**
 * How far the card pushes up what is said above it (the pick up prompt, toasts, the coach): by
 * as much of it as does not fit under the prompt. client/radio.ts hands this to the HUD each
 * frame, before anything is drawn.
 */
export function tapeLift() {
  const tape = tapeUi.tapes[tapeUi.playing]
  if (!tape || tapeUi.open || tapeUi.shown > 0) return 0
  const L = cardLayout(tape)
  return Math.max(0, L.S(FOOT) + L.height + L.S(8) - PROMPT_AT)
}

/** The tape in the recorder, for whoever prints it somewhere else: its name, who is speaking and what they are saying. Null when nothing is playing. */
export function nowPlaying(): { title: string; who: string; text: string } | null {
  const tape = tapeUi.tapes[tapeUi.playing]
  if (!tape) return null
  const blank = !written(tape).name
  const cue = cueAt(tape, tapeUi.t)
  const sound = cue ? isSound(cue) : false
  const voice = cue && !sound ? VOICES[cue.who] : undefined
  const who = !cue || sound ? '' : blank ? t(UNNAMED[cue.who] ?? '') : voice ? t(voice.name) : cue.who.toUpperCase()
  return { title: tapeTitle(tape), who, text: cue ? spoken(cue) : '' }
}

function NowPlaying() {
  const tape = tapeUi.tapes[tapeUi.playing]
  if (!tape) return null
  const L = cardLayout(tape)
  const { canvas, S } = L
  const blank = !written(tape).name
  const cue = cueAt(tape, tapeUi.t)
  const sound = cue ? isSound(cue) : false
  const voice = cue && !sound ? VOICES[cue.who] : undefined
  const name = !cue || sound ? '' : blank ? t(UNNAMED[cue.who] ?? '') : voice ? t(voice.name) : cue.who.toUpperCase()
  const at = Math.max(0, Math.min(tape.seconds, tapeUi.t))
  // the reels turn while the tape runs: three pictures, eight a second
  const reel = tapeUi.t < 0 ? 1 : 1 + (Math.floor(tapeUi.t * 8) % 3)
  const count = blank ? recClock(at, tapeUi.jumpAt) : clock(at) + ' / ' + clock(tape.seconds)
  const countW = S(blank ? 116 : 92)
  const stopW = S(22) + S(6) + S(46)
  const titleW = L.inner - S(20) - S(8) - countW - S(12) - stopW
  return (
    <UiEntity key="tape-card" uiTransform={{ positionType: 'absolute', position: { left: canvas.left + (canvas.w - canvas.left - canvas.right - L.width) / 2, bottom: L.bottom }, width: L.width, height: L.height, flexDirection: 'column', padding: { top: S(9), bottom: S(9), left: L.side, right: L.side } }} uiBackground={framed('plate-tape')}>
      <Label key="who" value={name ? '<b>' + name + '</b>' : ''} fontSize={S(13)} color={blank ? FADED : voice ? voice.color : CREAM} textAlign="middle-center" uiTransform={{ width: L.inner, height: S(18), flexShrink: 0 }} />
      <Label key="said" value={cue ? spoken(cue) : ''} fontSize={L.size} color={sound ? FADED : WHITE} textAlign="middle-center" textWrap="wrap" uiTransform={{ width: L.inner, height: L.text, flexShrink: 0 }} />
      <UiEntity key="deck" uiTransform={{ width: L.inner, height: S(24), margin: { top: S(6) }, flexDirection: 'row', alignItems: 'center', flexShrink: 0 }}>
        <UiEntity uiTransform={{ width: S(20), height: S(20), margin: { right: S(8) }, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: ART + 'reel-' + reel + '.png' } }} />
        <Label value={tapeTitle(tape)} fontSize={S(13)} color={CREAM} textAlign="middle-left" uiTransform={{ width: titleW, height: S(24), flexShrink: 0 }} />
        <Label key="count" value={count} fontSize={S(13)} color={FADED} textAlign="middle-right" uiTransform={{ width: countW, height: S(24), margin: { right: S(12) }, flexShrink: 0 }} />
        <UiEntity key="stop" uiTransform={{ width: stopW, height: S(22), flexDirection: 'row', alignItems: 'center', flexShrink: 0 }} onMouseDown={() => tapeUi.onStop()}>
          <Key name="1" size={S(22)} />
          <Label value={t('STOP')} fontSize={S(12)} color={CREAM} textAlign="middle-left" textWrap="nowrap" uiTransform={{ width: S(46), height: S(22), margin: { left: S(6) }, flexShrink: 0 }} />
        </UiEntity>
      </UiEntity>
      <UiEntity key="run" uiTransform={{ width: L.inner, height: S(3), margin: { top: S(5) }, flexShrink: 0 }} uiBackground={{ color: DARK }}>
        <UiEntity uiTransform={{ width: Math.round(L.inner * (at / tape.seconds)), height: S(3) }} uiBackground={{ color: CREAM }} />
      </UiEntity>
    </UiEntity>
  )
}

// ---- the offer ---------------------------------------------------------------------------------

function TapeOffer() {
  const tape = tapeUi.tapes[tapeUi.offer]
  if (!tape) return null
  const { canvas, S } = hudLayout()
  const room = canvas.w - canvas.left - canvas.right - 24
  const fixed = S(16) + S(30) + S(12) + S(14) + S(34) + S(8) + S(46) + S(16)
  const title = tapeTitle(tape)
  const long = tapeUi.first ? t('LEFT IN THE RECORDER BY THE DOOR') : t('NEW TAPE ON THE BENCH BY THE DOOR')
  const short = tapeUi.first ? t('LEFT IN THE RECORDER') : t('NEW TAPE')
  const titleSize = S(19), headSize = S(12)
  const need = (head: string) => Math.ceil(Math.max(head.length * headSize * 0.7, title.length * titleSize * 0.56)) + 4
  const head = fixed + need(long) <= room ? long : short
  const words = Math.min(need(head), room - fixed)
  const width = fixed + words
  return (
    <UiEntity
      key="tape-offer"
      uiTransform={{ positionType: 'absolute', position: { left: canvas.left + (canvas.w - canvas.left - canvas.right - width) / 2, bottom: canvas.bottom + S(FOOT) }, width, height: S(58), flexDirection: 'row', alignItems: 'center', padding: { left: S(16), right: S(16) }, opacity: Math.min(1, tapeUi.offerLeft / 0.5) }}
      uiBackground={framed('plate-tape-gold')}
      onMouseDown={() => tapeUi.onUse(tapeUi.offer)}
    >
      <UiEntity uiTransform={{ width: S(30), height: S(30), margin: { right: S(12) }, flexShrink: 0 }} uiBackground={{ textureMode: 'stretch', texture: { src: ART + 'reel-1.png' } }} />
      <UiEntity uiTransform={{ width: words, height: S(44), flexDirection: 'column', margin: { right: S(14) }, flexShrink: 0 }}>
        <Label value={head} fontSize={headSize} color={GOLD} textAlign="middle-left" uiTransform={{ width: words, height: S(18), flexShrink: 0 }} />
        <Label value={title} fontSize={titleSize} color={WHITE} textAlign="middle-left" uiTransform={{ width: words, height: S(26), flexShrink: 0 }} />
      </UiEntity>
      <Key name="1" size={S(34)} />
      <Label value={t('PLAY')} fontSize={S(15)} color={WHITE} textAlign="middle-left" uiTransform={{ width: S(46), height: S(34), margin: { left: S(8) }, flexShrink: 0 }} />
    </UiEntity>
  )
}

/** Everything the tapes put on the screen. Drawn over the HUD (client/ui.tsx `initUi`) and under the start screen. */
export function TapeLayer() {
  if (tapeUi.open || tapeUi.shown > 0) return <TapeShelf />
  if (hubUi.on) return null
  if (tapeUi.playing >= 0) return <NowPlaying />
  if (tapeUi.offer >= 0) return <TapeOffer />
  return null
}
