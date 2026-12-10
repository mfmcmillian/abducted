import { ColliderLayer, engine, Entity, GltfContainer, LightSource, Material, MaterialTransparencyMode, MeshRenderer, TextureWrapMode, Transform } from '@dcl/sdk/ecs'
import { Color3, Color4, Quaternion, Vector3 } from '@dcl/sdk/math'
import { ARENA_Y, CENTER } from '../layout'
import { COW_SHADOW, cowShadow, horizonPanel, LANDMARKS, LIGHTS, PASTURE, stripUvs } from './pastureLayout'
import { ROOT } from './root'

/**
 * The pasture as a place (pastureLayout.ts says where everything is): the farmland painted as one
 * picture with the field laid on it, the hills on a ring of panels round it, the farm's buildings
 * and trees outside the fence, the lamps that are lit, and the dark under each cow.
 *
 * It is all scenery. Nothing here has a collider and nothing stands inside the fence, so none of
 * it is ever between the pilot and a cow, and the rules (shared/pasture.ts) do not know it exists.
 * The fence itself and the beam's rings are client/pastureVisuals.ts.
 */

/**
 * It is night up here and the moon is one lamp, which the client may drop on a slow machine. So
 * each picture gives off this much of its own colour: the ground reads, with its painted lamp
 * pools, whatever is lit, and the hills, which no lamp reaches, stand a little paler than the sky.
 */
const NIGHT = { ground: 0.2, hills: 0.45 }

const at = (x: number, y: number, z: number) => Vector3.create(CENTER.x + x, ARENA_Y + y, CENTER.z + z)
const NO_COLLIDERS = { visibleMeshesCollisionMask: ColliderLayer.CL_NONE, invisibleMeshesCollisionMask: ColliderLayer.CL_NONE }

/** A picture laid flat on the ground: its left is west and its top is north. */
function ground(src: string, size: number, y: number) {
  const entity = engine.addEntity()
  Transform.create(entity, { parent: ROOT, position: at(0, y, 0), rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.create(size, size, 1) })
  MeshRenderer.setPlane(entity)
  const texture = Material.Texture.Common({ src, wrapMode: TextureWrapMode.TWM_CLAMP })
  Material.setPbrMaterial(entity, {
    texture,
    emissiveTexture: texture,
    albedoColor: Color4.create(0.85, 0.88, 0.85, 1),
    emissiveColor: Color3.create(NIGHT.ground, NIGHT.ground, NIGHT.ground),
    emissiveIntensity: 1,
    roughness: 1,
    metallic: 0,
    specularIntensity: 0,
    castShadows: false
  })
}

const shadows: Entity[] = []
/** How big each cow's shadow was last drawn: 0 is put away. */
const shadowSize: number[] = []

export function createPasturePlace(cows: number) {
  ground('images/pasture/land.jpg', PASTURE.land, 0)
  ground('images/pasture/field.jpg', PASTURE.field, 0.02)

  // The hills. One strip of picture, cut out along its skyline, on flat panels in a ring: far
  // enough off that the pilot, who cannot leave the field, never sees that they are flat.
  const hills = Material.Texture.Common({ src: 'images/pasture/horizon.png', wrapMode: TextureWrapMode.TWM_REPEAT })
  for (let i = 0; i < PASTURE.horizon.panels; i++) {
    const p = horizonPanel(i)
    const panel = engine.addEntity()
    Transform.create(panel, { parent: ROOT, position: at(p.x, p.y, p.z), rotation: Quaternion.fromEulerDegrees(0, p.yaw, 0), scale: Vector3.create(p.width, p.height, 1) })
    MeshRenderer.setPlane(panel, stripUvs(p.u0, p.u1))
    Material.setPbrMaterial(panel, {
      texture: hills,
      emissiveTexture: hills,
      albedoColor: Color4.create(0.5, 0.5, 0.5, 1),
      emissiveColor: Color3.create(NIGHT.hills, NIGHT.hills, NIGHT.hills),
      emissiveIntensity: 1,
      roughness: 1,
      metallic: 0,
      specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_TEST,
      alphaTest: 0.5,
      castShadows: false
    })
  }

  // The farm: models/pasture/*.glb (tools/signal-models.py), each with its origin on the ground.
  for (const l of LANDMARKS) {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: ROOT, position: at(l.x, 0, l.z), rotation: Quaternion.fromEulerDegrees(0, l.yaw, 0), scale: Vector3.create(l.scale, l.scale, l.scale) })
    GltfContainer.create(entity, { src: `models/pasture/${l.model}.glb`, ...NO_COLLIDERS })
  }

  // The lamps: the moon, the house, the barn, the yard, the road, and the truck's headlights.
  for (const l of LIGHTS) {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: ROOT, position: at(l.x, l.y, l.z), rotation: l.spot ? Quaternion.fromEulerDegrees(l.spot.pitch, l.spot.yaw, 0) : Quaternion.Identity() })
    LightSource.create(entity, {
      active: true,
      color: Color3.create(l.colour[0], l.colour[1], l.colour[2]),
      intensity: l.intensity,
      range: l.range,
      shadow: false,
      type: l.spot ? LightSource.Type.Spot({ innerAngle: l.spot.inner, outerAngle: l.spot.outer }) : LightSource.Type.Point({})
    })
  }

  // The dark under each cow. One picture and one material for all of them: a shadow is put away
  // or made smaller by its size, never by its colour.
  for (let i = 0; i < cows; i++) {
    const entity = engine.addEntity()
    Transform.create(entity, { parent: ROOT, position: at(0, COW_SHADOW.y, 0), rotation: Quaternion.fromEulerDegrees(90, 0, 0), scale: Vector3.Zero() })
    MeshRenderer.setPlane(entity)
    Material.setPbrMaterial(entity, {
      texture: Material.Texture.Common({ src: 'images/pasture/shadow.png', wrapMode: TextureWrapMode.TWM_CLAMP }),
      albedoColor: Color4.create(0, 0, 0, 1),
      roughness: 1,
      metallic: 0,
      specularIntensity: 0,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      castShadows: false
    })
    shadows.push(entity)
    shadowSize.push(0)
  }
}

/**
 * The shadow of cow `i`, on the grass under it: `x` and `z` in scene metres, turned the way the cow
 * faces. `size` is the cow's own (1 full grown, 0 not there) and `lift` how far up the beam it is:
 * the shadow stays on the grass and draws in as the cow leaves it.
 */
export function drawCowShadow(i: number, x: number, z: number, yaw: number, size: number, lift = 0) {
  const entity = shadows[i]
  if (entity === undefined) return
  const drawn = size <= 0 ? 0 : size * cowShadow(lift)
  if (drawn === 0 && shadowSize[i] === 0) return
  shadowSize[i] = drawn
  const t = Transform.getMutable(entity)
  if (drawn === 0) {
    t.scale = Vector3.Zero()
    return
  }
  t.position = Vector3.create(x, ARENA_Y + COW_SHADOW.y, z)
  t.rotation = Quaternion.fromEulerDegrees(90, yaw, 0)
  t.scale = Vector3.create(COW_SHADOW.wide * drawn, COW_SHADOW.long * drawn, 1)
}
