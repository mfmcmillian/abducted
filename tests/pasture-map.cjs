// The pasture as a place (owner, 2026-12-09: "the map should look much better visually"): the
// painted farmland and field, the hills on their ring of panels, the farm outside the fence, the
// lamps, the fence and its gate, the dark under each cow and the beam's pool on the grass.
//
// What can be checked without the client is checked here: that nothing stands where a cow can be,
// that everything is inside the land, the hills and the scene, that the layout's sizes are the
// built models' sizes, that the hills close into a ring with the picture the right way round, that
// the scene builds the place from those numbers with no colliders and four materials, and that a
// cow's shadow and the beam's pool go where they should. How it looks is promo/pasture/view-*.jpg
// (tools/pasture-preview.py), and in the client it has not been seen.
const assert = require('node:assert/strict'), fs = require('fs'), path = require('path')
const { sandbox } = require('./lib/load.cjs')
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
// what the scene code makes comes out of another context: compared as plain values
const plain = (v) => JSON.parse(JSON.stringify(v))
const same = (a, b, why) => assert.deepEqual(plain(a), plain(b), why)

const L = sandbox({ Math }).load('src/client/pastureLayout.ts', {})
const { PASTURE, LANDMARKS, LIGHTS, POOLS, POLES, BUILT, FENCE, COW_SHADOW, BEAM_POOL } = L
const HALF = PASTURE.field / 2
const number = (file, pattern) => Number(read(file).match(pattern)[1])
const ARENA_Y = number('src/layout.ts', /export const ARENA_Y = ([\d.]+)/)
const PLOT = number('src/layout.ts', /export const PLOT = ([\d.]+)/)
const CENTER = PLOT / 2

// ---- a binary glTF's meshes: where its points are and how many triangles it has ----
function glb(file) {
  const b = fs.readFileSync(file)
  const length = b.readUInt32LE(12)
  const g = JSON.parse(b.toString('utf8', 20, 20 + length))
  const bin = b.subarray(20 + length + 8)
  const meshes = g.meshes.map((mesh) => {
    const points = []
    let triangles = 0
    for (const p of mesh.primitives) {
      const a = g.accessors[p.attributes.POSITION], view = g.bufferViews[a.bufferView]
      const at = (view.byteOffset || 0) + (a.byteOffset || 0), stride = view.byteStride || 12
      for (let i = 0; i < a.count; i++) points.push([bin.readFloatLE(at + i * stride), bin.readFloatLE(at + i * stride + 4), bin.readFloatLE(at + i * stride + 8)])
      triangles += g.accessors[p.indices].count / 3
    }
    return { name: mesh.name, points, triangles }
  })
  const points = meshes.flatMap((m) => m.points)
  const span = (k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]
  return { g, meshes, points, triangles: meshes.reduce((n, m) => n + m.triangles, 0), x: span(0), y: span(1), z: span(2) }
}

