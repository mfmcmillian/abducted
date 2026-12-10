// The opening (the paper and HOW TO PLAY, src/client/startScreen.tsx, with the ship's arrival beam,
// src/client/arrival.ts), story mode's client side (src/client/story.ts) and the tapes by the door
// (src/client/radio.ts, src/client/tapeDeck.tsx) running against stubs: the real ui.tsx, the real copy,
// chapters and tapes, a fake engine.
// Used by tests/start-screen.cjs, tests/how-to-play.cjs, tests/opener.cjs, tests/hud-chrome.cjs, tests/tapes.cjs, tests/standing.cjs,
// tests/ship.cjs, tests/tv-menu.cjs and tools/gazette-preview.cjs.
const { sandbox } = require('./load.cjs')

/**
 * `opts.opener: true` starts where the scene does, at the start screen of the opening (src/shared/opener.ts);
 * without it the scene starts at the paper, with no menu behind it, which is where the tests of the paper and
 * everything after it begin. The house (ui.houseUi) is not there unless a test puts one in.
 * `opts.beam: false` leaves the ship's arrival beam out, for what the screens do if it never comes.
 * `opts.hub: true` is how the scene runs (src/index.ts TV_MENU): the TV is the game's menu, nobody is set down on the
 * ship and there is no arrival beam. Without it everything here is the game as it was when the ship was walked.
 */
