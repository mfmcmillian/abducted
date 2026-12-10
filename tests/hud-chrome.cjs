// The HUD's chrome: the frames, buttons and wordmark in images/ui (drawn by tools/ui-chrome.cjs) that the
// dock, the toasts, the coach, the round's readouts, its results and what the tapes say (src/client/tapeDeck.tsx)
// are drawn with (src/client/ui.tsx `framed`).
//
// A frame is a small square stretched as nine slices, a third each side. That only works when the box is
// at least two corners wide and high, so this draws the real HUD in every state on every screen and
// measures each framed box. It also checks the files ship and are small, and that nothing is left on the
// SDK's stock buttons. What it cannot show is how the client draws the slices: that has to be looked at.
const assert = require('node:assert/strict'), fs = require('fs')
const { scene, busy: full, week, find, labels, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const png = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 } }
const FRAMES = { panel: 96, plate: 48, 'plate-gold': 48, 'plate-tape': 48, 'plate-tape-gold': 48, tile: 36, 'tile-hover': 36, button: 36, 'button-hover': 36, 'button-gold': 36 }
for (const [name, size] of Object.entries(FRAMES)) {
  const file = `images/ui/${name}.png`
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.equal(JSON.stringify(png(file)), JSON.stringify({ w: size, h: size, alpha: true }), `${file} is ${size} px square with see-through corners`)
  assert.ok(fs.statSync(file).size < 4 * 1024, `${file} is a tiny download`)
}
console.log(`PASS: ${Object.keys(FRAMES).length} frames ship, each a small square that divides into thirds`)