// ---- the place: nothing in the field, everything inside the land, the hills and the scene ----
{
  assert.equal(PASTURE.field, number('src/shared/gameConfig.ts', /fieldSize: (\d+)/), 'the field is the field the rules play on')
  const turn = (l, x, z) => {
    const a = (l.yaw * Math.PI) / 180
    return [l.x + x * Math.cos(a) + z * Math.sin(a), l.z - x * Math.sin(a) + z * Math.cos(a)]
  }
  // every point of a landmark's footprint, a grid over it, turned the way it is turned
  const footprint = (l) => {
    const points = []
    for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) points.push(turn(l, (i / 8 - 0.5) * l.wide, (j / 8 - 0.5) * l.deep))
    return points
  }
  assert.equal(new Set(LANDMARKS.map((l) => l.name)).size, LANDMARKS.length, 'every landmark has its own name')
  assert.equal(LANDMARKS.length, 38)
  for (const l of LANDMARKS) {
    for (const [x, z] of footprint(l)) assert.ok(Math.max(Math.abs(x), Math.abs(z)) >= HALF + PASTURE.clear, `${l.name} stands clear of the fence, outside it`)
    assert.ok(Math.hypot(l.x, l.z) + l.reach <= PASTURE.horizon.radius - 1, `${l.name} is this side of the hills (${(Math.hypot(l.x, l.z) + l.reach).toFixed(1)} m out)`)
    assert.ok(Math.max(Math.abs(l.x), Math.abs(l.z)) + l.reach <= PASTURE.land / 2, `${l.name} stands on the land`)
    assert.ok(l.height < PASTURE.horizon.height, `${l.name} is lower than the hills' picture`)
    assert.ok(fs.existsSync(`models/pasture/${l.model}.glb`), `${l.model}.glb is built`)
    const b = BUILT[l.model]
    assert.ok(Math.abs(l.wide - b.wide * l.scale) < 1e-9 && Math.abs(l.height - b.height * l.scale) < 1e-9, `${l.name} is its model's size`)
  }
  for (const a of LANDMARKS) for (const b of LANDMARKS) {
    if (a === b) continue
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > (a.reach + b.reach) * 0.6, `${a.name} and ${b.name} do not stand in each other`)
  }
  // one landmark a side, so a pilot who has turned round knows which way they face
  const side = (name) => {
    const l = LANDMARKS.find((x) => x.name === name)
    return Math.abs(l.x) > Math.abs(l.z) ? (l.x > 0 ? 'east' : 'west') : l.z > 0 ? 'north' : 'south'
  }
  same(['farmhouse', 'barn', 'truck', 'windmill', 'oak'].map(side), ['north', 'north', 'south', 'east', 'west'])
  assert.ok(POLES.every((x) => LANDMARKS.some((l) => l.model === 'power-pole' && l.x === x && l.z < PASTURE.road.z)), 'the poles stand along the far side of the road')
  // the land covers everything inside the hills, and the lot is inside the scene and under its ceiling
  assert.ok(PASTURE.land / 2 >= PASTURE.horizon.radius, 'the painted land reaches the hills all the way round')
  assert.ok(CENTER - PASTURE.land / 2 >= 0 && CENTER + PASTURE.land / 2 <= PLOT, 'the land is inside the scene')
  const parcels = JSON.parse(read('scene.json')).scene.parcels.length
  const ceiling = Math.log2(parcels + 1) * 20
  assert.ok(ARENA_Y + PASTURE.horizon.height - PASTURE.horizon.sink < ceiling - 20, `the hills are under the scene's height limit (${ceiling.toFixed(0)} m)`)
  // the gate is in the south side and the track to it meets the road
  assert.ok(Math.abs(PASTURE.gate.x) + PASTURE.gate.width / 2 < HALF - FENCE.bay, 'the gate is in the fence, not at a corner')
  assert.ok(PASTURE.road.z + PASTURE.road.width / 2 < -HALF - PASTURE.clear, 'the road passes outside the fence')
  console.log(`PASS: ${LANDMARKS.length} landmarks, none in the field or within ${PASTURE.clear} m of the fence, all on the land, this side of the hills and inside the scene, one landmark a side`)
}

