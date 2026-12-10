import {
  AudioSource,
  Billboard,
  BillboardMode,
  ColliderLayer,
  engine,
  Entity,
  Font,
  GltfContainer,
  InputAction,
  MainCamera,
  Material,
  MeshCollider,
  MeshRenderer,
  pointerEventsSystem,
  TextAlignMode,
  TextShape,
  Transform
} from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARCHIVE_CRATE, CARGO_BAY, CENTER, CREW_PANE, DISCLOSURE_PANE, DOME_RADIUS, LEADERBOARD } from '../layout'
import { ARCHIVE_ENTRIES, archiveStep, DISCLOSURE, disclosureState, formatCount, formatDisclosure, GREY } from '../shared/batSignals'
import { onCowVaporised, PEN_FLOOR } from './cargo'
import { cosmosTier } from './cosmos'
import { t } from './i18n'
import { onboarding } from './onboarding'
import { PANE_BOTTOM, PANE_TOP, PANE_W, paneMount } from './pane'
import { ROOT, toScene } from './root'
import { playAt, SFX } from './sfx'
import { hud, subtitle, zoomUi } from './ui'

/**
 * Community bat signals that live in the dome (design/gdd.md section 10). Three of the six are
 * here; the weather balloon is classification.ts, missing time is the first radio tape, and
 * the FLIR tracker is an overlay in ui.tsx driven by earthZoom.ts.
 *
 * None of them touches game state, takes the camera or locks the player, and none adds a
 * timer a player has to act on. Their sound is spatial, so it belongs to the spot where the
 * joke is and never talks over a round: the ship's voice reads the archive and announces the
 * postponement (ElevenLabs, tools/signal-audio.json), and the Grey giggles. The Grey and the
 * crate are Meshy models slimmed in Blender (tools/signal-models.py).
 */

const AMBER = Color4.create(1, 0.72, 0.25, 1)
const PAPER = Color4.create(0.86, 0.95, 1, 1)
const DIM = Color4.create(0.6, 0.72, 0.8, 1)
const ALERT = Color4.create(1, 0.35, 0.3, 1)

// ---- Disclosure in two weeks -----------------------------------------------------------------

/**
 * A briefing board on the upper part of one window pane: a fortnight counts down in a few
 * minutes, reaches zero and is postponed by two weeks, for ever. It reads the wall clock, so
 * everyone aboard sees the same postponement.
 *
 * Laid out in real metres, not in a scaled-down design grid: it hangs above head height and is
 * read from behind the walk barrier, four metres and more away, so the type is sized for that
 * distance (TextShape fontSize 10 is about a metre of letter height) and the lines are short.
 */