function scene(canvas, opts = {}) {
  const systems = [], pressed = new Set(), ducks = [], sounds = [], beam = [], said = [], tapes = []
  // the World: how far everyone's feeding has got, and who is told when it gets further (client/cosmos.ts)
  const world = { tier: 0, told: () => {}, tour: false }
  const pointer = { locked: true }
  const parts = new Map()
  const part = (e) => { if (!parts.has(e)) parts.set(e, {}); return parts.get(e) }
  let entities = 0
  const player = { name: 'Test Pilot' }
  let modifier = null, renderer = null
  const element = (type, props, ...children) => {
    const kids = children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false)
    return typeof type === 'function' ? type({ ...(props || {}), children: kids }) : { type, props: props || {}, children: kids }
  }
  const color = (r, g, b, a) => ({ r, g, b, a })
  const box = sandbox()
  const modules = {
    '@dcl/sdk/ecs': {
      engine: { PlayerEntity: 'player', RootEntity: 'root', CameraEntity: 'camera', addSystem: (f) => systems.push(f), addEntity: () => 'entity' + ++entities },
      Transform: { create: (e, v) => Object.assign(part(e), v), getMutable: part, getOrNull: (e) => (e === 'player' ? {} : parts.get(e) || null) },
      LightSource: { create() {}, getMutable: () => ({}), Type: { Point: (v) => v } },
      // `tapes` is what the recorder is given to play; the last of them is running while its `playing` is true
      AudioSource: { createOrReplace: (e, v) => { part(e).audio = v; tapes.push(v) }, has: (e) => !!parts.get(e)?.audio, getMutable: (e) => part(e).audio },
      GltfContainer: { create: (e, v) => { part(e).model = v.src } },
      MeshCollider: { setBox() {} },
      ColliderLayer: { CL_PHYSICS: 1, CL_POINTER: 2 },
      PointerEvents: { createOrReplace: (e, v) => { part(e).pointer = v.pointerEvents } },
      Material: { setPbrMaterial() {} },
      MaterialTransparencyMode: { MTM_ALPHA_BLEND: 2 },
      MeshRenderer: { setCylinder() {}, setBox() {} },
      // 'click' is a click on the bench the tapes are on: nothing else here is clicked in the world
      InputAction: { IA_PRIMARY: 'E', IA_SECONDARY: 'F', IA_POINTER: 'click', IA_ACTION_3: '1', IA_ACTION_4: '2', IA_FORWARD: 'W', IA_BACKWARD: 'S', IA_LEFT: 'A', IA_RIGHT: 'D' },
      // `pointer` is what the scene last asked of the pointer: false when it asked for it to be let go
      PointerLock: { createOrReplace: (_e, v) => { pointer.locked = v.isPointerLocked } },
      PointerEventType: { PET_DOWN: 'down' },
      inputSystem: { isTriggered: (action) => pressed.has(action) },
      InputModifier: { has: () => !!modifier, createOrReplace: (_e, v) => { modifier = v }, deleteFrom: () => { modifier = null }, Mode: { Standard: (v) => v } },
      UiCanvasInformation: { getOrNull: () => ({ width: canvas.w, height: canvas.h, interactableArea: { left: 0, right: 0, top: 0, bottom: 0 } }) }
    },
    '@dcl/sdk/math': { Color4: { create: color, fromHexString: (hex) => ({ hex }), White: () => color(1, 1, 1, 1) }, Color3: { create: (r, g, b) => ({ r, g, b }) }, Vector3: { create: (x, y, z) => ({ x, y, z }), One: () => ({ x: 1, y: 1, z: 1 }), Zero: () => ({ x: 0, y: 0, z: 0 }) }, Quaternion: { fromEulerDegrees: (x, y, z) => ({ x, y, z }), multiply: (a, b) => ({ a, b }) } },
    '@dcl/sdk/players': { getPlayer: () => player },
    '@dcl/sdk/react-ecs': { default: { createElement: element }, Label: 'Label', UiEntity: 'UiEntity', Button: 'Button', ReactEcsRenderer: { setUiRenderer: (f) => { renderer = f } } },
    './i18n': { t: (text, ...args) => args.reduce((out, a, i) => out.split(`{${i}}`).join(String(a)), text), onLanguage() {} },
    './cosmos': { cosmosMass: () => ui.kudosHud.mass, cosmosTier: () => world.tier, onCosmosTier: (f) => { world.told = f } },
    './tour': { tourRunning: () => world.tour },
    './missingTime': 'src/client/missingTime.ts',
    './tapeDeck': 'src/client/tapeDeck.tsx',
    '../shared/tapes': 'src/shared/tapes.ts',
    './music': { duckMusic: (v) => ducks.push(v), musicLevel: () => 1, setMusicLevel() {} },
    // `sounds` is what the screens play; `beam` is what the arrival plays where the player lands (the beam, then the
    // hatch sealing under them); `said` is the
    // opening's one stoppable voice (the street's birdsong, then the narrator), a null where it was cut off
    './sfx': { playGlobal: (src) => sounds.push(src), playAt: (src) => beam.push(src), narrate: (src) => said.push(src), attachLoop: () => () => {}, SFX: { tapePlay: 'tape-play', tapeStop: 'tape-stop', tapeShelf: 'tape-shelf', uiClick: 'click', ringChime: 'chime', ufoArrive: 'ship', lift: 'lift', podSeal: 'seal', beamHum: 'hum', openerSlide: 'slide', openerStamp: 'stamp', openerPaper: 'paper', openerMorning: 'morning' } },
    './fx': { burstImpact() {}, puffTrail() {} },
    './root': { ROOT: 'root' },
    '../layout': { CENTER: { x: 0, z: 0 }, SPAWN: { x: 0, z: 0 }, DOME_WALL: 20, DOME_CAP: 10 },
    './drag': { dragOffsetPx: () => ({ dx: 0, dy: 0 }), startDrag() {} },
    './tutorialEnding': 'src/client/tutorialEnding.ts',
    './radioScript': 'src/client/radioScript.ts',
    './ui': 'src/client/ui.tsx',
    // gazette.ts asks for './story' and means the shared rules; nothing loaded here asks for the client's
    './story': 'src/shared/story.ts',
    '../shared/story': 'src/shared/story.ts',
    '../shared/gazette': 'src/shared/gazette.ts',
    '../shared/howToPlay': 'src/shared/howToPlay.ts',
    '../shared/opener': 'src/shared/opener.ts',
    '../shared/objective': 'src/shared/objective.ts',
    '../shared/standing': 'src/shared/standing.ts',
    '../shared/ship': 'src/shared/ship.ts', '../shared/suits': 'src/shared/suits.ts', '../shared/crewCast': 'src/shared/crewCast.ts',
    './crew': 'src/shared/crew.ts',
    './gameConfig': 'src/shared/gameConfig.ts',
    '../shared/cosmos': 'src/shared/cosmos.ts',
    '../shared/batSignals': 'src/shared/batSignals.ts',
    '../shared/crew': 'src/shared/crew.ts',
    '../shared/gameConfig': 'src/shared/gameConfig.ts'
  }
  const ui = box.load('src/client/ui.tsx', modules)
  const start = box.load('src/client/startScreen.tsx', modules)
  const story = box.load('src/client/story.ts', modules)
  const arrival = box.load('src/client/arrival.ts', modules)
  const deck = box.load('src/client/tapeDeck.tsx', modules)
  const radio = box.load('src/client/radio.ts', modules)
  // the order src/index.ts sets them up in
  if (opts.hub) ui.hubUi.on = true
  ui.initUi(start.StartScreen, deck.TapeLayer)
  start.initStartScreen(opts.opener === true)
  story.initStory()
  if (opts.beam !== false && !opts.hub) arrival.createArrivalBeam()
  radio.createRadio()
  const tick = (dt) => systems.forEach((f) => f(dt))
  const s = {
    ui, start, deck, radio, pressed, ducks, sounds, beam, said, tapes, world, parts, player, pointer, tick,
    /** everyone's feeding reaches `tier`; `first` is the first word of it on arriving, which is not news */
    fed: (tier, first = false) => { world.tier = tier; world.told(tier, first) },
    /** let time pass in small steps until `test` holds; throws if it has not after `most` seconds */
    until: (test, most = 20, what = 'what the test was waiting for') => {
      for (let t = 0; !test(); t += 0.05) {
        if (t > most) throw new Error(`${most} seconds passed without ${what}`)
        tick(0.05)
      }
    },
    locked: () => !!modifier,
    /** something else (a round, a cinematic) takes or drops the player's controls */
    lock: () => { modifier = {} },
    unlock: () => { modifier = null },
    /** the server says where this player's story stands */
    story: (chapter, n = 0) => story.syncStory(chapter, n),
    press: (key) => { pressed.add(key); tick(0.016); pressed.clear() },
    /** answer the paper on arrival and be taken: time passes until the ship's beam has the player */
    answer: () => {
      tick(0.5); s.press('E')
      s.until(() => !ui.startUi.open, 5, 'the paper handing over to the beam')
    },
    /** the whole opening: the paper, being taken, the beam, HOW TO PLAY when it follows, and standing free on the deck */
    arrive: () => {
      s.answer()
      s.until(() => !ui.startUi.arriving || ui.startUi.open, 8, 'the beam setting the player down')
      if (ui.startUi.open) { tick(0.5); s.press('E') }
      tick(0.2); tick(0.4)
      s.until(() => !modifier && !ui.zoomUi.active && ui.zoomUi.white <= 0, 8, 'the player standing free on the deck')
      tick(1.5) // the beam goes back up
    },
    /** open HOW TO PLAY from the dock */
    guide: () => ui.startUi.onGuide(),
    /** open the paper from the dock */
    open: (ending) => ui.storyHud.onRead(ending),
    page: () => start.StartScreen(),
    everything: () => renderer()
  }
  return s
}