/** Each state of the HUD worth drawing: what to set up, and a frame that must be on screen in it. */
const tab = (s, label) => button(s.everything(), label).props.onMouseDown()
const STATES = {
  'the dock on the cargo tab': { set: (s) => { full(s) }, frame: 'panel' },
  'the dock on the ship tab': { set: (s) => { full(s); s.ui.kudosHud.ship = [1, 3, 0, 2]; tab(s, 'SHIP') }, frame: 'button' },
  'the dock on the crew tab': { set: (s) => { full(s); tab(s, 'CREW') }, frame: 'panel' },
  'the dock on the suits tab': { set: (s) => { full(s); tab(s, 'SUITS') }, frame: 'button' },
  'the dock on the suits tab, the draw closed': { set: (s) => { full(s); Object.assign(s.ui.upgradeHud, { active: false }); s.ui.kudosHud.kudos = 66; tab(s, 'SUITS') }, frame: 'tile' },
  'the dock folded, a new edition out': { set: (s) => { full(s); s.story(3, 0); s.tick(12); button(s.everything(), '−').props.onMouseDown() }, frame: 'button-gold' },
  'a toast': { set: (s) => { full(s); s.ui.toast('Take your cow to the launcher and press E on the loading basket.', 7) }, frame: 'plate' },
  'the coach': { set: (s) => { s.ui.guideHud.step = 2 }, frame: 'plate' },
  'a chapter filed': { set: (s) => { s.story(2, 0) }, frame: 'plate-gold', wide: true },
  'the pick up prompt': { set: (s) => { s.ui.pickupHud.text = 'E'; s.ui.pickupHud.rare = true }, frame: 'button' },
  'a round, a golden cow on the field': { set: (s) => { Object.assign(s.ui.hud, { mode: 'playing', score: 1840, cows: 14, golden: 1, goldenLeft: 12, combo: 1.5, secondsLeft: 96, edge: true }) }, frame: 'plate-gold' },
  'a round, a herd taken in the stampede': { set: (s) => { Object.assign(s.ui.hud, { mode: 'playing', score: 5200, cows: 31, golden: 1, combo: 2, secondsLeft: 19, stampede: 19, beam: 'widening', beamBar: 1 }); Object.assign(s.ui.hud.callout, { title: 'FULL HERD', points: 3000, gold: true, lost: false, left: 1.5 }) }, frame: 'plate-gold' },
  'practice': { set: (s) => { Object.assign(s.ui.hud, { mode: 'practice', practiceHint: 'Look at the cow and drop the beam on it.' }) }, frame: 'tile' },
  'the countdown': { set: (s) => { Object.assign(s.ui.hud, { mode: 'playing', countdown: '3', secondsLeft: 180 }) }, frame: 'plate' },
  'time': { set: (s) => { Object.assign(s.ui.hud, { mode: 'finalizing' }) }, frame: 'plate' },
  'the results': { set: (s) => { Object.assign(s.ui.hud, { mode: 'results', results: { score: 2310, cows: 17, golden: 2, attempts: 21, successes: 17, bestDrop: 4, best: 2310, isBest: true, paid: 0, saved: 'Saved to the weekly board.' } }) }, frame: 'panel' },
  'the results, cows to feed': { set: (s) => { full(s); week(s, 4); s.ui.hud.feed.state = 'ready'; Object.assign(s.ui.hud, { mode: 'results', results: { score: 2310, cows: 17, golden: 2, attempts: 21, successes: 17, bestDrop: 4, best: 2310, isBest: true, paid: 17, saved: '17 cows aboard. Feed them to the black hole for more kudos.\n2 golden: each pays 5x kudos.' } }) }, frame: 'button' },
  'the results, the server answering': { set: (s) => { full(s); s.ui.hud.feed.state = 'sending'; Object.assign(s.ui.hud, { mode: 'results', results: { score: 2310, cows: 17, golden: 2, attempts: 21, successes: 17, bestDrop: 4, best: 2310, isBest: true, paid: 17, saved: 'Firing them at the black hole...' } }) }, frame: 'tile' },
  'the results, fed, a chapter filed': { set: (s) => { full(s); week(s, 4); s.ui.hud.storyFrom = 1; s.story(2, 0); Object.assign(s.ui.hud.feed, { state: 'done', cows: 17, golden: 2, kudos: 25 }); Object.assign(s.ui.hud, { mode: 'results', results: { score: 2310, cows: 17, golden: 2, attempts: 21, successes: 17, bestDrop: 4, best: 2310, isBest: true, paid: 17, saved: 'The black hole ate 17 cows.' } }) }, frame: 'button' },
  'the results, with the week and a part to fit': { set: (s) => { full(s); s.ui.kudosHud.ship = [1, 3, 0, 2]; week(s, 14); Object.assign(s.ui.hud, { mode: 'results', results: { score: 9800, cows: 61, golden: 1, attempts: 44, successes: 39, bestDrop: 4, best: 9800, isBest: true, paid: 61, saved: 'Saved to the weekly board.' } }) }, frame: 'panel' }
}

let boxes = 0
for (const [name, state] of Object.entries(STATES)) {
  for (const screen of SCREENS) {
    const what = `${name} at ${screen.w}x${screen.h}`
    const s = scene(screen)
    s.story(1, 0)
    s.arrive()
    s.tick(12) // the chapter note from arriving has gone
    state.set(s)
    s.tick(0.1)
    const root = s.everything()
    // the round's readouts give their labels no size: the client sizes those to their text, so do the same here
    for (const label of find(root, (n) => n.type === 'Label')) {
      const tr = (label.props.uiTransform ||= {})
      if (tr.height === undefined) tr.height = label.props.fontSize * 1.2
      if (tr.width === undefined) tr.width = String(label.props.value).length * label.props.fontSize * 0.5
    }
    const frames = find(root, (n) => n.props.uiBackground?.textureMode === 'nine-slices')
    const names = frames.map((n) => n.props.uiBackground.texture.src)
    // the chapter note is left out where there is no room beside the dock; everything else is always drawn
    if (!state.wide || screen.w >= 1000) assert.ok(names.includes(`images/ui/${state.frame}.png`), `${what}: drawn with ${state.frame}.png (${[...new Set(names)].join(', ') || 'no frames'})`)
    for (const frame of frames) {
      const bg = frame.props.uiBackground, file = bg.texture.src
      const short = file.replace('images/ui/', '').replace('.png', '')
      assert.ok(short in FRAMES, `${what}: ${file} is one of the frames`)
      const cut = bg.textureSlices
      assert.equal([cut.top, cut.bottom, cut.left, cut.right].join(), [1 / 3, 1 / 3, 1 / 3, 1 / 3].join(), `${what}: sliced in thirds`)
      const corner = FRAMES[short] / 3
      const box = frame.props.uiTransform, size = measure(frame, what, [])
      const high = typeof box.height === 'number' ? box.height : size.h
      assert.ok(high >= corner * 2 - 0.01, `${what}: ${short} is ${high.toFixed(1)} px high, two ${corner} px corners need ${corner * 2}`)
      if (typeof box.width === 'number') assert.ok(box.width >= corner * 2 - 0.01, `${what}: ${short} is ${box.width.toFixed(1)} px wide, two ${corner} px corners need ${corner * 2}`)
      boxes++
    }
    // no flat boxes left where a frame belongs, and none of the SDK's stock buttons
    assert.equal(find(root, (n) => n.type === 'Button').length, 0, `${what}: every button is the HUD's own`)
  }
}
console.log(`PASS: ${boxes} framed boxes (${Object.keys(STATES).length} states of the HUD on ${SCREENS.length} screens from 360x640 to 4K) have room for their corners`)

