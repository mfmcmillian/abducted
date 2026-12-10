// The black hole cinematics must never show the world outside the star set.
// Space is a cylinder of star wall with no roof (models/dome.glb). This traces the edges of the
// picture for every camera position the three space shots can take (a pass of the hole, a first
// delivery, a round's volley) and checks that each ray ends on the star wall or the star floor,
// never over the rim and never from behind the wall.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict'), ts = require('typescript')
const { sandbox } = require('./lib/load.cjs')

const Vector3 = {
  create: (x, y, z) => ({ x, y, z }),
  distance: (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
  lerp: (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t })
}
const { load } = sandbox({ Math })
const modules = { '@dcl/sdk/math': { Vector3 }, '../layout': 'src/layout.ts' }
const layout = load('src/layout.ts', modules)
const shots = load('src/client/spaceShot.ts', modules)
const shape = load('src/client/blackHoleShape.ts', modules)
/** cargo.ts holePosition: in from the star wall by more as the hole grows */
const holeRho = (size) => SPACE_RADIUS + 23 - shape.standOff(size)
const { CENTER, DOME_RADIUS, STAR_WALL_RADIUS, STAR_WALL_TOP, SPACE_RADIUS, LAUNCHER } = layout
const TAU = Math.PI * 2
const polar = (rho, phi, y) => ({ x: CENTER.x + rho * Math.sin(phi), y, z: CENTER.z + rho * Math.cos(phi) })
const rhoOf = (p) => Math.hypot(p.x - CENTER.x, p.z - CENTER.z)

// ---- the set, as built ----
{
  const glb = fs.readFileSync('models/dome.glb')
  const gltf = JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12)).toString())
  const bounds = (name) => {
    const node = gltf.nodes.find((n) => n.name === name)
    const a = gltf.accessors[gltf.meshes[node.mesh].primitives[0].attributes.POSITION]
    return { min: a.min, max: a.max }
  }
  const hull = bounds('PodHull')
  assert.ok(Math.abs(hull.max[0] - STAR_WALL_RADIUS) < 0.1, 'layout.ts knows where the star wall is')
  assert.ok(Math.abs(hull.max[1] - STAR_WALL_TOP) < 0.1, 'and how tall')
  assert.ok(!gltf.nodes.some((n) => /roof|top|lid/i.test(n.name)), 'the set has no roof: that is why the camera has to behave')
  const plaza = fs.readFileSync('models/plaza.glb')
  const ground = JSON.parse(plaza.slice(20, 20 + plaza.readUInt32LE(12)).toString())
  const floor = ground.nodes.find((n) => n.name === 'SpaceGround')
  assert.ok(floor, 'and a star floor under all of it')
}
const FLOOR = -10 // SpaceGround, ROOT-local

/**
 * Does the picture from `camera` looking at `target` stay on the set? Rays across the whole
 * frame, for a view wider than the explorer's (vertical 70 degrees, 21:9), with nothing in the
 * way: no credit is taken for the ship or anything else hiding the rim.
 */
function leak(camera, target) {
  const r = rhoOf(camera)
  if (r >= STAR_WALL_RADIUS - 1) return 'camera behind the star wall'
  if (r <= DOME_RADIUS + 1.2) return 'camera inside the ship wall'
  if (camera.y >= STAR_WALL_TOP || camera.y <= FLOOR) return 'camera above the rim or under the floor'
  const f = norm(sub(target, camera))
  const right = norm(cross({ x: 0, y: 1, z: 0 }, f))
  const up = cross(f, right)
  const tanV = Math.tan((70 / 2) * Math.PI / 180), tanH = tanV * (21 / 9)
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const d = norm(add(f, add(scale(right, (i / 4) * tanH), scale(up, (j / 4) * tanV))))
    // where the ray meets the wall cylinder (the camera is inside it, so one positive root)
    const ox = camera.x - CENTER.x, oz = camera.z - CENTER.z
    const a = d.x * d.x + d.z * d.z
    if (a < 1e-9) { if (d.y > 0) return 'looking straight up'; continue }
    const b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - STAR_WALL_RADIUS ** 2
    const t = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)
    const y = camera.y + d.y * t
    if (y > STAR_WALL_TOP - 1) return `sees over the rim (ray reaches the wall at y ${y.toFixed(1)})`
  }
  return ''
}
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
const scale = (a, n) => ({ x: a.x * n, y: a.y * n, z: a.z * n })
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x })
const norm = (a) => scale(a, 1 / Math.hypot(a.x, a.y, a.z))