function createDisclosureBoard() {
  const W = PANE_W
  const H = 3.1
  const mount = paneMount(DISCLOSURE_PANE)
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

  const RIM = 0.06
  const edge = (x: number, y: number, w: number, h: number) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(x, y, -0.035), scale: Vector3.create(w, h, 0.015) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, { albedoColor: AMBER, emissiveColor: Color3.create(AMBER.r, AMBER.g, AMBER.b), emissiveIntensity: 1.4, castShadows: false })
  }
  edge(0, H - RIM / 2, W, RIM)
  edge(0, RIM / 2, W, RIM)
  edge(-W / 2 + RIM / 2, H / 2, RIM, H)
  edge(W / 2 - RIM / 2, H / 2, RIM, H)

  const line = (y: number, size: number, color: Color4, font = Font.F_SANS_SERIF) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(0, y, -0.05) })
    TextShape.create(e, { text: '', fontSize: size, font, textColor: color, outlineColor: Color4.Black(), outlineWidth: 0.13, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })
    return e
  }
  const title = line(H - 0.45, 3, AMBER)
  const lead = line(H - 0.98, 1.8, PAPER)
  const clock = line(H - 1.68, 4, PAPER, Font.F_MONOSPACE)
  const status = line(0.78, 1.7, PAPER)
  const footer = line(0.32, 1.3, DIM)

  const set = (entity: Entity, text: string, color?: Color4) => {
    const shape = TextShape.get(entity)
    if (shape.text === text) return
    const m = TextShape.getMutable(entity)
    m.text = text
    if (color) m.textColor = color
  }
  set(title, t('DISCLOSURE BRIEFING'))
  // said on the board itself, so nobody takes it for the black hole clock
  set(footer, t('SHIP ANNOUNCEMENT  ·  NOT A MISSION TIMER'))

  // the announcement comes from the board, a few metres in from the glass at head height
  const speaker = Vector3.add(Vector3.create(mount.position.x, 2.5, mount.position.z), Vector3.rotate(Vector3.create(0, 0, -5), mount.rotation))
  let wait = 0
  let wasPostponed: boolean | null = null
  engine.addSystem((dt) => {
    wait -= dt
    if (wait > 0) return
    wait = 0.25
    const s = disclosureState(Date.now())
    if (s.postponed) {
      set(lead, t('THE BRIEFING HAS BEEN'))
      set(clock, t('POSTPONED'), ALERT)
      set(status, t('New date: two weeks from now.'))
    } else {
      set(lead, t('FULL DISCLOSURE TO ALL CREW IN'))
      set(clock, formatDisclosure(s.left), s.left <= DISCLOSURE.finalSeconds ? AMBER : PAPER)
      set(status, t('Postponed {0} times since 1947', formatCount(s.count)))
    }
    // The ship says so when it slips. Spatial, so it is an announcement near the board and a
    // murmur across the dome, and never for someone flying a round or on the trip to Earth.
    if (wasPostponed === false && s.postponed && hud.mode === 'hidden' && !zoomUi.active) playAt(SFX.disclosurePostponed, speaker, 0.9)
    wasPostponed = s.postponed
  })
}

// ---- Roswell 1947 / crash retrieval ----------------------------------------------------------

/**
 * One classified crate in the pen, among the cows. Clicking it reads the next archive entry,
 * and the entries do not agree with each other or with the stencil on the box. The crew
 * declassifies them by feeding the black hole: one more entry per cosmos tier.
 */
