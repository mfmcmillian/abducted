import { tutorialEnding, TUTORIAL_ENDING_TEXT } from './tutorialEnding'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { t } from './i18n'
import ReactEcs, { Button, Label, ReactEcsRenderer, UiEntity } from '@dcl/sdk/react-ecs'
import { dragOffsetPx, startDrag } from './drag'

/** One-line toast at the bottom centre of the screen. */
let toastText = ''
let toastUntil = 0
let now = 0

export function toast(text: string, seconds = 7) {
  toastText = text
  toastUntil = now + seconds
}

export type HudMode = 'hidden' | 'practice' | 'countdown' | 'playing' | 'finalizing' | 'results'
export type BeamState = 'ready' | 'charging' | 'active' | 'cooldown'

/** Cow game HUD state, written by client/game.ts. */
export const hud = {
  mode: 'hidden' as HudMode,
  score: 0,
  cows: 0,
  /** multiplier the next catch will get */
  combo: 1,
  secondsLeft: 0,
  beam: 'ready' as BeamState,
  /** near the fence */
  edge: false,
  /** practice: has the tutorial cow been caught */
  practiceDone: false,
  practiceHint: '',
  /** 3, 2, 1, GO */
  countdown: '',
  results: { score: 0, cows: 0, attempts: 0, successes: 0, best: 0, isBest: false, saved: '' },
  onSkip: () => {},
  onReplay: () => {},
  onExit: () => {},
  /** quit mid-round and go back down to the dome */
  onLeave: () => {}
}

/** Kudos loop readout (cargo bay / launcher / black hole), written by client/cargo.ts. */
export const kudosHud = { synced: false, kudos: 0, cargo: 0, launched: 0, nextHoleIn: 0, carrying: false, mass: 0, toNext: 0 }

const GREEN = Color4.create(0.6, 1, 0.75, 1)
const DIM = Color4.create(0.7, 0.8, 0.9, 0.9)
const PANEL = Color4.create(0.02, 0.04, 0.06, 0.82)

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
        padding: { bottom: canvas.bottom + 220 }
      }}
    >
      <UiEntity uiTransform={{ width, padding: { top: 18, bottom: 18, left: 24, right: 24 }, flexDirection: 'column' }} uiBackground={{ color: Color4.create(0.02, 0.05, 0.03, 0.85) }}>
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
  charging: ['CHARGING...', Color4.create(1, 0.9, 0.4, 1)],
  active: ['BEAM ACTIVE', Color4.create(0.5, 0.95, 1, 1)],
  cooldown: ['COOLDOWN', Color4.create(0.6, 0.6, 0.65, 1)]
}

