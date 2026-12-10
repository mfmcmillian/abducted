import { engine, Entity, MainCamera, Material, MaterialTransparencyMode, MeshRenderer, TextureFilterMode, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { CENTER } from '../layout'
import { halfPlacement, halfUvs, HOLE_SHAPE } from './blackHoleShape'
import { ROOT, toScene } from './root'

/**
 * What a black hole looks like (blackHoleShape.ts explains the construction). Used by the hole that
 * passes the windows (cargo.ts) and by the small one a first cow is delivered to (firstLaunch.ts).
 *
 * `createHoleLook(parent)` hangs the look under `parent`, which the caller moves and scales: at
 * scale 1 the ball is 3.5 m in radius and the disc 10.5. `updateHoleLook` is called every frame the
 * hole is out: it turns the look to face whoever is watching and spins the disc.
 */

const ART = 'images/space/'
/** Emissive strength of each picture. Much above 1.5 and the client's bloom washes the colour out to white. */
const GLOW = { disc: 1.5, rim: 1.3, halo: 1.4 }
/** Radians a second. The inner band laps the rest, as it would. */
const SPIN = { disc: -0.42, rim: -1.25 }
const TAU = Math.PI * 2

interface Half {
  entity: Entity
  near: boolean
  layer: 'disc' | 'rim'
}
export interface HoleLook {
  face: Entity
  halves: Half[]
  turn: { disc: number; rim: number }
  aimed: boolean
}

function picture(e: Entity, name: string, glow: number) {
  const texture = Material.Texture.Common({ src: ART + name, wrapMode: TextureWrapMode.TWM_CLAMP, filterMode: TextureFilterMode.TFM_TRILINEAR })
  // black albedo: the scene's lights add nothing, so the picture shows at exactly its own colours.
  // The transparency is the picture's own alpha channel.
  Material.setPbrMaterial(e, {
    texture,
    emissiveTexture: texture,
    albedoColor: Color4.Black(),
    emissiveColor: Color3.White(),
    emissiveIntensity: glow,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false,
    metallic: 0,
    roughness: 1,
    specularIntensity: 0
  })
}

export function createHoleLook(parent: Entity): HoleLook {
  const face = engine.addEntity()
  Transform.create(face, { parent })

  // unlit black: nothing in the scene can light it, tint it or reflect in it
  const ball = engine.addEntity()
  const d = HOLE_SHAPE.horizon * 2
  Transform.create(ball, { parent: face, scale: Vector3.create(d, d, d) })
  MeshRenderer.setSphere(ball)
  Material.setBasicMaterial(ball, { diffuseColor: Color4.Black(), castShadows: false })

  const halo = engine.addEntity()
  const h = HOLE_SHAPE.halo * 2
  Transform.create(halo, { parent: face, scale: Vector3.create(h, h, 1) })
  MeshRenderer.setPlane(halo)
  picture(halo, 'hole-halo.png', GLOW.halo)

  const halves: Half[] = []
  for (const layer of ['disc', 'rim'] as const) {
    for (const near of [false, true]) {
      const entity = engine.addEntity()
      const place = halfPlacement(near, layer === 'rim' ? HOLE_SHAPE.lift : 0)
      Transform.create(entity, {
        parent: face,
        position: Vector3.create(place.position.x, place.position.y, place.position.z),
        rotation: Quaternion.fromEulerDegrees(place.pitch, 0, 0),
        scale: Vector3.create(place.scale.x, place.scale.y, place.scale.z)
      })
      MeshRenderer.setPlane(entity, halfUvs(0, near))
      picture(entity, layer === 'disc' ? 'hole-disc.png' : 'hole-rim.png', GLOW[layer])
      halves.push({ entity, near, layer })
    }
  }
  return { face, halves, turn: { disc: 0, rim: 1 }, aimed: false }
}

/** Where the picture is being taken from, in scene (ROOT-local) space. */
function viewpoint(): Vector3 {
  // a cinematic camera of ours is an entity under ROOT, so its position is already in scene space
  const virtual = MainCamera.getOrNull(engine.CameraEntity)?.virtualCameraEntity as Entity | undefined
  const shot = virtual ? Transform.getOrNull(virtual) : null
  if (shot && shot.parent === ROOT) return shot.position
  const camera = Transform.getOrNull(engine.CameraEntity)
  // before the client has reported a camera: the middle of the deck, at head height
  return camera ? toScene(camera.position) : Vector3.create(CENTER.x, 2, CENTER.z)
}

/** `centre` is where the hole is, in scene space. */
export function updateHoleLook(look: HoleLook, dt: number, centre: Vector3) {
  const to = Vector3.subtract(viewpoint(), centre)
  if (Vector3.lengthSquared(to) > 0.01) {
    const want = Quaternion.lookRotation(Vector3.normalize(to), Vector3.Up())
    const face = Transform.getMutable(look.face)
    // eased, so a cut to the cinematic camera swings the hole round instead of snapping it
    face.rotation = look.aimed ? Quaternion.slerp(face.rotation, want, Math.min(1, dt * 8)) : want
    look.aimed = true
  }
  look.turn.disc = (look.turn.disc + SPIN.disc * dt) % TAU
  look.turn.rim = (look.turn.rim + SPIN.rim * dt) % TAU
  for (const half of look.halves) MeshRenderer.setPlane(half.entity, halfUvs(look.turn[half.layer], half.near))
}
