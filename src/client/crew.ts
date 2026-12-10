import { engine, Entity, Font, Material, MaterialTransparencyMode, MeshRenderer, TextAlignMode, TextShape, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Vector3 } from '@dcl/sdk/math'
import { CREW_PANE } from '../layout'
import { CREW_RANKS, formatLong, secondsToNextDay } from '../shared/crew'
import { dressCrew } from './crewCast'
import { room } from '../shared/messages'
import { t } from './i18n'
import { PANE_TOP, PANE_W, paneMount } from './pane'
import { ROOT, toScene } from './root'
import { playGlobal, SFX } from './sfx'
import { hud, kudosHud, toast, zoomUi } from './ui'

/**
 * The ship's day and the kudos claims, client side (rules in src/shared/crew.ts, numbers from
 * src/server/kudosServer.ts and claimServer.ts).
 *
 * The crew board hangs on the window between the cargo bay and the launcher: one target the
 * whole crew feeds, how far along it is, the streak of days it has been reached, and who fed
 * the hole today with their rank. It is where an individual contribution becomes visible to
 * everyone else aboard. The same numbers feed the CREW tab of the dock.
 */
const MINT = Color4.create(0.53, 1, 0.82, 1)
const GOLD = Color4.create(0.95, 0.8, 0.5, 1)
const PAPER = Color4.create(0.86, 0.95, 1, 1)
const DIM = Color4.create(0.6, 0.72, 0.8, 1)

const ROWS = 5
/**
 * Real metres (no scaled design grid): the board fills its pane's width and hangs above head
 * height, read from behind the walk barrier four metres and more away. TextShape fontSize 10
 * is about a metre of letter height, so the smallest line here stands about 13 cm tall.
 */
const W = PANE_W
const H = 4.4
const RIM = 0.06
/** left and right edges of the text columns */
const EDGE = W / 2 - 0.35

function createCrewBoard() {
  const mount = paneMount(CREW_PANE)
  const root = engine.addEntity()
  Transform.create(root, {
    parent: ROOT,
    position: Vector3.create(mount.position.x, PANE_TOP - 0.25 - H, mount.position.z),
    rotation: mount.rotation
  })

  const panel = engine.addEntity()
  Transform.create(panel, { parent: root, position: Vector3.create(0, H / 2, 0), scale: Vector3.create(W, H, 0.06) })
  MeshRenderer.setBox(panel)
  Material.setPbrMaterial(panel, { albedoColor: Color4.create(0.02, 0.03, 0.05, 1), roughness: 0.9, metallic: 0, specularIntensity: 0, castShadows: false })

  const box = (x: number, y: number, w: number, h: number, color: Color4, glow: number, z = -0.035) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(x, y, z), scale: Vector3.create(w, h, 0.015) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, {
      albedoColor: color,
      emissiveColor: Color3.create(color.r, color.g, color.b),
      emissiveIntensity: glow,
      transparencyMode: color.a < 1 ? MaterialTransparencyMode.MTM_ALPHA_BLEND : MaterialTransparencyMode.MTM_OPAQUE,
      castShadows: false
    })
    return e
  }
  box(0, H - RIM / 2, W, RIM, MINT, 1.4)
  box(0, RIM / 2, W, RIM, MINT, 1.4)
  box(-W / 2 + RIM / 2, H / 2, RIM, H, MINT, 1.4)
  box(W / 2 - RIM / 2, H / 2, RIM, H, MINT, 1.4)

  const text = (x: number, y: number, size: number, color: Color4, align = TextAlignMode.TAM_MIDDLE_CENTER, font = Font.F_SANS_SERIF) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(x, y, -0.05) })
    TextShape.create(e, { text: '', fontSize: size, font, textColor: color, outlineColor: Color4.Black(), outlineWidth: 0.13, textAlign: align })
    return e
  }
  const set = (entity: Entity, value: string, color?: Color4) => {
    if (TextShape.get(entity).text === value && !color) return
    const m = TextShape.getMutable(entity)
    m.text = value
    if (color) m.textColor = color
  }

  const title = text(0, H - 0.42, 3, MINT)
  const count = text(0, H - 1.02, 3.6, PAPER, TextAlignMode.TAM_MIDDLE_CENTER, Font.F_MONOSPACE)
  // progress bar: a dim track and a fill that grows from its left end
  const BAR_W = W - 0.9
  const BAR_H = 0.14
  const BAR_Y = H - 1.46
  box(0, BAR_Y, BAR_W, BAR_H, Color4.create(0.2, 0.3, 0.36, 1), 0.2)
  const fill = box(-BAR_W / 2, BAR_Y, 0.001, BAR_H, MINT, 1.6, -0.045)
  const status = text(0, H - 1.84, 1.5, PAPER)
  const streak = text(0, H - 2.2, 1.4, DIM)
  const heading = text(-EDGE, H - 2.64, 1.35, DIM, TextAlignMode.TAM_MIDDLE_LEFT)
  const rows: { name: Entity; rank: Entity; cows: Entity }[] = []
  for (let i = 0; i < ROWS; i++) {
    const y = H - 3.0 - i * 0.29
    rows.push({
      name: text(-EDGE, y, 1.6, PAPER, TextAlignMode.TAM_MIDDLE_LEFT, Font.F_MONOSPACE),
      rank: text(0.05, y, 1.35, MINT, TextAlignMode.TAM_MIDDLE_LEFT),
      cows: text(EDGE, y, 1.6, PAPER, TextAlignMode.TAM_MIDDLE_RIGHT, Font.F_MONOSPACE)
    })
  }
  set(title, t("SHIP'S LOG  ·  TODAY"))
  set(count, t('CONNECTING'))

  const draw = () => {
    const day = kudosHud.day
    if (day.target <= 0) return
    const part = Math.max(0, Math.min(1, day.fed / day.target))
    set(count, t('{0} / {1} COWS FED', day.fed, day.target), day.done ? GOLD : PAPER)
    const f = Transform.getMutable(fill)
    f.scale = Vector3.create(Math.max(0.001, BAR_W * part), BAR_H, 0.015)
    f.position = Vector3.create(-BAR_W / 2 + (BAR_W * part) / 2, BAR_Y, -0.045)
    set(status, day.done ? t("TARGET REACHED  ·  +{0} KUDOS FOR TODAY'S FEEDERS", day.bonus) : t('REACH IT: +{0} KUDOS FOR ALL WHO FED TODAY', day.bonus), day.done ? GOLD : PAPER)
    const run = day.streak > 0 ? (day.streak === 1 ? t('STREAK 1 DAY') : t('STREAK {0} DAYS', day.streak)) + '  ·  ' : ''
    set(streak, run + t('NEW DAY IN {0} (00:00 UTC)', formatLong(day.resetIn)))
    set(heading, day.crew.length ? t('FED THE HOLE TODAY') : t('NOBODY YET. LAUNCH A COW TO BE FIRST.'))
    for (let i = 0; i < ROWS; i++) {
      const entry = day.crew[i]
      set(rows[i].name, entry ? `${i + 1}  ${entry.name.toUpperCase().slice(0, 13)}` : '')
      set(rows[i].rank, entry ? t(CREW_RANKS[Math.max(0, Math.min(CREW_RANKS.length - 1, entry.rank))].name).toUpperCase() : '')
      set(rows[i].cows, entry ? `${entry.cows}` : '')
    }
  }

  let wait = 0
  engine.addSystem((dt) => {
    wait -= dt
    if (wait > 0) return
    wait = 1
    kudosHud.day.resetIn = secondsToNextDay(Date.now())
    draw()
  })
  return draw
}