// ---- the test can see the fault that was reported ----
{
  const HOLE_RHO = SPACE_RADIUS + 23
  // the old feeding shot: the middle of everything, then at least 38 m up and 19 m north
  const old = (hole) => ({ x: hole.x, y: hole.y + 38, z: hole.z + 19 })
  const north = polar(HOLE_RHO, 0, 14)
  assert.match(leak(old(north), north), /behind the star wall/, 'hole to the north: the old camera stood outside the set')
  // one cow on the far side of the ship stretched the old frame to the bounding box of both
  const far = polar(SPACE_RADIUS + 12, Math.PI, 8), south = polar(HOLE_RHO, 0.3, 14)
  const middle = scale(add(far, south), 0.5), height = Math.max(38, Vector3.distance(far, south) * 1.15)
  const wide = { x: middle.x, y: middle.y + height, z: middle.z + height * 0.5 }
  assert.ok(wide.y > STAR_WALL_TOP, 'and with cows spread round the ring it climbed over the rim')
  assert.ok(leak(wide, middle))
  // the old first-delivery camera sat a fixed 17 m beyond the cow, which is beyond the wall
  const end = polar(SPACE_RADIUS + 14, Math.atan2(LAUNCHER.x - CENTER.x, LAUNCHER.z - CENTER.z), 10)
  assert.match(leak({ x: end.x + 10, y: end.y + 5, z: end.z - 14 }, end), /behind the star wall/)
  console.log('PASS: the old cameras are caught: behind the star wall, or above its rim')
}