/** Timer, score, cows and combo across the top; readiness and edge warning lower centre. */
function PlayingHud() {
  const inRound = hud.mode === 'playing' || hud.mode === 'finalizing'
  const lastTen = inRound && hud.secondsLeft <= 10
  const [beamKey, beamColor] = BEAM_LABEL[hud.beam]
  const beamText = t(beamKey)
  return (
    <UiEntity
      uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, justifyContent: 'flex-start', alignItems: 'center', flexDirection: 'column', padding: { top: 24 } }}
    >
      <UiEntity uiTransform={{ padding: { top: 8, bottom: 8, left: 26, right: 26 }, flexDirection: 'row', alignItems: 'center' }} uiBackground={{ color: PANEL }}>
        <Label value={inRound ? formatTime(hud.secondsLeft) : t('PRACTICE')} fontSize={lastTen ? 34 : 26} color={lastTen ? Color4.create(1, 0.45, 0.4, 1) : Color4.White()} />
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={t('SCORE  {0}', hud.score)} fontSize={26} color={GREEN} />
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={t('COWS  {0}', hud.cows)} fontSize={26} color={Color4.White()} />
        <UiEntity uiTransform={{ width: 36 }} />
        <Label value={`x${hud.combo.toFixed(2)}`} fontSize={22} color={hud.combo > 1 ? Color4.create(1, 0.85, 0.4, 1) : DIM} />
      </UiEntity>
      <UiEntity uiTransform={{ height: 6 }} />
      <Label value={t('WASD to fly  ·  look at a cow, click or E to drop the beam')} fontSize={22} color={DIM} />

      <UiEntity uiTransform={{ positionType: 'absolute', position: { top: 116, right: 24 } }}>
        <Button value={t('LEAVE GAME')} variant="secondary" fontSize={16} uiTransform={{ width: 210, height: 48 }} onMouseDown={() => hud.onLeave()} />
      </UiEntity>

      <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: 150 }, flexDirection: 'column', alignItems: 'center' }}>
        {hud.edge ? <Label value={t('EDGE OF THE PASTURE')} fontSize={22} color={Color4.create(1, 0.5, 0.4, 1)} /> : null}
        <UiEntity uiTransform={{ padding: { top: 6, bottom: 6, left: 18, right: 18 } }} uiBackground={{ color: PANEL }}>
          <Label value={beamText} fontSize={24} color={beamColor} />
        </UiEntity>
      </UiEntity>

      {hud.mode === 'practice' ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '20%' }, padding: { top: 14, bottom: 14, left: 30, right: 30 }, flexDirection: 'column', alignItems: 'center' }} uiBackground={{ color: PANEL }}>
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
              <Button value={t('SKIP PRACTICE  (F)')} variant="secondary" fontSize={16} uiTransform={{ width: 280, height: 48 }} onMouseDown={() => hud.onSkip()} />
            </UiEntity>
          ) : null}
        </UiEntity>
      ) : null}

      {hud.countdown ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '34%' }, padding: { top: 18, bottom: 18, left: 60, right: 60 }, flexDirection: 'column', alignItems: 'center' }} uiBackground={{ color: PANEL }}>
          <Label value={hud.countdown} fontSize={72} color={GREEN} textAlign="middle-center" />
          <Label value={t('3 minutes · catch as many cows as you can')} fontSize={22} color={Color4.White()} textAlign="middle-center" />
        </UiEntity>
      ) : null}

      {hud.mode === 'finalizing' ? (
        <UiEntity uiTransform={{ positionType: 'absolute', position: { top: '38%' }, padding: { top: 18, bottom: 18, left: 40, right: 40 } }} uiBackground={{ color: PANEL }}>
          <Label value={t('TIME!')} fontSize={48} color={GREEN} textAlign="middle-center" />
        </UiEntity>
      ) : null}
    </UiEntity>
  )
}

function Results() {
  const r = hud.results
  const accuracy = r.attempts > 0 ? Math.round((r.successes / r.attempts) * 100) : 0
  return (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute', position: { top: 0, left: 0 }, justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>
      <UiEntity uiTransform={{ padding: { top: 22, bottom: 22, left: 48, right: 48 }, flexDirection: 'column', alignItems: 'center', minWidth: 420 }} uiBackground={{ color: Color4.create(0.02, 0.04, 0.06, 0.92) }}>
        <Label value={t('ROUND OVER')} fontSize={22} color={DIM} textAlign="middle-center" />
        <Label value={`${r.score}`} fontSize={64} color={GREEN} textAlign="middle-center" />
        <Label value={r.isBest ? t('NEW BEST THIS SESSION') : t('best this session  {0}', r.best)} fontSize={18} color={r.isBest ? Color4.create(1, 0.85, 0.4, 1) : DIM} textAlign="middle-center" />
        <UiEntity uiTransform={{ height: 14 }} />
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          <Stat label={t('COWS')} value={`${r.cows}`} />
          <Stat label={t('DROPS')} value={`${r.attempts}`} />
          <Stat label={t('CATCHES')} value={`${r.successes}`} />
          <Stat label={t('ACCURACY')} value={`${accuracy}%`} />
        </UiEntity>
        <UiEntity uiTransform={{ height: 10 }} />
        <Label value={r.saved} fontSize={16} color={DIM} textAlign="middle-center" />
        <UiEntity uiTransform={{ height: 14 }} />
        <UiEntity uiTransform={{ flexDirection: 'row' }}>
          <Button value={t('PLAY AGAIN  (E)')} variant="primary" fontSize={18} uiTransform={{ width: 240, height: 44, margin: { right: 12 } }} onMouseDown={() => hud.onReplay()} />
          <Button value={t('BACK TO THE DOME  (F)')} variant="secondary" fontSize={18} uiTransform={{ width: 300, height: 44 }} onMouseDown={() => hud.onExit()} />
        </UiEntity>
      </UiEntity>
    </UiEntity>
  )
}

