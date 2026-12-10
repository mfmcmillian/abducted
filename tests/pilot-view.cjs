// What the pilot is shown, in the two places their own eyes showed them the wrong thing:
//  - boarding: the pod's doorway faces the dome centre, so the player's camera sat behind the back of
//    the pod for the whole seal, count and charge. It is filmed from the deck, in through the doorway.
//  - flying: looking down, the pilot's own saucer filled the picture. It is never between the eye and
//    the ring they aim with.
// Numbers only (src/client/pilotView.ts), plus the wiring in pod.ts and game.ts read as text: nothing
// here has seen the explorer draw it.
const fs = require('fs'), assert = require('node:assert/strict')
const { sandbox } = require('./lib/load.cjs')

const Vector3 = { create: (x, y, z) => ({ x, y, z }) }
const { load } = sandbox({ Math })
const modules = { '@dcl/sdk/math': { Vector3 }, '../layout': 'src/layout.ts' }
const layout = load('src/layout.ts', modules)
const view = load('src/client/pilotView.ts', modules)
const { GAME } = load('src/shared/gameConfig.ts', modules)
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const pod = read('src/client/pod.ts'), game = read('src/client/game.ts')
const number = (text, re) => +text.match(re)[1]
const deg = (rad) => (rad * 180) / Math.PI

