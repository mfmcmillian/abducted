// Where the player can end up (report: scene reloads, mobile movement boundaries, misplaced avatars):
// stranded at the pasture after a reload, through the dome's walk barrier, and the draw ceremony.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict'), ts = require('typescript')
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
const js = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
const slice = (source, from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a)
  assert.ok(a >= 0 && b > a, `slice ${from} .. ${to}`)
  return source.slice(a, b)
}
const Vector3 = { create: (x, y, z) => ({ x, y, z }) }
const FLOOR_Y = 10

// ---- a scene reload while flying: idle code, avatar still up at the pasture ----
const game = read('src/client/game.ts')
{
  const player = { position: { x: 96, y: FLOOR_Y + 90, z: 96 } }
  const moves = [], toasts = [], told = []
  let unlocked = 0, podReleased = 0
  const context = vm.createContext({
    Transform: { getOrNull: () => player }, engine: { PlayerEntity: 1 }, FLOOR_Y, ABOVE_DOME: 68, hubUi: { on: false },
    InputModifier: { has: () => true, deleteFrom: () => unlocked++ }, inputLocked: true,
    hud: { mode: 'playing', countdown: '3' }, releasePod: () => podReleased++, room: { send: (name, data) => told.push(name + ':' + data.on) },
    movePlayerTo: (to) => { moves.push(to); return Promise.resolve() },
    sceneToWorld: (v) => ({ x: v.x, y: v.y + FLOOR_Y, z: v.z }), Vector3,
    LANDING: { x: 92, y: 0, z: 76.5 }, CENTER: { x: 96, y: 0, z: 96 }, toast: (text) => toasts.push(text), t: (s) => s
  })
  vm.runInContext(js(slice(game, 'let clampWait = 0', 'function gameSystem(')), context)
  const step = (dt) => context.recoverStranded(dt)
  step(1); step(1)
  assert.equal(moves.length, 0, 'a moment of grace: the way down from a finished round is not a stranding')
  step(1.1)
  assert.equal(moves.length, 1, 'then the player is brought back to the dome')
  assert.equal(moves[0].newRelativePosition.y, FLOOR_Y + 0.2)
  assert.equal(moves[0].newRelativePosition.x, 92)
  assert.equal(unlocked, 1, 'with their controls back')
  assert.equal(context.inputLocked, false)
  assert.equal(context.hud.mode, 'hidden')
  assert.equal(podReleased, 1, 'and the pod open again')
  assert.equal(told.join(), 'carryPause:false', 'and the server told they are back, so a cow they carried up is on the clock again')
  assert.equal(toasts.length, 1, 'and told what happened')
  // in the dome nothing ever happens, and the timer starts from nothing each time they come down
  player.position.y = FLOOR_Y + 0.9
  for (let i = 0; i < 200; i++) step(1)
  assert.equal(moves.length, 1)
  // the scene's own trip down gets extra time before it counts as stranded
  vm.runInContext('strandedFor = -5', context)
  player.position.y = FLOOR_Y + 90
  for (let i = 0; i < 7; i++) step(1)
  assert.equal(moves.length, 1)
  step(1.1)
  assert.equal(moves.length, 2)
  // with the TV as the menu (ui.tsx hubUi) the opening has the screen and the player after a reload: they are brought
  // down all the same, but stay held, and there is nothing to tell them about a dome they will not see
  context.hubUi.on = true
  vm.runInContext('strandedFor = 0', context)
  for (let i = 0; i < 4; i++) step(1)
  assert.equal([moves.length, unlocked, toasts.length, podReleased].join(), '3,2,2,3', 'at the TV: moved a third time and the pod reopened, but no third unlocking and no third telling')
  context.hubUi.on = false
  assert.match(game, /if \(phase === 'idle'\) \{\s*recoverStranded\(dt\)\s*return\s*\}/, 'checked every frame no round is running')
  assert.match(game, /phase = 'idle'\s*phaseTime = 0\s*strandedFor = -5/)
  console.log('PASS: a player left at the pasture by a scene reload is returned to the dome with their controls')
}

// ---- the pasture: thick walls, and a way back for anyone who still gets through ----
{
  const depth = Number(game.match(/const WALL_DEPTH = ([\d.]+)/)[1])
  assert.ok(depth >= 4, 'pasture walls are thick enough that one long frame cannot cross them')
  assert.match(game, /HALF \+ WALL_DEPTH \/ 2\)/, 'their inner faces stay on the fence line')
  assert.match(game, /Math\.abs\(px - ARENA_CENTER\.x\) > limit \|\| Math\.abs\(pz - ARENA_CENTER\.z\) > limit/)
  assert.match(game, /px = Math\.max\(ARENA_CENTER\.x - HALF \+ 1\.5, Math\.min\(ARENA_CENTER\.x \+ HALF - 1\.5, px\)\)/)
}