// The buttons that replaced the stock ones still do what they did
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(1, 0); s.arrive()
  const did = []
  Object.assign(s.ui.hud, { onLeave: () => did.push('leave'), onSkip: () => did.push('skip'), onReplay: () => did.push('replay'), onExit: () => did.push('exit') })
  s.ui.hud.mode = 'practice'
  button(s.everything(), 'SKIP PRACTICE  (F)').props.onMouseDown()
  button(s.everything(), 'LEAVE GAME').props.onMouseDown()
  s.ui.hud.mode = 'results'
  const replay = () => button(s.everything(), 'PLAY AGAIN  (E)')
  assert.equal(replay().props.uiBackground.texture.src, 'images/ui/button.png', 'the way on is the lit button')
  replay().props.onMouseEnter()
  assert.equal(replay().props.uiBackground.texture.src, 'images/ui/button-hover.png', 'and it answers the pointer')
  replay().props.onMouseLeave()
  assert.equal(button(s.everything(), 'BACK TO THE DOME  (F)').props.uiBackground.texture.src, 'images/ui/tile.png')
  replay().props.onMouseDown()
  button(s.everything(), 'BACK TO THE DOME  (F)').props.onMouseDown()
  assert.equal(did.join(), 'skip,leave,replay,exit')
  // in a round the same button ends the round, and says so (tests/feed.cjs)
  s.ui.hud.mode = 'playing'
  assert.ok(button(s.everything(), 'END ROUND') && !button(s.everything(), 'LEAVE GAME'))
  button(s.everything(), 'END ROUND').props.onMouseDown()
  assert.equal(did.join(), 'skip,leave,replay,exit,leave')

  // the dock: the wordmark where the name was, drawn at its own proportions, and the name still drags the dock
  s.ui.hud.mode = 'hidden'
  const [dock] = find(s.everything(), (n) => n.props.key === 'dock')
  const [mark] = find(dock, (n) => n.props.uiBackground?.texture?.src === 'images/ui/logo.png')
  assert.ok(mark, 'the dock carries the wordmark')
  const logo = png('images/ui/logo.png')
  assert.ok(Math.abs(mark.props.uiTransform.width / mark.props.uiTransform.height - logo.w / logo.h) < 0.01, 'unstretched')
  assert.ok(find(dock, (n) => 'onMouseDown' in n.props && find(n, (m) => m === mark).length).length, 'inside the handle the dock is dragged by')
  assert.ok(!labels(dock).includes('ABDUCTED!'), 'instead of the name in plain type')
}
console.log('PASS: the round and results buttons are the HUD\'s own and still leave, skip, replay and exit; the dock carries the wordmark')