function Stat(props: { label: string; value: string }) {
  return (
    <UiEntity uiTransform={{ flexDirection: 'column', alignItems: 'center', margin: { left: 14, right: 14 } }}>
      <Label value={props.value} fontSize={26} color={Color4.White()} textAlign="middle-center" />
      <Label value={props.label} fontSize={18} color={DIM} textAlign="middle-center" />
    </UiEntity>
  )
}

function hudLayout() {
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

function Hud() {
  if (hud.mode === 'hidden') return null
  if (hud.mode === 'results') return <Results />
  return <PlayingHud />
}

export const pickupHud = { text: '' }
function PickupPrompt() {
  if (!pickupHud.text || upgradeHud.cinematic || zoomUi.active || hud.mode !== 'hidden') return null
  const { canvas, S } = hudLayout()
  const waiting = pickupHud.text === t('Picking up...')
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: canvas.bottom + 110 }, width: '100%', justifyContent: 'center' }}>
    <UiEntity uiTransform={{ padding: S(12), alignItems: 'center', flexDirection: 'row' }} uiBackground={{ color: SURFACE }}>
      <UiEntity uiTransform={{ width: S(38), height: S(38), alignItems: 'center', justifyContent: 'center', margin: { right: S(14) } }} uiBackground={{ color: MINT }}><Label value={waiting ? '...' : 'E'} fontSize={S(22)} color={INK} uiTransform={{ width: '100%', height: S(32) }} /></UiEntity>
      <Label value={waiting ? 'Picking up cow...' : 'Pick up cow'} fontSize={S(22)} color={Color4.White()} uiTransform={{ width: S(210), height: S(38) }} />
    </UiEntity>
  </UiEntity>
}
export function initUi() {
  engine.addSystem((dt) => {
    now += dt
  })
  ReactEcsRenderer.setUiRenderer(() => (
    <UiEntity uiTransform={{ width: '100%', height: '100%', positionType: 'absolute' }}>
      <Hud />
      <SceneDock />
      <PickupPrompt />
      <Toast />
      <ZoomOverlay />
    </UiEntity>
  ))
}

let upgradeRosterPage = 0
export const upgradeHud = { joining: false, notice: '', rewardCount: 0, state: 'Connecting to event service', roster: [] as { address: string; name: string }[], lastWinner: '', lastWinnerName: '', volunteers: 0, owned: false, received: false, active: false, remaining: 0, next: 0, entered: false, cinematic: false, toggle: () => {} }

const SURFACE = Color4.fromHexString('#0b141df5')
const TILE = Color4.fromHexString('#1d2b35ff')
const MINT = Color4.fromHexString('#88ffd0ff')
const GOLD = Color4.fromHexString('#f1cb82ff')
const INK = Color4.fromHexString('#0b141dff')
let dockTab: 'upgrade' | 'cargo' = 'upgrade'
let dockClosed = false
let hoveredAction = ''