// ---- boarding ----
{
  const { CENTER, LAUNCH_PAD, DOME_RADIUS } = layout
  const POD_SCALE = number(pod, /const POD_SCALE = ([\d.]+)/)
  const CHARGE = number(pod, /export const POD_CHARGE_SECONDS = ([\d.]+)/)
  // the model fit, from pod.ts: 1.08 wide, the doorway 0.54 wide and cut up to y 0.5 over a floor at -0.623
  const hull = 0.54 * POD_SCALE, door = 0.27 * POD_SCALE, lintel = (0.5 + 0.623) * POD_SCALE
  const len = Math.hypot(CENTER.x - LAUNCH_PAD.x, CENTER.z - LAUNCH_PAD.z)
  const ux = (CENTER.x - LAUNCH_PAD.x) / len, uz = (CENTER.z - LAUNCH_PAD.z) / len
  /** camera in the pod's own terms: metres out of the doorway, metres across it, metres up */
  const local = (p) => ({ out: (p.x - LAUNCH_PAD.x) * ux + (p.z - LAUNCH_PAD.z) * uz, across: -(p.x - LAUNCH_PAD.x) * uz + (p.z - LAUNCH_PAD.z) * ux, up: p.y })
  const PILOT = 1.8 // metres tall, standing in the middle of the pod
  const HALF_PICTURE = 25 // degrees up or down from the middle of the picture: narrower than the explorer's
  const frames = Math.round(CHARGE * 30)
  let last = null, firstSize = 0, lastSize = 0
  for (let i = 0; i <= frames; i++) {
    const k = i / frames
    const { camera, look } = view.boardingShot(k)
    const c = local(camera), at = `${(k * CHARGE).toFixed(2)} s into the charge`
    assert.ok(c.out > hull + 1.5, `${at}: the camera is out on the deck in front of the doorway, not in the hull`)
    assert.ok(Math.hypot(camera.x - CENTER.x, camera.z - CENTER.z) < DOME_RADIUS - 3, `${at}: and inside the dome`)
    assert.ok(camera.y > 1.5 && camera.y < 4, `${at}: at about head height`)
    assert.ok(Math.abs(look.x - LAUNCH_PAD.x) < 1e-9 && Math.abs(look.z - LAUNCH_PAD.z) < 1e-9, `${at}: it looks at the pilot`)
    // the pilot's shoulders are seen through the doorway, not through the hull beside it
    const sill = Math.sqrt(hull * hull - door * door) // how far out the doorway's edges are
    for (const shoulder of [-0.35, 0.35]) {
      const crossing = shoulder + (c.across - shoulder) * (sill / c.out)
      assert.ok(Math.abs(crossing) < door - 0.3, `${at}: the line of sight to the pilot passes ${crossing.toFixed(2)} m off the doorway's middle, inside its ${door.toFixed(2)} m half width`)
    }
    assert.ok(camera.y < lintel, `${at}: and under the top of the doorway`)
    // head and feet are both in the picture
    const ground = Math.hypot(c.out, c.across)
    const pitch = Math.atan2(look.y - camera.y, ground)
    const head = Math.atan2(PILOT - camera.y, ground), feet = Math.atan2(0 - camera.y, ground)
    assert.ok(deg(Math.abs(head - pitch)) < HALF_PICTURE && deg(Math.abs(feet - pitch)) < HALF_PICTURE, `${at}: the pilot is in the picture head to foot`)
    const size = deg(head - feet)
    if (i === 0) firstSize = size
    lastSize = size
    if (last) assert.ok(Math.hypot(camera.x - last.x, camera.y - last.y, camera.z - last.z) < 0.12, `${at}: the camera glides, it does not jump`)
    last = camera
  }
  assert.ok(firstSize < 10 && lastSize >= 15, `it opens on the doorway (the pilot ${firstSize.toFixed(1)} degrees tall) and closes in on the pilot (${lastSize.toFixed(1)} degrees, a quarter of the picture)`)
  const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)))
  same(view.boardingShot(-3), view.boardingShot(0))
  same(view.boardingShot(7), view.boardingShot(1))

  // the pod films itself from the seal to the flash, and never with a camera or a screen something else has
  assert.match(pod, /VirtualCamera\.create\(shotCamera, \{ defaultTransition: \{ transitionMode: VirtualCamera\.Transition\.Time\(0\) \} \}\)/, 'a cut, not a glide through the ship from wherever the player was standing')
  assert.match(pod, /function startShot\(\) \{\s*if \(shotOn \|\| zoomUi\.active \|\| MainCamera\.getOrNull\(engine\.CameraEntity\)\?\.virtualCameraEntity\) return/, 'the shot never takes a camera something else has')
  assert.match(pod, /export function sealPod\(\) \{\s*if \(pod\.state !== 'open'\) return\s*pod\.state = 'charging'\s*pod\.t = 0\s*startShot\(\)/, 'it starts as the pod seals')
  assert.match(pod, /const \{ camera, look \} = boardingShot\(pod\.t \/ POD_CHARGE_SECONDS\)/, 'and runs for the length of the charge')
  assert.match(pod, /zoomUi\.white = 1\s*endShot\(\)/, 'it ends under the white flash')
  assert.match(pod, /export function releasePod\(announce = true\) \{\s*endShot\(\)/, 'and whenever the pod is let go, whatever happened in between')
  assert.match(pod, /function endShot\(\) \{\s*if \(!shotOn\) return\s*shotOn = false[^}]*virtualCameraEntity === shotCamera\) MainCamera\.createOrReplace\(engine\.CameraEntity, \{ virtualCameraEntity: undefined \}\)\s*zoomUi\.active = false\s*zoomUi\.hint = ''/, 'it gives back the camera only if it is still its own, and the screen')
  assert.match(pod, /if \(MainCamera\.getOrNull\(engine\.CameraEntity\)\?\.virtualCameraEntity !== shotCamera\) endShot\(\)\s*else aimShot\(\)/, 'losing the camera ends it')
  assert.ok(!/TextShape|Billboard/.test(pod + read('src/client/pilotView.ts')), 'with nothing written in the air')
  // the pilot stands in the middle of the pod facing out of the doorway, however they got in
  assert.match(game, /function standInPod\(\) \{\s*const out = sceneToWorld\(Vector3\.create\(CENTER\.x, 1\.6, CENTER\.z\)\)\s*void movePlayerTo\(\{ newRelativePosition: sceneToWorld\(Vector3\.create\(LAUNCH_PAD\.x, 0\.3, LAUNCH_PAD\.z\)\), cameraTarget: out, avatarTarget: out \}\)/, 'the pilot faces the camera')
  assert.match(game, /createPod\(\(\) => \{[^}]*setInputLocked\(true\)\s*standInPod\(\)\s*sealPod\(\)/, 'walking in')
  assert.match(game, /const board = \(\) => \{[^}]*setInputLocked\(true\)\s*standInPod\(\)\s*sealPod\(\)/, 'and PLAY on the dock or a first flight')
}
console.log('PASS: the pod is filmed from the deck, in through the doorway, with the pilot in the picture head to foot from the seal to the flash')

// ---- flying ----
{
  const { SAUCER_CLEAR, SAUCER_WHOLE, saucerShown } = view
  assert.equal(saucerShown(0), 0)
  assert.equal(saucerShown(SAUCER_CLEAR), 0)
  assert.equal(saucerShown(SAUCER_WHOLE), 1)
  assert.equal(saucerShown(GAME.maxRange), 1)
  for (let d = 0; d < GAME.maxRange; d += 0.05) assert.ok(saucerShown(d + 0.05) >= saucerShown(d), 'it only ever grows with distance')
  assert.ok(SAUCER_WHOLE <= GAME.maxRange / 3, 'and is whole over most of the beam\'s reach: the saucer is still what flies over the pasture')

  // the saucer as game.ts draws it: models/ufo.glb, origin at the hull bottom, at the top of the beam
  const glb = fs.readFileSync('models/ufo.glb')
  const gltf = JSON.parse(glb.slice(20, 20 + glb.readUInt32LE(12)).toString())
  const box = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION]
  assert.ok(Math.abs(box.min[1]) < 0.01, 'the model\'s origin is the hull bottom')
  const SCALE = number(game, /const SAUCER_SCALE = ([\d.]+)/)
  const radius = Math.max(box.max[0], box.max[2], -box.min[0], -box.min[2]) * SCALE, tall = box.max[1] * SCALE
  const bottom = layout.ARENA_FLY_HEIGHT - number(game, /const BEAM_TOP = FLY_Y - ([\d.]+)/) // above the grass
  assert.match(game, /const hull = SAUCER_SCALE \* saucerShown\(Math\.sqrt\(\(x - px\) \*\* 2 \+ \(z - pz\) \*\* 2\)\)\s*ship\.scale = Vector3\.create\(hull, hull, hull\)/, 'drawn by how far it is from the pilot')
  assert.match(game, /drawBeam\(aim, px, pz\)/)

  /** Does the saucer, `d` along the ground from the pilot and drawn at `shown`, hide the point of grass at (gx, gz)? As a cylinder: no credit for its dome. */
  const hides = (eye, d, shown, gx, gz) => {
    if (shown <= 0) return false
    for (let i = 0; i <= 20; i++) {
      const h = bottom + (tall * shown * i) / 20
      if (h >= eye) break
      const k = 1 - h / eye // the sight line from (0, eye, 0) to the grass, at height h
      if (Math.hypot(gx * k - d, gz * k) <= radius * shown) return true
    }
    return false
  }
  // the pilot's eye: standing on the flying deck, for any avatar
  for (const eye of [layout.ARENA_FLY_HEIGHT + 1.4, layout.ARENA_FLY_HEIGHT + 1.75, layout.ARENA_FLY_HEIGHT + 2]) {
    assert.ok(hides(eye, 0, 1, 0, 0) && hides(eye, 2, 1, 2, 0), 'a whole saucer under the pilot did hide what they aimed at: this is what was wrong')
    for (let d = 0; d <= GAME.maxRange; d += 0.25) {
      const shown = saucerShown(d)
      // the ring on the grass, tapped or held all the way, and its middle
      for (const ring of [0, GAME.beamRadius, GAME.beamRadiusWide, GAME.beamRadiusWide * 1.3]) {
        for (let a = 0; a < 16; a++) {
          const gx = d + Math.cos((a / 16) * Math.PI * 2) * ring, gz = Math.sin((a / 16) * Math.PI * 2) * ring
          assert.ok(!hides(eye, d, shown, gx, gz), `aimed ${d} m away, the saucer hides part of the ${ring} m ring from an eye ${eye} m up`)
        }
      }
      // and while it is less than whole it is well above the ring in the picture, not beside it
      if (shown > 0 && d <= SAUCER_WHOLE) {
        const apart = deg(Math.atan2(eye, d) - Math.atan2(eye - bottom, d - radius * shown))
        assert.ok(apart >= 25, `aimed ${d} m away the hull's near edge is ${apart.toFixed(0)} degrees above the middle of the ring`)
      }
    }
  }
}
console.log('PASS: looking down, the saucer is never between the pilot and the ring they aim with; over the rest of the beam\'s reach it is drawn whole')