// ---- the layout's sizes are the built models' sizes ----
{
  const jobs = read('tools/signal-models.py')
  let triangles = 0, bytes = 0
  const seen = {}
  for (const [model, size] of Object.entries(BUILT)) {
    const file = `models/pasture/${model}.glb`
    const m = (seen[model] = glb(file))
    bytes += fs.statSync(file).size
    for (const node of m.g.nodes) assert.ok(!node.scale && !node.rotation && !node.translation, `${model}: its size is in its points`)
    // the pole's origin is under the pole and not its middle: its size is the box round the origin that holds it
    const round = model === 'power-pole'
    const wide = round ? 2 * Math.max(-m.x[0], m.x[1]) : m.x[1] - m.x[0], deep = round ? 2 * Math.max(-m.z[0], m.z[1]) : m.z[1] - m.z[0], tall = m.y[1] - m.y[0]
    const close = (a, b) => b >= a - 0.02 && b - a < 0.2
    assert.ok(close(wide, size.wide) && close(deep, size.deep), `${model} is ${wide.toFixed(2)} by ${deep.toFixed(2)} m on the ground: the layout says ${size.wide} by ${size.deep}`)
    assert.ok(Math.abs(tall - size.height) < 0.05, `${model} is ${tall.toFixed(2)} m tall: the layout says ${size.height}`)
    assert.ok(Math.abs(m.y[0]) < 0.05, `${model} stands on the ground`)
    if (model !== 'power-pole') assert.ok(Math.abs(m.x[0] + m.x[1]) < 0.3 && Math.abs(m.z[0] + m.z[1]) < 0.3, `${model}'s origin is under its middle`)
    const job = jobs.match(new RegExp(`'${model}': \\{[^}]*'size': ([\\d.]+), 'axis': 2[^}]*'out': 'pasture'`))
    assert.ok(job && Number(job[1]) === size.height, `tools/signal-models.py builds ${model} ${size.height} m tall`)
  }
  for (const l of LANDMARKS) triangles += seen[l.model].triangles
  // the pole's origin is under the pole, and its lamp hangs out in front of it (+z), where the layout says
  const pole = seen['power-pole']
  const foot = pole.points.filter((p) => p[1] < 1)
  const mid = (k) => (Math.min(...foot.map((p) => p[k])) + Math.max(...foot.map((p) => p[k]))) / 2
  assert.ok(Math.hypot(mid(0), mid(2)) < 0.35, 'the pole stands on its origin')
  assert.ok(pole.z[1] > L.POLE_LAMP.out && pole.z[1] < L.POLE_LAMP.out + 0.8 && -pole.z[0] < pole.z[1], 'and its lamp reaches out in front')
  assert.ok(triangles < 120000, `the farm is ${triangles} triangles as placed`)
  assert.ok(bytes < 4 * 1024 * 1024, `and ${(bytes / 1024 / 1024).toFixed(1)} MB of models`)
  assert.ok(!fs.readdirSync('models/pasture').some((f) => !(f.replace('.glb', '') in BUILT)), 'nothing is shipped in models/pasture that the layout does not stand somewhere')
  console.log(`PASS: the eleven built models are the sizes the layout places them at, on the ground, ${triangles} triangles and ${(bytes / 1024 / 1024).toFixed(1)} MB as placed`)
}

// ---- the lamps ----
{
  assert.equal(LIGHTS.length, 6)
  same(LIGHTS.map((l) => l.name), ['moon', 'porch', 'barn', 'yard', 'road', 'headlights'])
  assert.equal(LIGHTS.filter((l) => l.spot).length, 1, 'one spot: the headlights')
  const near = (light, landmark, within) => {
    const a = LIGHTS.find((l) => l.name === light), b = LANDMARKS.find((l) => l.name === landmark)
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= within && a.y < b.height, `the ${light} lamp is at the ${landmark}`)
  }
  near('porch', 'farmhouse', 7); near('barn', 'barn', 7.5); near('yard', 'yard-pole', 2); near('road', 'pole-3', 2); near('headlights', 'truck', 3)
  const beam = LIGHTS.find((l) => l.spot)
  const truck = LANDMARKS.find((l) => l.name === 'truck')
  assert.equal(beam.spot.yaw, truck.yaw, 'the headlights point the way the truck does')
  // along that line they cross the fence, so the truck is lighting the field
  const a = (beam.spot.yaw * Math.PI) / 180
  const reach = (-HALF - beam.z) / Math.cos(a)
  assert.ok(reach > 0 && reach < beam.range && Math.abs(beam.x + Math.sin(a) * reach) < HALF, 'and reach the fence')
  for (const l of LIGHTS) assert.ok(Math.hypot(l.x, l.z) < PASTURE.horizon.radius && l.intensity > 0 && l.range > 0)
  assert.equal(POOLS.length, 8, 'a painted pool for each lamp that is not the moon or the headlights, lit or not')
  console.log('PASS: the moon, four warm lamps where the farm has left a light on, and the truck\'s headlights on the fence')
}

