import { AudioSource, AvatarShape, ColliderLayer, GltfContainer, PlayerIdentityData, engine, Entity, InputAction, inputSystem, MainCamera, Material, MaterialTransparencyMode, MeshRenderer, PointerEventType, Transform, VirtualCamera } from '@dcl/sdk/ecs'
import { Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { getPlayer } from '@dcl/sdk/players'

import { upgradeRoom } from '../shared/upgrade'
import { CENTER } from '../layout'
import { ROOT, toScene } from './root'
import { hud, toast, upgradeHud, zoomUi } from './ui'

const PLATFORM = Vector3.create(CENTER.x + 10, 0.2, CENTER.z + 7)
let camera: Entity, beam: Entity, voice: Entity
let nextDeadline = 0, eventDeadline = 0, entryRequestedAt = 0
let scanTime = -1
let scanColumn: Entity
let actor: Entity | undefined
let shot: { t: number; cameraOwned: boolean; announced: boolean } | undefined

function finish() {
  if (MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === camera)
    MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: undefined })
  if (actor) engine.removeEntity(actor)
  actor = undefined
  if (AudioSource.has(voice)) AudioSource.deleteFrom(voice)
  Transform.getMutable(beam).scale = Vector3.Zero()
  shot = undefined
  upgradeHud.cinematic = false
}
function winner(address: string) {
  if (shot) finish()
  const player = getPlayer({ userId: address })
  toast(`${player?.name || 'A volunteer'} selected. Their wearable is on its way!`, 9)
  // Other activities retain their camera. The ceremony is still visible in the dome.
  const cameraOwned = !zoomUi.active && hud.mode === 'hidden' && !MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity
  actor = engine.addEntity()
  Transform.create(actor, { parent: ROOT, position: PLATFORM })
  AvatarShape.create(actor, {
    id: `upgrade-${actor}`, name: player?.name || 'Selected volunteer',
    bodyShape: player?.avatar?.bodyShapeUrn || 'urn:decentraland:off-chain:base-avatars:BaseMale',
    wearables: player?.wearables || [], emotes: [],
    skinColor: player?.avatar?.skinColor, hairColor: player?.avatar?.hairColor, eyeColor: player?.avatar?.eyesColor
  })
  shot = { t: 0, cameraOwned, announced: false }
  upgradeHud.cinematic = cameraOwned
  if (cameraOwned) MainCamera.createOrReplace(engine.CameraEntity, { virtualCameraEntity: camera })
  AudioSource.createOrReplace(voice, { audioClipUrl: 'sounds/upgrade-scan.mp3', playing: true, global: true, volume: 0.85, loop: false })
}
export function initUpgradeClient() {
  const pad = engine.addEntity()
  Transform.create(pad, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(0.0009744362733902769, 0.3603907068403584, 0.0015557647034645432)), scale: Vector3.create(2.102408415239677, 2.102408415239677, 2.102408415239677) })
  GltfContainer.create(pad, { src: 'models/upgrade/upgrade-scanner.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  beam = engine.addEntity()
  Transform.create(beam, { parent: ROOT, position: Vector3.add(PLATFORM, Vector3.create(0, 3, 0)), scale: Vector3.Zero() })
  MeshRenderer.setCylinder(beam)
  Material.setPbrMaterial(beam, { albedoColor: Color4.create(0.2, 1, 0.8, 0.18), transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND, emissiveColor: { r: 0.2, g: 1, b: 0.8 }, emissiveIntensity: 2 })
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
    if (data.text || data.entered || data.owned) { upgradeHud.joining = false; upgradeHud.notice = data.text || '' }
    if (data.text) toast(data.text, 5)
  })
  upgradeRoom.onMessage('winner', (data) => {
    // SDK Room delivers only authenticated authoritative-server events here.
    winner(data.address)
  })
  upgradeRoom.onMessage('scan', () => {
    scanTime = 0
    toast('THE UPGRADE · Scanning volunteers...', 8)
    AudioSource.createOrReplace(voice, { audioClipUrl: 'sounds/upgrade-round.mp3', playing: true, global: true, volume: 0.85, loop: false })
  })
  upgradeRoom.onMessage('outcome', data => {
    toast(data.text, 10)
    scanTime = -1
    Transform.getMutable(scanColumn).scale = Vector3.Zero()
    if (data.empty) AudioSource.createOrReplace(voice, { audioClipUrl: 'sounds/upgrade-empty.mp3', playing: true, global: true, volume: 0.85, loop: false })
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
    if (actor) Transform.getMutable(actor).position = Vector3.add(PLATFORM, Vector3.create(0, Math.sin(Math.min(1, t / 3) * Math.PI / 2) * 1.4, 0))
    Transform.getMutable(beam).scale = Vector3.create(2.5 + Math.sin(t * 5) * 0.15, 6, 2.5 + Math.sin(t * 5) * 0.15)
    if (shot.cameraOwned && MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity === camera) {
      const look = Vector3.add(PLATFORM, Vector3.create(0, 2.3, 0))
      const pos = Vector3.add(look, Vector3.create(Math.sin(t * 0.17) * 6, 1.2, -Math.cos(t * 0.17) * 6))
      const tr = Transform.getMutable(camera)
      tr.position = pos
      tr.rotation = Quaternion.fromLookAt(pos, look)
    }
    if (t > 5 && !shot.announced) {
      shot.announced = true
      AudioSource.createOrReplace(voice, { audioClipUrl: 'sounds/upgrade-award.mp3', playing: true, global: true, volume: 0.85, loop: false })
    }
  })
}
