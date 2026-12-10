import { AudioSource, Billboard, BillboardMode, ColliderLayer, Font, GltfContainer, PlayerIdentityData, engine, Entity, InputAction, inputSystem, MainCamera, Material, MaterialTransparencyMode, MeshRenderer, PointerEventType, TextAlignMode, TextShape, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'

import { upgradeRoom } from '../shared/upgrade'
import { CENTER, DOME_RADIUS } from '../layout'
import { ROOT, toScene } from './root'
import { hud, kudosHud, toast, upgradeHud, zoomUi } from './ui'
import { onboarding } from './onboarding'

const PLATFORM = Vector3.create(CENTER.x + 10, 0.2, CENTER.z + 7)
let camera: Entity, beam: Entity, voice: Entity
let nextDeadline = 0, eventDeadline = 0, entryRequestedAt = 0
let scanTime = -1
let scanColumn: Entity
let banner: Entity
let shot: { t: number; cameraOwned: boolean; announced: boolean; address: string; spot: Vector3 } | undefined

function finish() {
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === camera)
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
  if (AudioSource.has(voice)) AudioSource.deleteFrom(voice)
  Transform.getMutable(beam).scale = Vector3.Zero()
  Transform.getMutable(banner).scale = Vector3.Zero()
  shot = undefined
  upgradeHud.cinematic = false
}

/**
 * Where the ceremony happens (scene coords): on the winner, wherever they are standing in the
 * dome. The selection used to build a copy of the winner's avatar on the scanner platform and
 * lift it into the beam, which left a second, floating avatar in the room while the real one
 * stood somewhere else. Now the beam and the name find the real player. Someone who is up in
 * the pasture or has left is honoured on the platform by name alone.
 */
/**
 * The ceremony camera arcs round the winner six metres out, over the twelve seconds of the
 * shot. The arc is always on the room's side of them: a fixed compass direction put it through
 * the glass whenever the winner stood near the rail. It is held inside the wall regardless.
 */
function ceremonyCamera(look: Vector3, t: number): Vector3 {
  const inward = Math.atan2(CENTER.x - look.x, CENTER.z - look.z)
  const a = inward + (Math.min(12, t) * 0.17 - 1)
  let x = look.x + Math.sin(a) * 6
  let z = look.z + Math.cos(a) * 6
  const r = Math.hypot(x - CENTER.x, z - CENTER.z)
  const reach = DOME_RADIUS - 2.5
  if (r > reach) { x = CENTER.x + ((x - CENTER.x) * reach) / r; z = CENTER.z + ((z - CENTER.z) * reach) / r }
  return Vector3.create(x, look.y + 1.2, z)
}

function winnerSpot(address: string): Vector3 {
  const position = getPlayer({ userId: address })?.position
  if (!position) return PLATFORM
  const p = toScene(position)
  if (p.y > 30 || p.y < -1) return PLATFORM
  return Vector3.create(p.x, Math.max(0, p.y), p.z)
}
/**
 * The draw is a side event. It only speaks up (toasts, ship-wide audio, camera) for players who
 * volunteered and are free; anyone flying a round, carrying a cow, watching the Earth or still
 * being walked through their first loop is left alone. The ceremony itself still plays in the dome.
 */
const busy = () => hud.mode !== 'hidden' || zoomUi.active || kudosHud.carrying || (onboarding.stage !== 'start' && onboarding.stage !== 'done')
const listening = () => upgradeHud.entered && !busy()
/** Ship-wide for volunteers, from the platform for everyone else. */
function say(clip: string) {
  AudioSource.createOrReplace(voice, { audioClipUrl: clip, playing: true, global: listening(), volume: 0.85, loop: false })
}