// ---- the hills: sixteen panels that close into a ring, facing in, the picture running the right way ----
{
  const h = PASTURE.horizon
  const panels = Array.from({ length: h.panels }, (_, i) => L.horizonPanel(i))
  // the client's plane: its corners in order, and which way each face looks (client/blackHoleShape.ts, tests/black-hole.cjs)
  const corners = sandbox({ Math }).load('src/client/blackHoleShape.ts', {}).PLANE_CORNERS
  const world = (p, [lx, ly]) => {
    const a = (p.yaw * Math.PI) / 180
    return { x: p.x + lx * p.width * Math.cos(a), y: p.y + ly * p.height, z: p.z - lx * p.width * Math.sin(a) }
  }
  let turns = 0
  panels.forEach((p, i) => {
    assert.ok(Math.abs(Math.hypot(p.x, p.z) - h.radius) < 1e-9, 'each stands on the ring')
    const a = (p.yaw * Math.PI) / 180
    assert.ok(Math.sin(a) * p.x + Math.cos(a) * p.z < -h.radius + 1e-6, 'with its +Z face to the field')
    const uv = L.stripUvs(p.u0, p.u1)
    // the face the pilot sees is the +Z one: corners 4 to 7
    const seen = [4, 5, 6, 7].map((k) => ({ at: world(p, corners[k]), u: uv[k * 2], v: uv[k * 2 + 1] }))
    for (const c of seen) assert.equal(c.v, c.at.y > p.y ? 1 : 0, 'the top of the picture is up')
    const left = seen.find((c) => c.u === p.u0 && c.v === 0).at, right = seen.find((c) => c.u === p.u1 && c.v === 0).at
    // from the middle of the field, right is the way the bearing grows (north towards east)
    const bearing = (q) => Math.atan2(q.x, q.z)
    let grow = bearing(right) - bearing(left)
    if (grow < -Math.PI) grow += Math.PI * 2
    assert.ok(grow > 0 && grow < 1, `panel ${i}: the picture reads left to right from the field`)
    const next = panels[(i + 1) % h.panels]
    const nextLeft = world(next, corners[[4, 5, 6, 7].find((k) => L.stripUvs(next.u0, next.u1)[k * 2] === next.u0 && L.stripUvs(next.u0, next.u1)[k * 2 + 1] === 0)])
    assert.ok(Math.hypot(right.x - nextLeft.x, right.z - nextLeft.z) < 1e-6, `panel ${i} meets panel ${i + 1}`)
    assert.ok(Math.abs(((next.u0 - p.u1) % 1 + 1) % 1) < 1e-9 || Math.abs(((next.u0 - p.u1) % 1 + 1) % 1 - 1) < 1e-9, 'and the picture runs on across the join')
    assert.equal(Math.abs(left.y - (p.y - h.height / 2)) < 1e-9, true)
    turns += p.u1 - p.u0
  })
  assert.ok(Math.abs(turns - h.repeat) < 1e-9, `the strip goes round ${h.repeat} times`)
  assert.ok(Math.abs(panels[0].y - h.height / 2 + h.sink) < 1e-9, 'the foot of the picture is sunk under the land')
  console.log('PASS: the hills close into a ring that faces the field, with the picture upright and running on across every join')
}

// ---- the fence ----
{
  const fence = glb('models/pasture-detail.glb')
  same(fence.meshes.map((m) => m.name), ['Fence', 'Wire'], 'the fence and its wire, and nothing in the field')
  for (const p of fence.points) {
    const out = Math.max(Math.abs(p[0]), Math.abs(p[2]))
    assert.ok(out > HALF - 0.2 && out < HALF + 0.2, 'every part of it is on the edge of the field')
    assert.ok(p[1] < FENCE.post + 0.45, 'and low: the pilot looks over it')
  }
  // the gate's two posts are the tall ones. The client turns a model's x over, so they are built west to stand east.
  const wood = fence.meshes[0].points
  const tall = wood.filter((p) => p[1] > FENCE.post + 0.2)
  assert.ok(tall.length > 0 && tall.every((p) => Math.abs(p[2] + HALF) < 0.2), 'the gate is in the south side')
  const east = tall.map((p) => -p[0])
  for (const x of east) assert.ok(Math.min(Math.abs(x - (PASTURE.gate.x - PASTURE.gate.width / 2)), Math.abs(x - (PASTURE.gate.x + PASTURE.gate.width / 2))) < 0.2, 'where the painted track comes in')
  assert.ok(east.some((x) => x < PASTURE.gate.x) && east.some((x) => x > PASTURE.gate.x))
  assert.ok(fence.triangles < 5000, `${fence.triangles} triangles`)
  const builder = read('tools/build-pasture.mjs')
  assert.match(builder, /tools\/pasture-layout\.cjs/, 'built from the layout')
  assert.match(read('package.json'), /build-pasture\.mjs/)
  console.log(`PASS: the fence stands on the edge of the field with its gate where the track comes in (${fence.triangles} triangles)`)
}