// ---- the feeding shot, for every pass the server can send ----
{
  assert.match(fs.readFileSync('src/client/cargo.ts', 'utf8'), /const HOLE_RHO = R \+ 23\n[^]*return polar\(HOLE_RHO - standOff\(holeSize\), phi,/, 'holeRho above is the one cargo.ts uses')
  let checked = 0, nearest = Infinity, farthest = 0
  for (const size of [1, 1.32, 1.64, 1.96, 2.4].map(shape.lookSize)) {
    const HOLE_RHO = holeRho(size)
    for (let k = 0; k < 24; k++) {
      const phi0 = (k / 24) * TAU
      for (const seconds of [8, 26]) {
        // the real loop: the hole sweeps a third of the ring and bobs, the camera eases after it
        let camera
        for (let t = 0; t <= seconds; t += 1 / 30) {
          const hole = polar(HOLE_RHO, phi0 + (TAU / 3) * (t / seconds), 14 + Math.sin(t * 0.7) * 1.5)
          const want = shots.feedingCamera(hole, size)
          camera = camera ? shots.keepInSpace(Vector3.lerp(camera, want, Math.min(1, (1 / 30) * 1.5))) : want
          const why = leak(camera, hole)
          assert.equal(why, '', `feeding shot, size ${size}, bearing ${phi0.toFixed(2)}, t ${t.toFixed(1)}: ${why}`)
          const d = Vector3.distance(camera, hole)
          nearest = Math.min(nearest, d); farthest = Math.max(farthest, d)
          assert.ok(rhoOf(camera) < rhoOf(hole) - 10, 'filmed from the ship side, so the star wall is the backdrop')
          checked++
        }
      }
    }
  }
  assert.ok(nearest > 14 && farthest < 45, `the hole stays a sensible size in frame (${nearest.toFixed(1)} to ${farthest.toFixed(1)} m)`)
  console.log(`PASS: feeding shot stays on the star set (${checked} camera positions, ${nearest.toFixed(0)} to ${farthest.toFixed(0)} m from the hole)`)
}

// ---- the first delivery, for every place the server can send the first cow ----
{
  const az = Math.atan2(LAUNCHER.x - CENTER.x, LAUNCHER.z - CENTER.z)
  let checked = 0
  for (let a = -0.8; a <= 0.801; a += 0.2) for (const rho of [SPACE_RADIUS + 6, SPACE_RADIUS + 11, SPACE_RADIUS + 16]) for (const y of [4, 9.5, 15]) {
    const end = polar(rho, az + a, y)
    for (const from of [{ x: LAUNCHER.x, y: 2.5, z: LAUNCHER.z }, polar(DOME_RADIUS - 4, az, 6)]) {
      let camera = shots.firstDeliveryCamera(end, false)
      for (let t = 0; t <= 10; t += 1 / 30) {
        // the cow's path in firstLaunch.ts: out to the hole's edge, then a closing spiral
        const fly = Math.min(1, t / 4), progress = Math.max(0, Math.min(1, (t - 4) / 3.5))
        let cow = Vector3.lerp(from, add(end, { x: 0, y: 0, z: -7 }), fly)
        if (t >= 4) { const r = (1 - progress) * 7, s = progress * Math.PI * 4; cow = add(end, { x: Math.sin(s) * r, y: Math.sin(s * 0.5) * r * 0.35, z: -Math.cos(s) * r }) }
        assert.ok(rhoOf(cow) < STAR_WALL_RADIUS - 1, 'the cow itself stays inside the wall')
        const target = t < 4 ? cow : end
        camera = shots.keepInSpace(Vector3.lerp(camera, shots.firstDeliveryCamera(end, t >= 4), Math.min(1, (1 / 30) * 2)))
        const why = leak(camera, target)
        assert.equal(why, '', `first delivery to rho ${rho}, bearing ${(az + a).toFixed(2)}, y ${y}, t ${t.toFixed(1)}: ${why}`)
        if (t >= 4) assert.ok(Vector3.distance(camera, end) > 9, 'not on top of the hole')
        checked++
      }
    }
  }
  const first = fs.readFileSync('src/client/firstLaunch.ts', 'utf8')
  assert.ok(!/Vector3\.create\(10,5,-14\)|Vector3\.create\(8,4,-8\)/.test(first), 'no fixed offsets left in the first-delivery camera')
  assert.match(first, /tr\.position=keepInSpace\(Vector3\.lerp\(tr\.position,desired/)
  assert.match(fs.readFileSync('src/client/feedingCinematic.ts', 'utf8'), /tr\.position = keepInSpace\(Vector3\.lerp\(tr\.position, view\.position/)
  console.log(`PASS: first delivery stays on the star set (${checked} camera positions)`)
}

// ---- the cows go to the hole round the ring, not through the ship or the wall ----
{
  const cargo = fs.readFileSync('src/client/cargo.ts', 'utf8').replace(/\r\n/g, '\n')
  const from = cargo.indexOf('function suckPath('), to = cargo.indexOf('function holePosition(')
  assert.ok(from > 0 && to > from)
  const context = vm.createContext({ CENTER, TAU, Math, Vector3, polar })
  vm.runInContext(ts.transpileModule(cargo.slice(from, to), { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText, context)
  let checked = 0
  for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) {
    const start = polar(SPACE_RADIUS + 6 + (i % 3) * 5, (i / 16) * TAU, 4 + (i % 4) * 3.5)
    const hole = polar(holeRho(j % 2 ? 1 : 2.6), (j / 16) * TAU, 14)
    const p0 = context.suckPath(start, hole, 0, 1.3), p1 = context.suckPath(start, hole, 1, 1.3)
    assert.ok(Vector3.distance(p0, start) < 1e-6, 'starts where the cow is: no jump')
    assert.ok(Vector3.distance(p1, hole) < 1e-6, 'ends in the hole')
    let last = p0
    for (let e = 0; e <= 1.0001; e += 0.02) {
      const p = context.suckPath(start, hole, Math.min(1, e), 1.3)
      assert.ok(rhoOf(p) > DOME_RADIUS + 8, 'never through the ship')
      assert.ok(rhoOf(p) < STAR_WALL_RADIUS - 2, 'never through the star wall')
      assert.ok(p.y > -2 && p.y < 26, 'at window height')
      assert.ok(Vector3.distance(p, last) < 12, 'in one continuous sweep')
      last = p
      checked++
    }
  }
  console.log(`PASS: cows reach the hole along the ring (${checked} points)`)
}

// ---- the volley: a round's cows fed from the results screen (src/client/volley.ts) ----
{
  const { VOLLEY, volleyModels, volleySeconds, volleyCow, volleyHole, volleyTaken, volleyView } = shots
  const cargo = fs.readFileSync('src/client/cargo.ts', 'utf8').replace(/\r\n/g, '\n')
  assert.match(cargo, /export function launcherShot\(\) \{\n  return \{ from: Vector3\.clone\(muzzle\), end: polar\(R \+ 10, Math\.atan2\(LAUNCHER\.x - CENTER\.x, LAUNCHER\.z - CENTER\.z\), 12\) \}/, 'the shot runs from the launcher\'s muzzle to the spot traced here')
  const az = Math.atan2(LAUNCHER.x - CENTER.x, LAUNCHER.z - CENTER.z)
  const end = polar(SPACE_RADIUS + 10, az, 12)
  // however many cows the round caught, the shot is a few seconds and a handful of models
  assert.equal([0, 1, 2, 14, 15, 104, 253].map(volleyModels).join(), '1,1,2,14,14,14,14')
  assert.ok(volleySeconds(1) >= 4 && volleySeconds(VOLLEY.models) <= 9, `a volley is ${volleySeconds(1).toFixed(1)} to ${volleySeconds(VOLLEY.models).toFixed(1)} seconds: long enough to see, short enough to sit through after every round`)
  let checked = 0
  // the muzzle is somewhere over the launcher pad, inside the ship: wherever in that the model puts it
  for (const from of [{ x: LAUNCHER.x, y: 2.5, z: LAUNCHER.z }, polar(DOME_RADIUS - 4, az, 6), polar(rhoOf(LAUNCHER) + 3, az + 0.05, 4)]) {
    for (const models of [1, 2, 7, VOLLEY.models]) {
      const total = volleySeconds(models)
      // a fast machine and a phone dropping frames
      for (const dt of [1 / 60, 1 / 12]) {
        let camera = shots.firstDeliveryCamera(end, false)
        const last = [], seen = new Array(models).fill(0)
        for (let t = 0; t <= total; t += dt) {
          const view = volleyView(from, end, t)
          camera = shots.keepInSpace(Vector3.lerp(camera, shots.firstDeliveryCamera(end, view.closing), Math.min(1, dt * 2)))
          const why = leak(camera, view.target)
          assert.equal(why, '', `volley of ${models}, t ${t.toFixed(2)}: ${why}`)
          assert.ok(Vector3.distance(camera, end) > 9, 'never on top of the hole')
          for (let i = 0; i < models; i++) {
            const cow = volleyCow(from, end, i, t)
            if (!cow) continue
            seen[i]++
            assert.ok(rhoOf(cow.position) < STAR_WALL_RADIUS - 1 && cow.position.y > FLOOR + 1 && cow.position.y < STAR_WALL_TOP - 1, 'a cow stays on the set')
            assert.ok(cow.size > 0 && cow.size <= 1)
            if (last[i]) assert.ok(Vector3.distance(cow.position, last[i]) < 60 * dt + 0.01, 'and flies in one sweep: no jumps')
            last[i] = cow.position
          }
          const open = volleyHole(t, total)
          assert.ok(open >= 0 && open <= VOLLEY.size + 1e-9)
          checked++
        }
        assert.ok(seen.every((n) => n > 0), 'every cow in the shot is seen')
      }
      // each cow starts at the launcher and ends in the hole, shrinking as it is taken
      for (let i = 0; i < models; i++) {
        const leaves = VOLLEY.first + i * VOLLEY.gap
        assert.equal(volleyCow(from, end, i, leaves - 1e-6), null, 'a cow is not drawn before it leaves')
        assert.equal(volleyCow(from, end, i, leaves + VOLLEY.flight + 1e-6), null, 'or after it has gone')
        const first = volleyCow(from, end, i, leaves + 0.001), final = volleyCow(from, end, i, leaves + VOLLEY.flight - 0.001)
        assert.ok(Vector3.distance(first.position, from) < 0.05 && first.size === 1, 'it starts at the muzzle, whole')
        assert.ok(Vector3.distance(final.position, end) < 0.05 && final.size < 0.01, 'and ends in the hole, gone')
        // the hole is open for every one of them
        assert.ok(volleyHole(leaves + VOLLEY.flight * 0.7, total) >= VOLLEY.size - 1e-9, 'the hole is fully open when a cow reaches it')
      }
      assert.equal(volleyHole(0, total), 0, 'the hole opens from nothing')
      assert.ok(volleyHole(total, total) < 1e-9, 'and has closed when the shot ends')
      assert.ok(VOLLEY.first + (models - 1) * VOLLEY.gap + VOLLEY.flight <= total - VOLLEY.close - VOLLEY.hold + 1e-9, 'which is after the last cow, with a moment to read what it paid')
    }
  }
  // the line at the foot of the screen counts every cow of the round in, not only the ones drawn
  for (const cows of [1, 2, 13, 14, 15, 104, 253]) {
    const models = volleyModels(cows), total = volleySeconds(models)
    let before = 0
    assert.equal(volleyTaken(cows, models, 0), 0)
    for (let t = 0; t <= total; t += 0.05) {
      const taken = volleyTaken(cows, models, t)
      assert.ok(Number.isInteger(taken) && taken >= before && taken <= cows, 'the count only goes up, in whole cows')
      before = taken
    }
    assert.equal(volleyTaken(cows, models, VOLLEY.first + (models - 1) * VOLLEY.gap + VOLLEY.flight), cows, 'and is the whole round when the last cow drawn has gone')
  }
  const volley = fs.readFileSync('src/client/volley.ts', 'utf8')
  assert.match(volley, /const at = firstDeliveryCamera\(end, false\)/)
  assert.match(volley, /tr\.position = keepInSpace\(Vector3\.lerp\(tr\.position, firstDeliveryCamera\(s\.end, view\.closing\), Math\.min\(1, dt \* 2\)\)\)/, 'the camera traced here is the one volley.ts flies')
  assert.match(volley, /const at = volleyCow\(s\.from, s\.end, i, s\.t\)/)
  assert.match(volley, /const open = volleyHole\(s\.t, s\.total\)/)
  assert.match(volley, /src: i >= models - gold \? 'models\/cow-gold\.glb' : 'models\/cow\.glb'/, 'golden cows are golden in it, and go last')
  for (const model of ['models/cow.glb', 'models/cow-gold.glb']) assert.ok(fs.existsSync(model), `${model} ships`)
  console.log(`PASS: the volley stays on the star set (${checked} camera positions): every cow leaves the launcher, flies in one sweep and ends in an open hole, and the count reaches the whole round`)
}