function winner(address: string) {
  if (shot) finish()
  const player = getPlayer({ userId: address })
  const mine = address.toLowerCase() === getPlayer()?.userId?.toLowerCase()
  if (mine) toast('You were selected. Your wearable is on its way!', 9)
  else if (!busy()) toast(`${player?.name || 'A volunteer'} selected. Their wearable is on its way!`, 9)
  // Only a free volunteer (or the winner) gets the camera. The ceremony is still visible in the dome.
  const cameraOwned = (mine || upgradeHud.entered) && !busy() && !MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  TextShape.getMutable(banner).text = `${(player?.name || 'A volunteer').replace(/[<>]/g, '').slice(0, 24)}\nSELECTED`
  shot = { t: 0, cameraOwned, announced: false, address, spot: winnerSpot(address) }
  upgradeHud.cinematic = cameraOwned
  if (cameraOwned) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
  say('sounds/upgrade-scan.mp3')
}
export function initUpgradeClient() {
  const pad = engine.addEntity()
  Transform.create(pad, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(0.0009744362733902769, 0.3603907068403584, 0.0015557647034645432)), scale: Vector3.create(2.102408415239677, 2.102408415239677, 2.102408415239677) })
  GltfContainer.create(pad, { src: 'models/upgrade/upgrade-scanner.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  beam = engine.addEntity()
  Transform.create(beam, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(0, 3, 0)), scale: Vector3.Zero() })
  MeshRenderer.setCylinder(beam)
  Material.setPbrMaterial(beam, { albedoColor: Color4.create(0.2, 1, 0.8, 0.18), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, emissiveColor: { r: 0.2, g: 1, b: 0.8 }, emissiveIntensity: 2 })
  banner = engine.addEntity()
  Transform.create(banner, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(0, 3.4, 0)), scale: Vector3.Zero() })
  Billboard.create(banner, { billboardMode: BillboardMode.BM_Y })
  TextShape.create(banner, { text: '', fontSize: 3, font: Font.F_SANS_SERIF, textColor: Color4.create(0.53, 1, 0.82, 1), outlineColor: Color4.Black(), outlineWidth: 0.15, textAlign: TextAlignMode.TAM_MIDDLE_CENTER })
  scanColumn = engine.addEntity()
  Transform.create(scanColumn, { parent: ROOT, scale: Vector3.Zero() })
  MeshRenderer.setCylinder(scanColumn)
  Material.setPbrMaterial(scanColumn, { albedoColor: Color4.create(0.25, 1, 0.7, 0.3), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, emissiveColor: { r: 0.25, g: 1, b: 0.7 }, emissiveIntensity: 4 })
  camera = engine.addEntity()
  Transform.create(camera, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(5, 3, -5)) })
  VirtualCamera.create(camera, { defaultTransition: { transitionMode: VirtualCamera.Transition.Time(0.8) } })
  voice = engine.addEntity()
  Transform.create(voice, { parent: ROOT, position: PLATFORM })
  upgradeHud.toggle = () => {
    if (upgradeHud.joining) return
    upgradeHud.joining = true
    entryRequestedAt = Date.now()
    upgradeHud.notice = 'Checking entry...'
    upgradeRoom.send('enter', { entered: !upgradeHud.entered })
  }
  upgradeRoom.onMessage('status', (data) => {
    // SDK Room delivers only authenticated authoritative-server events here.
    if (data.active && !data.text && !upgradeHud.joining) upgradeHud.notice = ''
    Object.assign(upgradeHud, data, { received: true })
    nextDeadline = Date.now() + data.next * 1000
    eventDeadline = data.remaining < 0 ? -1 : Date.now() + data.remaining * 1000
    // A status line answers something this player did (volunteering): it stays out of everyone else's way.
    const asked = upgradeHud.joining
    if (data.text || data.entered || data.owned) { upgradeHud.joining = false; upgradeHud.notice = data.text || '' }
    if (data.text && asked) toast(data.text, 5)
  })
  upgradeRoom.onMessage('winner', (data) => {
    // SDK Room delivers only authenticated authoritative-server events here.
    winner(data.address)
  })
  upgradeRoom.onMessage('scan', () => {
    scanTime = 0
    if (listening()) toast('THE UPGRADE · Scanning volunteers...', 8)
    say('sounds/upgrade-round.mp3')
  })
  upgradeRoom.onMessage('outcome', data => {
    if (listening()) toast(data.text, 10)
    scanTime = -1
    Transform.getMutable(scanColumn).scale = Vector3.Zero()
    if (data.empty) say('sounds/upgrade-empty.mp3')
  })
  let hello = 10
  engine.addSystem(dt => {
    if (upgradeHud.received) {
      upgradeHud.next = Math.max(0, Math.ceil((nextDeadline - Date.now()) / 1000))
      upgradeHud.remaining = eventDeadline < 0 ? -1 : Math.max(0, Math.ceil((eventDeadline - Date.now()) / 1000))
    }
    if (upgradeHud.joining && Date.now() - entryRequestedAt > 15000) { upgradeHud.joining = false; upgradeHud.notice = 'No entry confirmation. Please try again.' }
    hello += dt
    if (hello >= 10) { hello = 0; upgradeRoom.send('hello', { v: 1 }) }
    if (scanTime >= 0) {
      scanTime += dt
      const tr = Transform.getMutable(scanColumn)
      if (scanTime >= 8) { scanTime = -1; tr.scale = Vector3.Zero() }
      else {
        const people = [...engine.getEntitiesWith(PlayerIdentityData)].map(([e]) => Transform.getOrNull(e)?.position).filter((p): p is Vector3 => !!p)
        const p = people.length ? toScene(people[Math.floor(scanTime / 0.8) % people.length]) : PLATFORM
        tr.position = Vector3.add(p, Vector3.create(0, 5, 0))
        tr.scale = Vector3.create(2.5, 10, 2.5)
      }
    }
    if (!shot) return
    shot.t += dt
    if ((shot.cameraOwned && inputSystem.isTriggered(InputAction.IA_PRIMARY, PointerEventType.PET_DOWN)) || shot.t >= 12) { finish(); return }
    const t = shot.t
    // the beam and the name stay on the winner if they walk; the avatar itself is never moved
    shot.spot = Vector3.lerp(shot.spot, winnerSpot(shot.address), Math.min(1, dt * 6))
    const beamAt = Transform.getMutable(beam)
    beamAt.position = Vector3.add(shot.spot, Vector3.create(0, 3, 0))
    beamAt.scale = Vector3.create(2.5 + Math.sin(t * 5) * 0.15, 6, 2.5 + Math.sin(t * 5) * 0.15)
    const name = Transform.getMutable(banner)
    name.position = Vector3.add(shot.spot, Vector3.create(0, 3.4, 0))
    name.scale = Vector3.One()
    if (shot.cameraOwned && MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === camera) {
      const look = Vector3.add(shot.spot, Vector3.create(0, 2.3, 0))
      const pos = ceremonyCamera(look, t)
      const tr = Transform.getMutable(camera)
      tr.position = pos
      tr.rotation = Quaternion.fromLookAt(pos, look)
    }
    if (t > 5 && !shot.announced) {
      shot.announced = true
      say('sounds/upgrade-award.mp3')
    }
  })
}