function DockButton(props: { id: string; text: string; click: () => void; primary?: boolean; disabled?: boolean; width?: number | `${number}%` }) {
  const { S } = hudLayout()
  const bg = props.disabled ? TILE : props.primary ? (hoveredAction === props.id ? Color4.White() : MINT) : hoveredAction === props.id ? Color4.fromHexString('#304550ff') : TILE
  return <UiEntity uiTransform={{ width: props.width || '100%', height: S(44), justifyContent: 'center', alignItems: 'center', flexShrink: 0 }} uiBackground={{ color: bg }}
    onMouseEnter={() => { hoveredAction = props.id }} onMouseLeave={() => { hoveredAction = '' }} onMouseDown={() => { if (!props.disabled) props.click() }}>
    <Label value={props.text} fontSize={S(17)} color={props.primary && !props.disabled ? INK : props.disabled ? DIM : Color4.White()} textAlign="middle-center" uiTransform={{ width: '100%', height: S(32) }} />
  </UiEntity>
}
function DockText(props: { text: string; size?: number; color?: Color4; height?: number }) {
  const { S } = hudLayout()
  return <Label value={props.text} fontSize={S(props.size || 17)} color={props.color || Color4.White()} textAlign="middle-left" uiTransform={{ width: '100%', height: S(props.height || 28), flexShrink: 0 }} />
}
function DockGap(props: { n?: number }) { return <UiEntity uiTransform={{ height: hudLayout().S(props.n || 12), flexShrink: 0 }} /> }
function SceneDock() {
  if (zoomUi.active || hud.mode !== 'hidden') return null
  const { canvas, S } = hudLayout()
  if (upgradeHud.cinematic) return <UiEntity uiTransform={{ positionType: 'absolute', position: { bottom: canvas.bottom + 36 }, width: '100%', justifyContent: 'center' }}><Label value="THE UPGRADE  /  E to skip" fontSize={24} color={MINT} /></UiEntity>
  const width = Math.min(S(360), canvas.w - canvas.left - canvas.right - 24)
  const { dx, dy } = dragOffsetPx('kudos')
  const right = Math.max(canvas.right + 12, Math.min(canvas.right + 18 - dx, canvas.w - canvas.left - width - 12))
  const top = Math.max(canvas.top + 16, Math.min(canvas.top + 90 + dy, canvas.h - canvas.bottom - S(dockClosed ? 100 : 590)))
  return <UiEntity uiTransform={{ positionType: 'absolute', position: { right, top }, width, flexDirection: 'column', padding: S(16) }} uiBackground={{ color: SURFACE }}>
    <UiEntity uiTransform={{ height: S(3), width: '100%', margin: { bottom: S(12) } }} uiBackground={{ color: MINT }} />
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', height: S(38) }}>
      <UiEntity uiTransform={{ flexGrow: 1, height: S(38) }} onMouseDown={() => startDrag('kudos')}><DockText text="ABDUCTED!" size={22} height={38} /></UiEntity>
      <Label value={kudosHud.synced ? kudosHud.kudos.toLocaleString() + ' KUDOS' : 'SYNCING'} fontSize={S(14)} color={MINT} uiTransform={{ width: S(112), height: S(38) }} />
      <DockButton id="collapse" text={dockClosed ? '+' : '−'} width={S(40)} click={() => { dockClosed = !dockClosed }} />
    </UiEntity>
    {dockClosed ? <DockText text={upgradeHud.active ? 'Next selection  ' + formatTime(upgradeHud.next) : upgradeHud.state} size={16} color={DIM} /> : <UiEntity uiTransform={{ flexDirection: 'column', width: '100%' }}>
      <DockGap />
      <UiEntity uiTransform={{ flexDirection: 'row', width: '100%' }}>
        <DockButton id="upgrade-tab" text="UPGRADE" primary={dockTab === 'upgrade'} width="50%" click={() => { dockTab = 'upgrade' }} />
        <DockButton id="cargo-tab" text={kudosHud.carrying ? 'CARGO / CARRYING' : 'CARGO'} primary={dockTab === 'cargo'} width="50%" click={() => { dockTab = 'cargo' }} />
      </UiEntity>
      <DockGap n={18} />
      {dockTab === 'upgrade' ? <UpgradeDetails /> : <CargoDetails />}
    </UiEntity>}
  </UiEntity>
}
function UpgradeDetails() {
  const { canvas, S } = hudLayout()
  const u = upgradeHud
  const rows = canvas.h - canvas.top - canvas.bottom < 760 ? 1 : 3
  const pages = Math.max(1, Math.ceil(u.roster.length / rows))
  upgradeRosterPage = Math.min(upgradeRosterPage, pages - 1)
  const roster = u.roster.slice(upgradeRosterPage * rows, (upgradeRosterPage + 1) * rows)
  const progress = Math.max(0, Math.min(100, (300 - u.next) / 3))
  const notice = u.notice && !u.notice.startsWith('Entered.') && !u.notice.startsWith('Not entered.') && !u.owned ? u.notice : ''
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <DockText text={u.active ? (u.next > 0 ? 'NEXT SELECTION' : 'SELECTING VOLUNTEERS') : 'EVENT STATUS'} size={13} color={DIM} height={22} />
    <DockText text={u.active ? formatTime(u.next) : u.received ? u.state : 'Connecting...'} size={u.active ? 48 : 22} height={u.active ? 62 : 60} color={u.active && u.next <= 30 ? GOLD : Color4.White()} />
    <UiEntity uiTransform={{ width: '100%', height: S(3), margin: { top: S(4), bottom: S(12) } }} uiBackground={{ color: TILE }}><UiEntity uiTransform={{ width: (u.active ? progress + '%' : '0%') as `${number}%`, height: '100%' }} uiBackground={{ color: u.next <= 30 ? GOLD : MINT }} /></UiEntity>
    <DockText text={u.owned ? 'COLLECTED / All rewards collected' : u.entered ? 'ENTERED / Stay in the scene for selection' : u.rewardCount + ' reward types. One you have not collected.'} color={u.entered || u.owned ? MINT : DIM} size={15} height={36} />
    <DockGap n={6} />
    {u.active && !u.owned ? <DockButton id="volunteer" text={u.joining ? 'CHECKING ELIGIBILITY...' : u.entered ? 'LEAVE DRAW' : 'VOLUNTEER'} primary={!u.entered} disabled={u.joining} click={() => u.toggle()} /> : <DockText text={u.owned ? 'You can still watch every selection.' : 'Entry opens when the event is ready.'} size={15} color={DIM} height={36} />}
    {notice ? <DockText text={notice} size={15} color={GOLD} height={54} /> : null}
    <DockGap n={16} />
    <DockText text={'VOLUNTEERS / ' + u.roster.length} size={13} color={DIM} height={24} />
    {roster.length ? roster.map(person => <UiEntity key={person.address} uiTransform={{ width: '100%', height: S(32), padding: { left: S(10) }, margin: { bottom: S(3) } }} uiBackground={{ color: TILE }}><DockText text={person.name} size={17} height={32} /></UiEntity>) : <DockText text={u.active ? 'Be the first to volunteer.' : 'No volunteers entered.'} size={16} color={DIM} height={36} />}
    {pages > 1 ? <UiEntity uiTransform={{ width: '100%', flexDirection: 'row', alignItems: 'center', margin: { top: S(6) } }}>
      <DockButton id="prev" text="PREV" width="30%" click={() => { upgradeRosterPage = (upgradeRosterPage + pages - 1) % pages }} />
      <Label value={(upgradeRosterPage + 1) + ' / ' + pages} color={DIM} fontSize={S(15)} uiTransform={{ width: '40%', height: S(40) }} />
      <DockButton id="next" text="NEXT" width="30%" click={() => { upgradeRosterPage = (upgradeRosterPage + 1) % pages }} />
    </UiEntity> : null}
    <DockGap n={16} />
    <UiEntity uiTransform={{ width: '100%', padding: S(12), flexDirection: 'column' }} uiBackground={{ color: TILE }}>
      <DockText text="LAST SELECTED" color={GOLD} size={12} height={20} />
      <DockText text={u.lastWinner ? u.lastWinnerName || 'Resolving name...' : 'Awaiting first selection'} size={22} height={34} />
    </UiEntity>
    <DockGap n={6} />
    <DockText text="Every 5 minutes / No scheduled end" size={13} color={DIM} height={24} />
  </UiEntity>
}
function CargoDetails() {
  const k = kudosHud
  const { S } = hudLayout()
  return <UiEntity uiTransform={{ width: '100%', flexDirection: 'column' }}>
    <DockText text="YOUR KUDOS" size={13} color={DIM} height={22} />
    <DockText text={k.synced ? k.kudos.toLocaleString() : 'Connecting...'} size={44} color={MINT} height={60} />
    <DockText text="Earn 10 per cow swallowed by the black hole." size={15} color={DIM} height={42} />
    <DockGap />
    <UiEntity uiTransform={{ width: '100%', flexDirection: 'column', padding: S(12) }} uiBackground={{ color: TILE }}>
      <DockText text={k.carrying ? 'COW IN HAND' : 'CARGO BAY'} color={k.carrying ? MINT : DIM} size={13} height={24} />
      <DockText text={k.carrying ? 'Take it to the launcher' : k.cargo + ' cows waiting'} size={23} height={36} />
      <DockText text={k.carrying ? 'Aim at the launcher and press E to load.' : 'Walk near a cow. Press E to pick it up.'} size={16} color={DIM} height={42} />
    </UiEntity>
    <DockGap n={18} />
    <DockText text="NEXT BLACK HOLE" size={13} color={DIM} height={24} />
    <DockText text={formatTime(k.nextHoleIn)} size={36} color={GOLD} height={50} />
    <DockText text={k.launched + ' of your cows floating outside'} size={17} height={30} />
    <DockGap />
    <DockText text={k.mass.toLocaleString() + ' cows fed by everyone'} size={17} height={30} />
    <DockText text={k.toNext > 0 ? k.toNext + ' more until the black hole grows' : 'The black hole has reached full size'} size={15} color={DIM} height={38} />
    <DockGap />
    <DockText text="KUDOS buy Alien Costumes from Nov 7" color={MINT} size={15} height={40} />
  </UiEntity>
}