/** Fills the dock with the numbers of a player in the middle of a busy evening: kudos, cargo, a daily target, claims, a draw. */
function busy(s) {
  const k = s.ui.kudosHud
  Object.assign(k, { synced: true, kudos: 1240, earned: 2600, today: 6, cargo: 5, rare: 1, launched: 3, nextHoleIn: 74, floating: 9, mass: 412, toNext: 38 })
  k.day = { target: 120, fed: 77, done: false, streak: 3, bonus: 40, resetIn: 7200, crew: [] }
  k.claims = [{ id: 'suit-green', name: 'Green Alien Suit', cost: 1000, state: 'open', needs: 'Needs the blue suit' }, { id: 'suit-red', name: 'Red Alien Suit', cost: 5000, state: 'open', needs: 'Needs the blue and green suits' }]
  Object.assign(s.ui.upgradeHud, { received: true, active: true, next: 143, rewardCount: 2, roster: [{ address: '0x1', name: 'Night Shift Ned' }, { address: '0x2', name: 'Bess' }, { address: '0x3', name: 'Dot' }, { address: '0x4', name: 'Ray' }], lastWinner: '0x2', lastWinnerName: 'Bess' })
}

/**
 * A week on the leaderboard for the results screen: ten made-up pilots, and this player `place`th of
 * `pilots` (0: no round on the board). In the ten, the player's row carries their own name.
 */
function week(s, place = 4, pilots = 23) {
  const names = ['Pearl', 'Old Clem', 'Wanda', 'Marge', 'Bess', 'Dot', 'Ray', 'Hank', 'Lou', 'Earl']
  const scores = [61200, 56730, 52260, 47850, 43100, 38400, 33950, 29500, 24800, 20150]
  const entries = names.map((name, i) => ({ name, score: scores[i], cows: 118 - i * 7, rank: Math.max(0, 5 - i) }))
  const inTen = place >= 1 && place <= 10
  if (inTen) entries[place - 1].name = s.player.name
  const ahead = place <= 1 ? null : place <= 11 ? entries[place - 2] : { name: 'Hazel', score: 10400 }
  Object.assign(s.ui.hud.week, { entries, champion: 'Gus', championScore: 58800, place, pilots, best: inTen ? scores[place - 1] : place > 10 ? 9800 : 0, ahead: ahead ? ahead.name : '', aheadScore: ahead ? ahead.score : 0, known: true, waiting: false })
  return s.ui.hud.week
}