// ---- the pictures ----
{
  const png = (file) => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]] }
  const jpeg = (file) => {
    const b = fs.readFileSync(file)
    for (let i = 2; i < b.length - 9;) {
      const marker = b[i + 1], size = b.readUInt16BE(i + 2)
      if (marker >= 0xc0 && marker <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]
      i += 2 + size
    }
    return []
  }
  same(jpeg('images/pasture/land.jpg'), [2048, 2048])
  same(jpeg('images/pasture/field.jpg'), [2048, 2048])
  same(png('images/pasture/horizon.png'), [2048, 512, 6], 'the hills have a clear sky to be cut out along')
  assert.equal(png('images/pasture/shadow.png')[2], 6)
  assert.equal(png('images/pasture/pool.png')[2], 6)
  let bytes = 0
  for (const f of fs.readdirSync('images/pasture')) bytes += fs.statSync(path.join('images/pasture', f)).size
  assert.equal(fs.readdirSync('images/pasture').sort().join(), 'field.jpg,horizon.png,land.jpg,pool.png,shadow.png')
  assert.ok(bytes < 2.5 * 1024 * 1024, `${(bytes / 1024 / 1024).toFixed(1)} MB of pictures`)
  const ignored = read('.dclignore').split('\n').map((l) => l.trim())
  assert.ok(!ignored.some((l) => /^\/?(images|models\/pasture)/.test(l)), 'they ship')
  assert.ok(ignored.some((l) => /^\/?tools\/?$/.test(l)), 'and the raw models and the photographs they were painted from do not')
  const painter = read('tools/pasture-art.py')
  assert.match(painter, /pasture-layout\.cjs/, 'painted from the layout the scene is built from')
  assert.match(read('tools/pasture-preview.py'), /pasture-layout\.cjs/)
  const printed = JSON.parse(require('child_process').execFileSync(process.execPath, ['tools/pasture-layout.cjs'], { encoding: 'utf8' }))
  same(Object.keys(printed), ['pasture', 'landmarks', 'lights', 'pools', 'poles', 'fence', 'built', 'panels'])
  assert.equal(printed.landmarks.length, LANDMARKS.length)
  assert.equal(printed.panels.length, PASTURE.horizon.panels)
  console.log('PASS: five pictures ship, at the sizes the scene lays them, painted from the layout')
}