function createArchiveCrate() {
  // front (local -Z) towards the middle of the pen, where the gate is
  const yaw = (Math.atan2(ARCHIVE_CRATE.x - CARGO_BAY.x, ARCHIVE_CRATE.z - CARGO_BAY.z) * 180) / Math.PI
  const root = engine.addEntity()
  Transform.create(root, { parent: ROOT, position: Vector3.create(ARCHIVE_CRATE.x, PEN_FLOOR, ARCHIVE_CRATE.z), rotation: Quaternion.fromEulerDegrees(0, yaw, 0) })

  // models/signals/crate-1947.glb: 2.1 long, 0.78 high and deep, standing on its origin. The
  // model is only looked at; an invisible box of the same size is what is walked into and clicked.
  const W = 2.1
  const H = 0.78
  const D = 0.78
  const model = engine.addEntity()
  Transform.create(model, { parent: root })
  GltfContainer.create(model, { src: 'models/signals/crate-1947.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  const body = engine.addEntity()
  Transform.create(body, { parent: root, position: Vector3.create(0, H / 2, 0), scale: Vector3.create(W, H, D) })
  MeshCollider.setBox(body, ColliderLayer.CL_PHYSICS | ColliderLayer.CL_POINTER)

  // stencilled across the long side, between the two steel straps
  const stencil = (y: number, size: number, text: string) => {
    const e = engine.addEntity()
    Transform.create(e, { parent: root, position: Vector3.create(0, y, -D / 2 - 0.03) })
    TextShape.create(e, { text, fontSize: size, font: Font.F_MONOSPACE, textColor: Color4.create(0.95, 0.92, 0.82, 1), outlineColor: Color4.Black(), outlineWidth: 0.1, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })
    return e
  }
  stencil(0.59, 1.1, t('RETRIEVED 1947'))
  const contents = stencil(0.27, 0.7, t('CONTENTS:\n[CLASSIFIED]'))

  // the ship reads each entry aloud from the crate; a second click cuts the first one off
  const voice = engine.addEntity()
  Transform.create(voice, { parent: root, position: Vector3.create(0, 1, 0) })
  let cursor = -1
  pointerEventsSystem.onPointerDown({ entity: body, opts: { button: InputAction.IA_POINTER, hoverText: t('Read the archive'), maxDistance: 7 } }, () => {
    if (hud.mode !== 'hidden' || zoomUi.active) return
    const step = archiveStep(cursor, cosmosTier())
    cursor = step.cursor
    TextShape.getMutable(contents).text = t(step.entry.stencil)
    const entry = ARCHIVE_ENTRIES.indexOf(step.entry)
    const clip = entry < 0 ? SFX.archiveSealed : SFX.archive[entry]
    // the subtitle stays up for as long as the line takes to say
    subtitle(t(step.entry.text), (entry < 0 ? ARCHIVE_SEALED_SECONDS : ARCHIVE_SECONDS[entry]) + 0.6)
    AudioSource.createOrReplace(voice, { audioClipUrl: clip, playing: true, loop: false, volume: 1, global: false })
  })
}

/** Length of each archive recording in seconds (sounds/signals/archive-N.mp3), for the subtitle. */
const ARCHIVE_SECONDS = [8.2, 7.6, 6.6, 6.7, 7.2]
const ARCHIVE_SEALED_SECONDS = 4.6

// ---- ayy lmao --------------------------------------------------------------------------------

const PANE_STEP = (Math.PI * 2) / 32
const paneOf = (p: Vector3) => Math.round(Math.atan2(p.x - CENTER.x, p.z - CENTER.z) / PANE_STEP)
const samePane = (a: number, b: number) => (((a - b) % 32) + 32) % 32 === 0

/**
 * The pane the camera is looking at: where its flattened forward ray leaves the glass circle,
 * snapped to a pane centre so a mullion never hides the joke. Panes that carry a board are
 * skipped. Falls back to the pane nearest the player when the camera looks straight up or down.
 */
function paneInView(): number | null {
  const cam = Transform.getOrNull(engine.CameraEntity)
  if (!cam) return null
  const p = cam.position
  const f = Vector3.rotate(Vector3.Forward(), cam.rotation)
  const flat = Math.hypot(f.x, f.z)
  let pane: number
  if (flat < 0.2) pane = paneOf(p)
  else {
    const dx = f.x / flat
    const dz = f.z / flat
    const ox = p.x - CENTER.x
    const oz = p.z - CENTER.z
    // |o + s d| = DOME_RADIUS, the root ahead of the camera
    const b = ox * dx + oz * dz
    const c = ox * ox + oz * oz - DOME_RADIUS * DOME_RADIUS
    const disc = b * b - c
    if (disc < 0) return null
    const s = -b + Math.sqrt(disc)
    pane = paneOf(Vector3.create(p.x + dx * s, 0, p.z + dz * s))
  }
  // not behind a board: the leaderboard covers three panes, the other two one each
  const scores = paneOf(paneMount(LEADERBOARD).position)
  const boards = [scores - 1, scores, scores + 1, paneOf(paneMount(DISCLOSURE_PANE).position), paneOf(paneMount(CREW_PANE).position)]
  for (let tries = 0; tries < boards.length && boards.some((board) => samePane(pane, board)); tries++) pane += 1
  return pane
}

/**
 * A little Grey looks in over the sill of the window you are facing, says its line and drops
 * out of sight again: a large head, larger eyes and not much else (models/signals/grey.glb, a
 * bust that lights itself, since nothing else does out there). It reacts when a raider
 * vaporises a floating cow, at most once every few minutes.
 */
function createGrey() {
  // the root is the middle of the head, facing the dome centre along its local -Z
  const root = engine.addEntity()
  Transform.create(root, { parent: ROOT, scale: Vector3.Zero() })
  // The bust is 2.13 m tall on its origin with the middle of the head 1.5 m up, and it faces
  // +Z: turned round and dropped so the head sits on the root.
  const bust = engine.addEntity()
  Transform.create(bust, { parent: root, position: Vector3.create(0, -1.5, 0), rotation: Quaternion.fromEulerDegrees(0, 180, 0) })
  GltfContainer.create(bust, { src: 'models/signals/grey.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })

  const caption = engine.addEntity()
  Transform.create(caption, { parent: ROOT, scale: Vector3.Zero() })
  Billboard.create(caption, { billboardMode: BillboardMode.BM_Y })
  // the phrase is the reference: exact, lower case, never translated
  TextShape.create(caption, { text: GREY.line, fontSize: 3, font: Font.F_SANS_SERIF, textColor: Color4.White(), outlineColor: Color4.Black(), outlineWidth: 0.15, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })

  // head centre: out of sight below the sill, then the whole face over it, chin on the ledge
  const LOW = PANE_BOTTOM - 1.3
  const HIGH = PANE_BOTTOM + 0.7
  const total = GREY.riseSeconds + GREY.holdSeconds + GREY.dropSeconds
  let cooldown = 20 // nothing in the first seconds aboard
  let due = -1
  let shown = -1
  let spot = Vector3.Zero()

  const clear = () => {
    const player = Transform.getOrNull(engine.PlayerEntity)
    const guided = onboarding.stage !== 'start' && onboarding.stage !== 'done'
    return !!player && toScene(player.position).y <= 30 && hud.mode === 'hidden' && !zoomUi.active && !guided && !MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  }
  const hide = () => {
    shown = -1
    Transform.getMutable(root).scale = Vector3.Zero()
    Transform.getMutable(caption).scale = Vector3.Zero()
  }

  onCowVaporised(() => {
    if (cooldown > 0 || due >= 0 || shown >= 0 || !clear()) return
    due = GREY.delaySeconds
  })

  engine.addSystem((dt) => {
    if (cooldown > 0) cooldown -= dt
    if (due >= 0) {
      due -= dt
      if (due > 0) return
      due = -1
      const pane = clear() ? paneInView() : null
      if (pane === null) return
      const a = pane * PANE_STEP
      const out = DOME_RADIUS + 1
      spot = Vector3.create(CENTER.x + Math.sin(a) * out, LOW, CENTER.z + Math.cos(a) * out)
      const tr = Transform.getMutable(root)
      tr.position = spot
      tr.rotation = Quaternion.fromEulerDegrees(0, (a * 180) / Math.PI, 0) // local -Z faces the dome centre
      tr.scale = Vector3.One()
      const inside = DOME_RADIUS - 0.8
      Transform.getMutable(caption).position = Vector3.create(CENTER.x + Math.sin(a) * inside, PANE_BOTTOM + 2.3, CENTER.z + Math.cos(a) * inside)
      // it finds this funnier than anyone aboard does; heard from the window it is looking through
      playAt(SFX.greyGiggle, Vector3.create(CENTER.x + Math.sin(a) * (inside - 4), PANE_BOTTOM + 1, CENTER.z + Math.cos(a) * (inside - 4)), 0.8)
      shown = 0
      cooldown = GREY.cooldownSeconds
      return
    }
    if (shown < 0) return
    shown += dt
    if (shown >= total || !clear()) return hide()
    const up = shown < GREY.riseSeconds ? shown / GREY.riseSeconds : shown > total - GREY.dropSeconds ? (total - shown) / GREY.dropSeconds : 1
    const ease = up * up * (3 - 2 * up)
    Transform.getMutable(root).position = Vector3.create(spot.x, LOW + (HIGH - LOW) * ease, spot.z)
    const speaking = shown > GREY.riseSeconds + 0.15 && shown < total - GREY.dropSeconds
    Transform.getMutable(caption).scale = speaking ? Vector3.One() : Vector3.Zero()
  })
}

export function createBatSignals() {
  createDisclosureBoard()
  createArchiveCrate()
  createGrey()
}