/** Every label's text, without the <b> and <i> the page is set in. */
const labels = (node) => (!node || !node.type ? [] : [...(node.type === 'Label' ? [String(node.props.value).replace(/<\/?[bi]>/g, '')] : []), ...node.children.flatMap(labels)])
const find = (node, test) => (!node || !node.type ? [] : [...(test(node) ? [node] : []), ...node.children.flatMap((c) => find(c, test))])
/** The button carrying this label, or undefined. Its props.onMouseDown is undefined when it is drawn dead. */
const button = (node, label) => find(node, (n) => 'onMouseDown' in n.props && labels(n).includes(label))[0]

// ---- does a sheet fit? ---------------------------------------------------------------------------
// Lays a tree out the way flexbox would with the sizes the code gives, and reports any box that holds
// more than its own height or width, and any label that holds more text than its box by a plain estimate
// (half an em a character, 0.68 em in capitals, 8% more in bold). That proves the arithmetic of a
// sheet, not the client's font: the real thing has to be looked at in the Explorer.
const sides = (v) => (typeof v === 'number' ? { top: v, bottom: v, left: v, right: v } : { top: +v?.top || 0, bottom: +v?.bottom || 0, left: +v?.left || 0, right: +v?.right || 0 })
function measure(node, path, problems) {
  const tr = node.props.uiTransform || {}
  const pad = sides(tr.padding), border = sides(tr.borderWidth)
  if (node.type === 'Label' && typeof tr.width === 'number') {
    const raw = String(node.props.value), text = raw.replace(/<\/?[bi]>/g, ''), size = node.props.fontSize
    const em = (text === text.toUpperCase() && /[A-Z]/.test(text) ? 0.68 : 0.5) * (raw.startsWith('<b>') ? 1.08 : 1)
    const room = Math.max(1, Math.floor(tr.height / (size * 1.15) + 0.01)) * Math.floor(tr.width / (size * em))
    if (text.length > room) problems.push(`${path}: ${text.length} characters in room for ${room}`)
  }
  const kids = node.children.filter((c) => c && c.type).map((c, i) => {
    const size = measure(c, `${path}/${c.type === 'Label' ? JSON.stringify(String(c.props.value).slice(0, 24)) : i}`, problems)
    const m = sides(c.props.uiTransform?.margin)
    return { w: size.w + m.left + m.right, h: size.h + m.top + m.bottom }
  })
  const row = tr.flexDirection !== 'column'
  const along = (key) => kids.reduce((sum, k) => sum + k[key], 0)
  const across = (key) => kids.reduce((max, k) => Math.max(max, k[key]), 0)
  const need = {
    w: (row ? along('w') : across('w')) + pad.left + pad.right + border.left + border.right,
    h: (row ? across('h') : along('h')) + pad.top + pad.bottom + border.top + border.bottom
  }
  for (const key of ['w', 'h']) {
    // a box that scrolls is given less height than it holds on purpose
    if (key === 'h' && tr.overflow === 'scroll') continue
    const given = tr[key === 'w' ? 'width' : 'height']
    if (typeof given === 'number' && need[key] > given + 0.5) problems.push(`${path}: needs ${need[key].toFixed(1)} ${key}, has ${given.toFixed(1)}`)
  }
  return { w: typeof tr.width === 'number' ? tr.width : need.w, h: typeof tr.height === 'number' ? tr.height : need.h }
}
/** The screens every sheet is laid out on, and the layout each should get. */
const SCREENS = [
  { w: 3840, h: 2160, page: 'full' }, { w: 2560, h: 1440, page: 'full' }, { w: 1920, h: 1080, page: 'full' }, { w: 1366, h: 768, page: 'full' }, { w: 1280, h: 720, page: 'full' },
  { w: 1024, h: 600, page: 'full' }, { w: 932, h: 430, page: 'wide' }, { w: 844, h: 390, page: 'wide' }, { w: 667, h: 375, page: 'wide' }, { w: 430, h: 932, page: 'tall' }, { w: 390, h: 844, page: 'tall' }, { w: 360, h: 640, page: 'tall' }
]

module.exports = { scene, busy, week, labels, find, button, measure, SCREENS }