// ---- the scene builds it: from those numbers, with no colliders, and four materials ----
function stage() {
  let id = 100
  const made = { transforms: new Map(), planes: new Map(), materials: new Map(), models: [], lights: [], modifiers: [], systems: [], touched: 0, painted: 0 }
  const ecs = {
    ColliderLayer: { CL_NONE: 0, CL_PHYSICS: 2, CL_POINTER: 1 },
    engine: { addEntity: () => ++id, addSystem: (f) => made.systems.push(f) },
    GltfContainer: { create: (e, v) => made.models.push({ e, ...v }) },
    GltfNodeModifiers: { create: (e, v) => made.modifiers.push({ e, ...v }) },
    LightSource: { create: (e, v) => made.lights.push({ e, ...v }), Type: { Spot: (v) => ({ spot: v }), Point: () => ({ point: true }) } },
    Material: { Texture: { Common: (v) => v }, setPbrMaterial: (e, v) => { made.painted++; made.materials.set(e, v) } },
    MaterialTransparencyMode: { MTM_ALPHA_TEST: 'test', MTM_ALPHA_BLEND: 'blend' },
    MeshRenderer: { setPlane: (e, uvs) => made.planes.set(e, uvs) },
    TextureWrapMode: { TWM_CLAMP: 'clamp', TWM_REPEAT: 'repeat' },
    Transform: { create: (e, v) => made.transforms.set(e, { ...v }), getMutable: (e) => { made.touched++; return made.transforms.get(e) } }
  }
  const math = {
    Color3: { create: (r, g, b) => ({ r, g, b }) },
    Color4: { create: (r, g, b, a) => ({ r, g, b, a }), White: () => ({ r: 1, g: 1, b: 1, a: 1 }) },
    Quaternion: { fromEulerDegrees: (x, y, z) => ({ x, y, z }), Identity: () => ({ x: 0, y: 0, z: 0 }) },
    Vector3: { create: (x, y, z) => ({ x, y, z }), Zero: () => ({ x: 0, y: 0, z: 0 }) }
  }
  const modules = {
    '@dcl/sdk/ecs': ecs, '@dcl/sdk/math': math, './root': { ROOT: 'root' }, './pastureLayout': 'src/client/pastureLayout.ts',
    '../layout': { ARENA_Y, ARENA_FLY_HEIGHT: number('src/layout.ts', /export const ARENA_FLY_HEIGHT = ([\d.]+)/), CENTER: { x: CENTER, y: 0, z: CENTER } }
  }
  const { load } = sandbox({ Math })
  return { made, place: load('src/client/pasturePlace.ts', modules), visuals: load('src/client/pastureVisuals.ts', modules) }
}
{
  const { made, place } = stage()
  const source = read('src/client/pasturePlace.ts')
  assert.ok(!/MeshCollider|CL_PHYSICS|CL_POINTER|TextShape|Billboard/.test(source), 'scenery: no colliders, and nothing written in the air')
  place.createPasturePlace(16)
  const flat = [...made.planes.keys()].filter((e) => made.transforms.get(e).rotation.x === 90)
  const [land, field] = flat
  same([made.transforms.get(land).scale.x, made.transforms.get(land).position], [PASTURE.land, { x: CENTER, y: ARENA_Y, z: CENTER }])
  same([made.transforms.get(field).scale.x, made.transforms.get(field).position.y > ARENA_Y], [PASTURE.field, true], 'the field lies on the land')
  assert.equal(made.materials.get(land).texture.src, 'images/pasture/land.jpg')
  assert.equal(made.materials.get(field).texture.src, 'images/pasture/field.jpg')
  assert.equal(made.materials.get(field).emissiveTexture.src, 'images/pasture/field.jpg', 'the ground gives off a little of its own picture, so it reads with every lamp culled')
  assert.equal(made.planes.get(land), undefined, 'the ground is the picture as painted: left is west, top is north')
  // the hills
  const hills = [...made.planes.keys()].filter((e) => made.planes.get(e))
  assert.equal(hills.length, PASTURE.horizon.panels)
  hills.forEach((e, i) => {
    const p = L.horizonPanel(i), t = made.transforms.get(e), m = made.materials.get(e)
    same([t.position, t.rotation.y, t.scale], [{ x: CENTER + p.x, y: ARENA_Y + p.y, z: CENTER + p.z }, p.yaw, { x: p.width, y: p.height, z: 1 }])
    same(made.planes.get(e), L.stripUvs(p.u0, p.u1))
    same([m.texture.src, m.texture.wrapMode, m.transparencyMode], ['images/pasture/horizon.png', 'repeat', 'test'], 'cut out along the skyline')
  })
  // the farm
  assert.equal(made.models.length, LANDMARKS.length)
  made.models.forEach((model, i) => {
    const l = LANDMARKS[i], t = made.transforms.get(model.e)
    assert.equal(model.src, `models/pasture/${l.model}.glb`)
    same([model.visibleMeshesCollisionMask, model.invisibleMeshesCollisionMask], [0, 0], 'nothing to fly into')
    same([t.position, t.rotation.y, t.scale.x], [{ x: CENTER + l.x, y: ARENA_Y, z: CENTER + l.z }, l.yaw, l.scale])
  })
  // the lamps
  assert.equal(made.lights.length, LIGHTS.length)
  made.lights.forEach((light, i) => {
    const l = LIGHTS[i], t = made.transforms.get(light.e)
    same([t.position, light.intensity, light.range, light.shadow, !!light.type.spot], [{ x: CENTER + l.x, y: ARENA_Y + l.y, z: CENTER + l.z }, l.intensity, l.range, false, !!l.spot])
    if (l.spot) same([t.rotation.x, t.rotation.y, light.type.spot.outerAngle], [l.spot.pitch, l.spot.yaw, l.spot.outer], 'the headlights are tipped down and turned with the truck')
  })
  // four materials for the lot: the land, the field, the hills, the shadows
  assert.equal(new Set([...made.materials.values()].map((m) => JSON.stringify(m))).size, 4)

  // the shadows: one a cow, put away until its cow is on the grass
  const shadows = flat.slice(2)
  assert.equal(shadows.length, 16)
  for (const e of shadows) same([made.transforms.get(e).scale, made.materials.get(e).texture.src, made.materials.get(e).transparencyMode], [{ x: 0, y: 0, z: 0 }, 'images/pasture/shadow.png', 'blend'])
  const painted = made.painted
  made.touched = 0
  place.drawCowShadow(3, 0, 0, 0, 0)
  assert.equal(made.touched, 0, 'a shadow that is put away is left alone')
  place.drawCowShadow(3, CENTER + 5, CENTER - 7, 130, 1)
  const t = made.transforms.get(shadows[3])
  same([t.position, t.rotation, t.scale], [{ x: CENTER + 5, y: ARENA_Y + COW_SHADOW.y, z: CENTER - 7 }, { x: 90, y: 130, z: 0 }, { x: COW_SHADOW.wide, y: COW_SHADOW.long, z: 1 }], 'under its cow, on the grass, turned the way the cow faces')
  // models/cow.glb at the size the round draws it is inside its shadow, and the shadow is not a blanket
  const cow = glb('models/cow.glb'), drawn = number('src/client/game.ts', /const COW_SCALE = ([\d.]+)/)
  const cowWide = (cow.x[1] - cow.x[0]) * drawn, cowLong = (cow.z[1] - cow.z[0]) * drawn
  assert.ok(COW_SHADOW.wide > cowWide && COW_SHADOW.wide < cowWide * 2 && COW_SHADOW.long > cowLong && COW_SHADOW.long < cowLong * 2, `a ${cowWide.toFixed(1)} by ${cowLong.toFixed(1)} m cow`)
  place.drawCowShadow(3, CENTER + 5, CENTER - 7, 130, 0.5)
  assert.equal(t.scale.x, COW_SHADOW.wide * 0.5, 'a cow growing in at the fence has a shadow its own size')
  let last = Infinity
  for (let k = 0; k <= 1.001; k += 0.1) {
    place.drawCowShadow(3, CENTER + 5, CENTER - 7, 130, 1, k)
    assert.ok(t.scale.x <= last && t.position.y === ARENA_Y + COW_SHADOW.y, 'a cow going up the beam leaves its shadow on the grass, drawing in')
    last = t.scale.x
  }
  assert.ok(Math.abs(last - COW_SHADOW.wide * COW_SHADOW.lifted) < 1e-6)
  place.drawCowShadow(3, 0, 0, 0, 0)
  same(t.scale, { x: 0, y: 0, z: 0 }, 'and it goes with the cow')
  assert.equal(made.painted, painted, 'never by repainting it: one material for all sixteen')
  place.drawCowShadow(99, 0, 0, 0, 1)
  console.log('PASS: the scene lays the land, the field, the hills, the farm and the lamps from the layout, with no colliders and four materials, and each cow has its shadow')
}