export function createCrew() {
  const draw = createCrewBoard()

  let known = false
  let lastDay = -1
  room.onMessage('shipDay', (data) => {
    const wasDone = kudosHud.day.done
    const sameDay = known && lastDay === data.day
    lastDay = data.day
    kudosHud.day = {
      target: data.target,
      fed: data.fed,
      done: data.done,
      streak: data.streak,
      bonus: data.bonus,
      resetIn: secondsToNextDay(Date.now()),
      crew: data.crew.map((c) => ({ name: c.name, cows: c.cows, rank: c.rank }))
    }
    draw()
    // the moment the crew gets there, for everyone standing in the dome
    const player = Transform.getOrNull(engine.PlayerEntity)
    const inDome = hud.mode === 'hidden' && !zoomUi.active && !!player && toScene(player.position).y <= 30
    if (sameDay && !wasDone && data.done && inDome) {
      playGlobal(SFX.dayDone, 0.7)
      toast(t('DAILY TARGET REACHED. The crew fed {0} cows today.', data.target), 7)
    }
    known = true
  })

  // ---- kudos claims ----
  kudosHud.onClaim = (id: string) => {
    playGlobal(SFX.uiClick, 0.7)
    kudosHud.claimNote = t('Checking your wearables...')
    room.send('claimBuy', { id })
  }
  let shelf = false
  room.onMessage('claims', (data) => {
    shelf = true
    kudosHud.claims = data.items.map((item) => ({ id: item.id, name: item.name, cost: item.cost, state: item.state, needs: item.needs }))
    kudosHud.claimNote = data.text ? t(data.text) : ''
    // which wearables the crew on the deck are in
    dressCrew(data.suits)
  })
  // ask once the room is up, and again until the shelf (even an empty one) has arrived
  let ask = 3
  const asking = (dt: number) => {
    if (shelf) return engine.removeSystem(asking)
    ask -= dt
    if (ask > 0) return
    ask = 6
    room.send('claimGet', { v: 1 })
  }
  engine.addSystem(asking)
}