// ---- the pasture: every pilot flies alone, so the other pilots' avatars are hidden up there ----
// The Explorer builds one trigger volume for an entity, and the first area component to claim it is the only one that
// works (unity-explorer: both AvatarModifierAreaHandlerSystem and CameraModeAreaHandlerSystem set up only an entity
// that has no SDKEntityTriggerAreaComponent yet). Both on one entity left the avatars showing (owner, 2026-12-09).
{
  // (soloArea is the ship's, below: with the TV as the menu nobody else's avatar is in the ship's shots either)
  const areas = [...game.matchAll(/(AvatarModifierArea|CameraModeArea)\.create\((\w+),/g)].map((m) => [m[1], m[2]]).filter(([, entity]) => entity !== 'soloArea')
  const hide = areas.filter(([kind]) => kind === 'AvatarModifierArea'), camera = areas.filter(([kind]) => kind === 'CameraModeArea')
  assert.equal(hide.length, 1, 'one area hides the avatars')
  assert.equal(camera.length, 1, 'one area sets the camera')
  assert.notEqual(hide[0][1], camera[0][1], 'and they are two entities: an entity with both hides nobody')
  for (const [, entity] of areas) assert.match(game, new RegExp(`const ${entity} = engine\\.addEntity\\(\\)\\s*Transform\\.create\\(${entity}, \\{ position: volumeAt \\}\\)`), `${entity} is its own entity over the pasture`)
  assert.match(game, /AvatarModifierArea\.create\(hideArea, \{\s*area: PASTURE_VOLUME,\s*modifiers: \[AvatarModifierType\.AMT_HIDE_AVATARS, AvatarModifierType\.AMT_HIDE_NAMETAGS, AvatarModifierType\.AMT_DISABLE_PASSPORTS\],\s*excludeIds: \[\]/, 'avatars, their name tags and their passports, nobody left out')
  assert.match(game, /const PASTURE_VOLUME = Vector3\.create\(190, 60, 190\)/, 'over the whole field, from under the grass to over the flying height')
  const others = fs.readdirSync('src/client').filter((f) => /\.tsx?$/.test(f)).map((f) => [f, fs.readFileSync('src/client/' + f, 'utf8')])
  for (const [file, text] of others) {
    const made = new Map()
    for (const m of text.matchAll(/(AvatarModifierArea|CameraModeArea)\.create\((\w+),/g)) made.set(m[2], (made.get(m[2]) || new Set()).add(m[1]))
    for (const [entity, kinds] of made) assert.equal(kinds.size, 1, `${file}: ${entity} carries one kind of area`)
  }
  // the ship: its own entity, under the pasture's volume and clear of it, and the player's own avatar is left in
  const solo = game.match(/const soloArea = engine\.addEntity\(\)\s*Transform\.create\(soloArea, \{ position: sceneToWorld\(Vector3\.create\(CENTER\.x, (\d+), CENTER\.z\)\) \}\)\s*AvatarModifierArea\.create\(soloArea, \{\s*area: Vector3\.create\((\d+), (\d+), (\d+)\),\s*modifiers: \[AvatarModifierType\.AMT_HIDE_AVATARS, AvatarModifierType\.AMT_HIDE_NAMETAGS, AvatarModifierType\.AMT_DISABLE_PASSPORTS\],\s*excludeIds: \[me\]/)
  assert.ok(solo, 'the ship has an area of its own, on its own entity, that leaves the player\'s own avatar in')
  const [at, wide, high, deep] = solo.slice(1).map(Number)
  const arenaY = Number(read('src/layout.ts').match(/export const ARENA_Y = (\d+)/)[1])
  assert.ok(at - high / 2 <= 0 && at + high / 2 >= 40, `it holds the deck and the dome over it (${at - high / 2} to ${at + high / 2} m)`)
  assert.ok(at + high / 2 < arenaY + 14 - 30, 'and ends under the pasture\'s, where everybody is hidden, the player too')
  assert.ok(wide <= 192 && deep <= 192 && wide >= 120 && deep >= 120, 'across the ship, inside the scene')
  console.log('PASS: the pasture hides other pilots and sets the camera with two areas on two entities, the ship hides everybody but the player with a third, and no entity in the scene carries both kinds')
}

// ---- the dome: nobody stays past the walk barrier or outside the glass ----
{
  const plaza = read('src/client/plaza.ts')
  const thick = Number(plaza.match(/const THICK = ([\d.]+)/)[1])
  assert.ok(thick >= 2, 'the barrier is a block, not a sheet')
  const CENTER = { x: 96, y: 0, z: 96 }, DOME_RADIUS = 30, RADIUS = 26, HEIGHT = 8
  const step = (Math.PI * 2) / 56
  const boardAngle = 2.1
  const player = { position: { x: 96, y: FLOOR_Y, z: 96 } }
  const hud = { mode: 'hidden' }, zoomUi = { active: false }
  const moves = []
  let system
  const context = vm.createContext({
    engine: { addSystem: (f) => (system = f), PlayerEntity: 1 }, Transform: { getOrNull: () => player }, hud, zoomUi,
    FLOOR_Y, HEIGHT, CENTER, DOME_RADIUS, RADIUS, step, boardAngle, Vector3, Math,
    movePlayerTo: (to) => { moves.push(to.newRelativePosition); return Promise.resolve() }
  })
  vm.runInContext(js(slice(plaza, '  let wait = 0\n  engine.addSystem((dt) => {\n    wait -= dt\n    if (wait > 0 || hud.mode', "  // the bay's side walls")), context)
  const at = (r, angle, y = FLOOR_Y) => { player.position = { x: CENTER.x + Math.sin(angle) * r, y, z: CENTER.z + Math.cos(angle) * r } }
  const radius = (p) => Math.hypot(p.x - CENTER.x, p.z - CENTER.z)
  const away = boardAngle + Math.PI // the far side from the leaderboard
  at(20, away); system(2)
  at(25.6, away); system(2)
  assert.equal(moves.length, 0, 'walking up to the barrier is fine')
  at(28, away); system(2)
  assert.equal(moves.length, 1, 'past it: walked back')
  assert.ok(radius(moves[0]) < RADIUS - 1 && radius(moves[0]) > RADIUS - 3, 'to just inside the barrier')
  assert.ok(Math.abs(Math.atan2(moves[0].x - CENTER.x, moves[0].z - CENTER.z) - Math.atan2(player.position.x - CENTER.x, player.position.z - CENTER.z)) < 1e-9, 'on the same bearing')
  assert.equal(moves[0].y, FLOOR_Y + 0.2)
  system(0.2); system(0.2)
  assert.equal(moves.length, 1, 'once, not every frame')
  at(40, away); system(2)
  assert.equal(moves.length, 2, 'outside the glass altogether: back in')
  // the leaderboard bay is open to the glass, so standing in it is allowed
  at(29.5, boardAngle); system(2)
  assert.equal(moves.length, 2, 'the bay in front of the leaderboard reaches the glass')
  at(31.5, boardAngle); system(2)
  assert.equal(moves.length, 3, 'but not through it')
  // never while something else owns the player
  at(28, away)
  hud.mode = 'playing'; system(2)
  hud.mode = 'hidden'; zoomUi.active = true; system(2)
  zoomUi.active = false
  at(28, away, FLOOR_Y + 90); system(2)
  assert.equal(moves.length, 3, 'not in a round, on the trip to Earth, or up at the pasture')
  console.log('PASS: the dome and the pasture keep the player inside, on any frame rate')
}

// ---- the draw ceremony no longer builds a second, floating copy of the winner ----
{
  const upgrade = read('src/client/upgradeClient.ts')
  assert.ok(!/AvatarShape/.test(upgrade), 'no cloned avatar')
  assert.ok(!/Transform\.getMutable\(actor\)/.test(upgrade), 'and nothing is lifted off the floor')
  assert.match(upgrade, /function winnerSpot\(address: string\): Vector3 \{[\s\S]*?if \(!position\) return PLATFORM[\s\S]*?if \(p\.y > 30 \|\| p\.y < -1\) return PLATFORM/, 'the beam finds the real winner, or the platform when they are not in the dome')
  // and its camera stays in the room, wherever in the dome the winner is standing
  {
    const CENTER = { x: 96, y: 0, z: 96 }, DOME_RADIUS = 30
    const context = vm.createContext({ CENTER, DOME_RADIUS, Vector3, Math })
    vm.runInContext(js(slice(upgrade, 'function ceremonyCamera(', 'function winnerSpot(')), context)
    for (let r = 0; r <= 29; r += 1) for (let k = 0; k < 24; k++) {
      const angle = (k / 24) * Math.PI * 2
      const look = { x: CENTER.x + Math.sin(angle) * r, y: 2.5, z: CENTER.z + Math.cos(angle) * r }
      let last
      for (let t = 0; t <= 12; t += 1 / 30) {
        const cam = context.ceremonyCamera(look, t)
        assert.ok(Math.hypot(cam.x - CENTER.x, cam.z - CENTER.z) <= DOME_RADIUS - 2.4, `winner ${r} m out: the camera stays inside the glass`)
        if (r <= 26) assert.ok(Math.hypot(cam.x - look.x, cam.z - look.z) > 5.9, 'at its full six metres from anyone inside the walk barrier')
        if (last) assert.ok(Math.hypot(cam.x - last.x, cam.z - last.z) < 0.1, 'in one smooth arc')
        last = cam
      }
    }
  }
  // the Earth zoom double starts on the deck, not at whatever height the client reports
  assert.match(read('src/client/earthZoom.ts'), /const feet = Vector3\.create\(P\.x, P\.y < 1\.3 \? 0 : P\.y, P\.z\)\s*const double = spawnDouble\(ROOT, feet,/)
  // the trip to Earth starts from the deck only: not from the pasture (the planet passes under it), a round, its
  // results, the pod, the opening, a tour or another camera's shot
  {
    const zoomSource = read('src/client/earthZoom.ts')
    const world = { zoom: null, zoomUi: { active: false }, startUi: { open: false }, hud: { mode: 'hidden' }, pod: false, shot: undefined, y: 0.9 }
    const context = vm.createContext({
      zoomUi: world.zoomUi, startUi: world.startUi, hud: world.hud, podBusy: () => world.pod,
      engine: { CameraEntity: 'camera', PlayerEntity: 'player' },
      MainCamera: { getOrNull: () => ({ virtualCameraEntity: world.shot }) },
      Transform: { getOrNull: () => (world.y === null ? null : { position: { x: 96, y: world.y + FLOOR_Y, z: 96 } }) },
      toScene: (p) => ({ x: p.x, y: p.y - FLOOR_Y, z: p.z })
    })
    vm.runInContext('let zoom = null\n' + js(slice(zoomSource, 'const DECK_CEILING', 'let clickable')) + '\nthis.setZoom = (z) => { zoom = z }', context)
    const can = (change) => {
      const before = { mode: world.hud.mode, active: world.zoomUi.active, open: world.startUi.open, pod: world.pod, shot: world.shot, y: world.y }
      change()
      const answer = context.canZoom()
      world.hud.mode = before.mode; world.zoomUi.active = before.active; world.startUi.open = before.open; world.pod = before.pod; world.shot = before.shot; world.y = before.y
      context.setZoom(null)
      return answer
    }
    assert.equal(can(() => {}), true, 'standing on the deck with nothing else going on: the Earth can be clicked')
    for (const mode of ['practice', 'countdown', 'playing', 'finalizing', 'results']) assert.equal(can(() => { world.hud.mode = mode; world.y = 99 }), false, `not in a round (${mode})`)
    assert.equal(can(() => { world.hud.mode = 'results' }), false, 'not from the results, wherever the client says the pilot is')
    assert.equal(can(() => { world.y = 99 }), false, 'not from up at the pasture, round or no round')
    assert.equal(can(() => { world.pod = true }), false, 'not while the pod is sealed, charging or away')
    assert.equal(can(() => { world.zoomUi.active = true }), false, 'not during the ship tour')
    assert.equal(can(() => { world.startUi.open = true }), false, 'not during the opening')
    assert.equal(can(() => { world.shot = 7 }), false, 'not while another camera has the view')
    assert.equal(can(() => { context.setZoom({}) }), false, 'not twice')
    assert.equal(can(() => { world.y = null }), false, 'not before the player is known')
    assert.match(zoomSource, /function startZoom\(\) \{\s*if \(!canZoom\(\)\) return/, 'the click asks')
    assert.match(zoomSource, /const open = canZoom\(\)\s*if \(open !== clickable\) \{\s*clickable = open\s*MeshCollider\.setSphere\(clickTarget, open \? ColliderLayer\.CL_POINTER : ColliderLayer\.CL_NONE\)/, 'and the planet cannot be clicked, or offer the trip, while it cannot start')
  }
  // a carried cow is hidden in a round and above the dome, so it cannot block the view (tests/carry-into-pod.cjs runs it)
  assert.match(read('src/client/cargo.ts'), /function carriedVisibilitySystem/)
  console.log('PASS: ceremony beam on the real winner, zoom double on the deck, the trip to Earth from the deck only, carried cow hidden in a round')
}