// ---- the fence in the scene, and the beam's pool on the grass ----
{
  const { made, visuals } = stage()
  visuals.createPastureVisuals()
  const fence = made.models.find((m) => m.src === 'models/pasture-detail.glb')
  same([fence.visibleMeshesCollisionMask, fence.invisibleMeshesCollisionMask], [0, 0])
  same(made.modifiers.find((m) => m.e === fence.e).modifiers.map((m) => m.path), ['Fence'], 'the wood is textured; the wire keeps its glow')
  const [pool] = [...made.planes.keys()]
  const t = made.transforms.get(pool)
  same(t.scale, { x: 0, y: 0, z: 0 }, 'no pool until there is a beam')
  assert.equal(made.materials.get(pool).texture.src, 'images/pasture/pool.png')
  const start = made.painted
  visuals.drawPastureBeam(CENTER + 3, CENTER - 4, 1, 'ready', 2)
  same([t.position, t.scale], [{ x: CENTER + 3, y: ARENA_Y + BEAM_POOL.y, z: CENTER - 4 }, { x: 5, y: 5, z: 1 }], 'the pool lies where the beam would land, its rim on the ring')
  const faint = made.materials.get(pool)
  for (let i = 0; i < 20; i++) visuals.drawPastureBeam(CENTER + 3, CENTER - 4, 1 + i / 30, i < 10 ? 'ready' : 'widening', 2 + i / 10)
  assert.equal(made.painted, start + 1, 'aimed and widened, it is painted once')
  assert.equal(t.scale.x, (2 * 3.9) / BEAM_POOL.edge, 'and grows with the ring')
  visuals.drawPastureBeam(CENTER + 3, CENTER - 4, 2, 'charging', 4)
  visuals.drawPastureBeam(CENTER + 3, CENTER - 4, 2.1, 'active', 4)
  const bright = made.materials.get(pool)
  assert.equal(made.painted, start + 2)
  assert.ok(bright.emissiveIntensity > faint.emissiveIntensity && bright.albedoColor.a > faint.albedoColor.a, 'brighter while the beam is coming down')
  assert.equal(bright.transparencyMode, 'blend')
  visuals.drawPastureBeam(CENTER, CENTER, 3, 'cooldown', 2)
  assert.equal(made.painted, start + 3)
  visuals.hidePastureBeam()
  same(t.scale, { x: 0, y: 0, z: 0 }, 'and is put away with the beam')
  made.touched = 0
  visuals.hidePastureBeam()
  assert.ok(made.touched <= 6, 'once')
  assert.ok(BEAM_POOL.y > COW_SHADOW.y && COW_SHADOW.y > 0.02, 'the field, then the shadows, then the pool, then the ring')
  console.log('PASS: the fence is the built one, and the beam lays a pool of light on the grass that is as wide as its ring and brighter while it is down')
}

