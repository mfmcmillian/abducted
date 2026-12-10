import { ColliderLayer, engine, Entity, GltfContainer, GltfNodeModifiers, Material, MaterialTransparencyMode, MeshRenderer, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA_Y, ARENA_FLY_HEIGHT, CENTER } from '../layout'
import { BEAM_POOL, beamPool } from './pastureLayout'
import { ROOT } from './root'

/**
 * The field's fence and what the beam does: the rings that climb it while it is live, the pool
 * of its light on the grass under it, and the ring that opens out when a drop comes away with
 * cows. What the drop was worth is said on the HUD (client/ui.tsx), not in the air.
 */
const rings: Entity[] = []
let pulse: Entity
let success = -1
let pulseRadius = 2
/** The beam's light on the grass, and whether it was last drawn for a live beam (undefined: put away). */
let pool: Entity
let poolLive: boolean | undefined

/** The pool is faint under a beam that is only being aimed, and bright under one that is coming down. */
function lightPool(live: boolean) {
  poolLive = live
  Material.setPbrMaterial(pool, {
    texture: Material.Texture.Common({ src: 'images/pasture/pool.png', wrapMode: TextureWrapMode.TWM_CLAMP }),
    albedoColor: Color4.create(0.5, 1, 0.75, live ? 0.9 : 0.35),
    emissiveColor: Color3.create(0.4, 1, 0.7),
    emissiveIntensity: live ? 1.6 : 0.5,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
    castShadows: false
  })
}

export function createPastureVisuals() {
  const field = engine.addEntity()
  Transform.create(field, { parent: ROOT, position: Vector3.create(CENTER.x, ARENA_Y + 0.04, CENTER.z) })
  GltfContainer.create(field, { src: 'models/pasture-detail.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  GltfNodeModifiers.create(field, {
    modifiers: [
      // weathered rails: the wire along the top keeps the glow it was built with (tools/build-pasture.mjs)
      { path: 'Fence', material: { material: { $case: 'pbr', pbr: { texture: Material.Texture.Common({ src: 'images/pasture-wood.png', wrapMode: TextureWrapMode.TWM_REPEAT }), albedoColor: Color4.White(), emissiveColor: Color3.create(0.05, 0.045, 0.04), emissiveIntensity: 1, roughness: 0.95, metallic: 0 } } } }
    ]
  })
  pool = engine.addEntity()
  Transform.create(pool, { parent: ROOT, position: Vector3.create(CENTER.x, ARENA_Y + BEAM_POOL.y, CENTER.z), rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
  MeshRenderer.setPlane(pool)
  lightPool(false)
  poolLive = undefined
  for (let i = 0; i < 6; i++) {
    const e = engine.addEntity()
    rings.push(e)
    Transform.create(e, { parent: ROOT, scale: Vector3.Zero() })
    GltfContainer.create(e, { src: 'models/beam-ring.glb', visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE })
  }
  pulse = rings.pop()!
  engine.addSystem((dt) => {
    if (success < 0) return
    success += dt
    const k = Math.min(1, success / 0.9)
    const r = pulseRadius * (0.5 + k * 1.3)
    Transform.getMutable(pulse).scale = k >= 1 ? Vector3.Zero() : Vector3.create(r, 1, r)
    if (k >= 1) success = -1
  })
}

/** A drop came away with cows: a ring opens out on the grass from where the beam stood. */
export function captureVisual(x: number, z: number, radius: number) {
  success = 0
  pulseRadius = radius
  Transform.getMutable(pulse).position = Vector3.create(x, ARENA_Y + 0.15, z)
}

export function hidePastureBeam() {
  for (const e of rings) Transform.getMutable(e).scale = Vector3.Zero()
  if (pool && poolLive !== undefined) {
    Transform.getMutable(pool).scale = Vector3.Zero()
    poolLive = undefined
  }
  if (pulse) {
    Transform.getMutable(pulse).scale = Vector3.Zero()
    success = -1
  }
}

export function drawPastureBeam(x: number, z: number, time: number, state: string, radius: number) {
  const live = state === 'active' || state === 'charging'
  // the pool lies where the beam would land, as wide as the ring round it, and turns slowly
  if (live !== poolLive) lightPool(live)
  const pt = Transform.getMutable(pool)
  const wide = beamPool(radius)
  pt.position = Vector3.create(x, ARENA_Y + BEAM_POOL.y, z)
  pt.rotation = Quaternion.fromEulerDegrees(90, time * (live ? 70 : 12), 0)
  pt.scale = Vector3.create(wide, wide, 1)
  for (let i = 0; i < rings.length; i++) {
    const tr = Transform.getMutable(rings[i])
    if (!live) {
      tr.scale = Vector3.Zero()
      continue
    }
    const p = (time * 0.65 + i / rings.length) % 1
    const r = radius * (1 - p * 0.72)
    tr.position = Vector3.create(x, ARENA_Y + 0.2 + p * (ARENA_FLY_HEIGHT - 1.8), z)
    tr.scale = Vector3.create(r, 1, r)
  }
}