// ---- the round draws them, and the old dressing is gone ----
{
  const game = read('src/client/game.ts')
  assert.match(game, /createPasturePlace\(GAME\.cowCount\)/)
  assert.equal((game.match(/drawCowShadow\(i, /g) || []).length, 3, 'a shadow for a cow that is hidden, one that is standing and one that is going up')
  assert.match(game, /if \(!shown\) \{\s*drawCowShadow\(i, 0, 0, 0, 0\)\s*continue\s*\}/)
  assert.match(game, /drawCowShadow\(i, x, z, yaw, 1, k\)/)
  assert.match(game, /drawCowShadow\(i, x, z, yaw, s \/ COW_SCALE\)/)
  assert.ok(!/grave\.glb|pumpkin\.glb|createArenaDressing|pasture-grass\.png|const moon\b|const edge\b/.test(game), 'the graves, the pumpkins, the tiled grass and the glowing bars are gone')
  assert.match(game, /MeshCollider\.setBox\(wall, ColliderLayer\.CL_PHYSICS\)/, 'the walls that keep the saucer in are not')
  assert.match(game, /scale: Vector3\.create\(ARENA_SIZE, 0\.2, ARENA_SIZE\)/, 'nor the deck it flies on')
  const used = read('src/client/pasturePlace.ts') + read('src/client/pastureVisuals.ts')
  for (const f of fs.readdirSync('images/pasture')) assert.ok(used.includes(`images/pasture/${f}`), `${f} is used`)
  console.log('PASS: the round draws a shadow under every cow, and the walls, the deck and the rules are as they were')
}
