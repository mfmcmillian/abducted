// FEED THE BLACK HOLE: a round's cows are fed from its results screen with one button, and a new
// player is flown straight to their first round. The round is the game; nobody has to carry a cow.
//
// This is the client's side: the results screen in each state of the feeding (src/client/ui.tsx
// `Results`), the few functions that move between those states (src/client/game.ts, run here against
// stubs), and the first flight (src/client/startScreen.tsx, startUi.onFly). The server's side, which
// takes the cows and pays for them, is tests/economy.cjs; the six chapters filed this way are
// tests/story.cjs; the shot of the cows going to the hole is traced in tests/space-shots.cjs.
// What none of it can show is how the shot looks or whether a new player follows it: that takes playing it.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), ts = require('typescript')
const { sandbox } = require('./lib/load.cjs')
const { scene, busy, week, labels, find, button, SCREENS } = require('./lib/gazette-scene.cjs')

const { CHAPTERS } = sandbox().load('src/shared/story.ts')
const { GOLDEN } = sandbox().load('src/shared/crew.ts')
const { KUDOS } = sandbox().load('src/shared/gameConfig.ts')
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
const game = read('src/client/game.ts')

// ---- the numbers ----------------------------------------------------------------------------------
assert.equal(KUDOS.perCatch + KUDOS.perFed, 2, 'a cow caught and fed from the screen pays two kudos in all')
assert.ok(KUDOS.perCow >= 5 * (KUDOS.perCatch + KUDOS.perFed), 'and one carried to the launcher by hand still pays its ten, far more')

// ---- the results screen ---------------------------------------------------------------------------
const ROUND = { score: 47850, cows: 104, golden: 2, attempts: 38, successes: 36, bestDrop: 6, best: 47850, isBest: true, paid: 104, saved: '' }
const LINES = {
  wait: '104 cows aboard. Feed them to the black hole for more kudos.\n2 golden: each pays 5x kudos.',
  sending: 'Firing them at the black hole...',
  done: 'The black hole ate 104 cows.'
}
/** The results of a round of 104 cows on `screen`, with the feeding in `state`; the story stood at `from` when the round ended and stands at `chapter` now. */
function results(screen, state, { from = 2, chapter = 2, n = 3, place = 4, fed = 112 } = {}) {
  const s = scene(screen)
  s.story(from, 0); s.arrive(); s.tick(12)
  busy(s); week(s, place)
  Object.assign(s.ui.kudosHud, { kudos: 340, ship: [1, 2, 0, 3] })
  s.ui.hud.storyFrom = from
  Object.assign(s.ui.hud, { mode: 'results', results: { ...ROUND, saved: LINES[state] || LINES.wait } })
  Object.assign(s.ui.hud.feed, { state, cows: state === 'done' ? 104 : 0, golden: state === 'done' ? 2 : 0, kudos: state === 'done' ? fed : 0 })
  s.story(chapter, n)
  return s
}
const BIG = { w: 1920, h: 1080 }
{
  // cows to feed, and the server has not yet taken the round: the button is there, and dead
  let s = results(BIG, 'wait')
  const did = []
  const wire = (t) => Object.assign(t.ui.hud, { onFeed: () => did.push('feed'), onReplay: () => did.push('replay'), onExit: () => did.push('exit') })
  wire(s)
  const feed = () => button(s.everything(), 'FEED THE BLACK HOLE  (E)')
  assert.ok(feed(), 'the results of a round with cows offer to feed them')
  assert.equal(button(s.everything(), 'PLAY AGAIN  (E)'), undefined, 'in the place of PLAY AGAIN: one lit button, one thing to do')
  assert.equal(feed().props.uiBackground.texture.src, 'images/ui/tile.png', 'unlit until the server has the round')
  feed().props.onMouseDown()
  assert.equal(did.join(), '', 'and a click on it does nothing yet')
  assert.ok(labels(s.everything()).includes(LINES.wait), 'the line under the numbers says what the button is for')
  assert.ok(labels(s.everything()).includes('+104 KUDOS FOR THE HAUL'), 'and what the round itself paid')

  // ready
  s.ui.hud.feed.state = 'ready'
  assert.equal(feed().props.uiBackground.texture.src, 'images/ui/button.png', 'then it is the lit button')
  feed().props.onMouseEnter()
  assert.equal(feed().props.uiBackground.texture.src, 'images/ui/button-hover.png')
  feed().props.onMouseLeave()
  feed().props.onMouseDown()
  assert.equal(did.join(), 'feed', 'and a click feeds them')
  button(s.everything(), 'BACK TO THE DOME  (F)').props.onMouseDown()
  assert.equal(did.join(), 'feed,exit', 'the ship is still one press away, by choice')

  // sending
  s = results(BIG, 'sending'); wire(s)
  const firing = button(s.everything(), 'FIRING...')
  assert.ok(firing && firing.props.uiBackground.texture.src === 'images/ui/tile.png' && !button(s.everything(), 'FEED THE BLACK HOLE  (E)'), 'while the server answers the button says so and is dead')
  firing.props.onMouseDown()
  assert.equal(did.join(), 'feed,exit')
  assert.ok(labels(s.everything()).includes(LINES.sending))

  // the shot has the screen: nothing of the round's HUD, the dock or the tracker is drawn over it, only the line at its foot
  s.ui.hud.mode = 'feeding'
  Object.assign(s.ui.zoomUi, { active: true, hint: 'FEEDING TIME  ·  37 of 104  |  E to skip' })
  const during = labels(s.everything())
  assert.ok(!during.includes('ROUND OVER') && !during.includes('FIRING...'), 'the results step aside for the shot')
  assert.equal(find(s.everything(), (n) => n.props.key === 'dock' || n.props.key === 'tracker').length, 0, 'and so do the dock and the tracker')
  assert.ok(during.includes('FEEDING TIME  ·  37 of 104  |  E to skip'), 'the cows are counted in at the foot of the screen')
  Object.assign(s.ui.zoomUi, { active: false, hint: '' })

  // done: paid, and the way on is the next round
  s = results(BIG, 'done'); wire(s)
  const after = labels(s.everything())
  assert.ok(after.includes('+104 KUDOS FOR THE HAUL  ·  +112 FROM THE BLACK HOLE'), 'both payments are on the screen: ' + after.join(' / '))
  assert.ok(after.includes(LINES.done))
  assert.equal(button(s.everything(), 'FEED THE BLACK HOLE  (E)'), undefined)
  assert.equal(button(s.everything(), 'PLAY AGAIN  (E)').props.uiBackground.texture.src, 'images/ui/button.png', 'PLAY AGAIN is the lit button again')
  button(s.everything(), 'PLAY AGAIN  (E)').props.onMouseDown()
  assert.equal(did.join(), 'feed,exit,replay')
  // a round the server did not pay for (it was not on the board) still says what the hole paid
  s.ui.hud.results.paid = 0
  assert.ok(labels(s.everything()).includes('+112 KUDOS FROM THE BLACK HOLE'))

  // no cows: nothing to feed, PLAY AGAIN as ever
  s = results(BIG, 'none')
  Object.assign(s.ui.hud.results, { cows: 0, golden: 0, paid: 0, score: 0, saved: 'no cows caught: nothing to feed the black hole this time' })
  assert.ok(button(s.everything(), 'PLAY AGAIN  (E)') && !button(s.everything(), 'FEED THE BLACK HOLE  (E)'))
  assert.ok(!labels(s.everything()).some((l) => /KUDOS FOR THE HAUL|FROM THE BLACK HOLE/.test(l)), 'and no pay is claimed')
}
console.log('PASS: the results offer FEED THE BLACK HOLE while a round has cows to feed (dead until the server has the round, and while it answers), step aside for the shot, then show both payments and PLAY AGAIN')

// ---- the story is told on the results too ----------------------------------------------------------
// Chapter notes are only shown on the ship, and a player who goes round after round never stands on it.
{
  const story = (s) => labels(s.everything()).filter((l) => /^CHAPTER \d|^Next: |last chapter/.test(l))
  assert.deepEqual(story(results(BIG, 'ready')), ['CHAPTER 3 OF 6  ·  Feed the black hole 8 cows.  ·  3 / 8'], 'the open chapter and its count')
  assert.deepEqual(story(results(BIG, 'ready', { from: 0, chapter: 0, n: 0 })), ['CHAPTER 1 OF 6  ·  Fire your first cow at the black hole.'], 'a goal that is one thing has no count')
  const filed = results(BIG, 'done', { from: 2, chapter: 3, n: 0 })
  assert.deepEqual(story(filed), ['CHAPTER 3 FILED  ·  FEEDING TIME', 'Next: Feed the black hole a golden cow.'], 'a chapter this round filed is said, with what comes next')
  const [line] = find(filed.everything(), (n) => n.type === 'Label' && String(n.props.value).startsWith('CHAPTER 3 FILED'))
  assert.equal(line.props.color.hex, '#f1cb82ff', 'in gold')
  assert.deepEqual(story(results(BIG, 'done', { from: 5, chapter: 6, n: 0 })), ['CHAPTER 6 FILED  ·  ONE OF THE CREW', 'That was the last chapter. The paper is on the ship.'], 'the last one says where the ending is read')
  assert.deepEqual(story(results(BIG, 'done', { from: 6, chapter: 6, n: 0 })), [], 'and after the story there is nothing to say')
  // a wallet whose story had not arrived when the round ended claims nothing about it
  const late = results(BIG, 'done', { from: 2, chapter: 3, n: 0 })
  late.ui.hud.storyFrom = -1
  assert.deepEqual(story(late), ['CHAPTER 4 OF 6  ·  Feed the black hole a golden cow.'])
  // a phone on its side has no room for it
  assert.deepEqual(story(results({ w: 844, h: 390 }, 'done', { from: 2, chapter: 3, n: 0 })), [])
  // the line at its longest, in 15 px print, on the narrowest screen that shows it (1024 px, less the panel's padding)
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i], text = `CHAPTER ${i + 1} OF 6  ·  ${c.goal}` + (c.need > 1 ? `  ·  ${c.need - 1} / ${c.need}` : '')
    assert.ok(text.length * 15 * 0.55 <= 1024 - 96, `chapter ${i + 1}'s line is one line (${text.length})`)
  }
}
console.log('PASS: the results say the open chapter and its count, a chapter the round filed and what is next, and nothing once the story is over')

// ---- it fits -----------------------------------------------------------------------------------------
// The same plain estimate tests/standing.cjs uses (0.55 em a character, 1.2 em a line): the arithmetic, not the client's font.
function size(node) {
  if (!node || !node.type) return { w: 0, h: 0 }
  const tr = node.props.uiTransform || {}
  const pad = (v) => (typeof v === 'number' ? { top: v, bottom: v, left: v, right: v } : { top: +v?.top || 0, bottom: +v?.bottom || 0, left: +v?.left || 0, right: +v?.right || 0 })
  const p = pad(tr.padding)
  let need
  if (node.type === 'Label') {
    const lines = String(node.props.value).split('\n')
    need = { w: Math.max(...lines.map((l) => l.length)) * node.props.fontSize * 0.55, h: lines.length * node.props.fontSize * 1.2 }
  } else {
    const kids = node.children.filter((c) => c && c.type).map((c) => { const k = size(c), m = pad(c.props.uiTransform?.margin); return { w: k.w + m.left + m.right, h: k.h + m.top + m.bottom } })
    const row = tr.flexDirection !== 'column'
    const sum = (key) => kids.reduce((n, k) => n + k[key], 0), most = (key) => kids.reduce((n, k) => Math.max(n, k[key]), 0)
    need = { w: (row ? sum('w') : most('w')) + p.left + p.right, h: (row ? most('h') : sum('h')) + p.top + p.bottom }
  }
  return { w: typeof tr.width === 'number' ? tr.width : Math.max(need.w, typeof tr.minWidth === 'number' ? tr.minWidth : 0), h: typeof tr.height === 'number' ? tr.height : need.h }
}
let drawn = 0
for (const screen of SCREENS) {
  for (const [state, story] of [['wait', {}], ['ready', { from: 5, chapter: 5, n: 299 }], ['sending', {}], ['done', { from: 2, chapter: 3, n: 0, fed: 1120 }], ['done', { from: 5, chapter: 6, n: 0 }]]) {
    for (const place of [1, 14]) {
      const s = results(screen, state, { ...story, place })
      const [root] = find(s.everything(), (n) => n.props.uiTransform?.justifyContent === 'center' && n.props.uiTransform?.alignItems === 'center' && n.props.uiTransform?.height === '100%' && labels(n).includes('ROUND OVER'))
      const need = size({ ...root, props: { uiTransform: { flexDirection: 'row' } } })
      const what = `the results at ${screen.w}x${screen.h}, ${state}, place ${place}`
      assert.ok(need.h <= screen.h, `${what}: ${need.h.toFixed(0)} px high`)
      // an upright phone is narrower than the two buttons ever were: the client is played on its side (tests/standing.cjs)
      if (screen.page !== 'tall') assert.ok(need.w <= screen.w, `${what}: ${need.w.toFixed(0)} px wide`)
      // on a small screen the two buttons are no wider with FEED THE BLACK HOLE on the left than they were with PLAY AGAIN (552 px)
      const row = find(root, (n) => n.props.uiTransform?.flexDirection === 'row' && n.children.some((c) => labels(c).includes('BACK TO THE DOME  (F)'))).at(-1)
      assert.ok(size(row).w <= (screen.w <= 1100 ? 552.5 : 620), `${what}: the buttons are ${size(row).w} px across`)
      for (const b of find(row, (n) => 'onMouseDown' in n.props)) {
        const [text] = find(b, (n) => n.type === 'Label')
        assert.ok(String(text.props.value).length * text.props.fontSize * 0.68 <= b.props.uiTransform.width, `${what}: "${text.props.value}" fits its button`)
      }
      drawn++
    }
  }
}
console.log(`PASS: ${drawn} results screens (waiting, ready, sending and fed, with a chapter open or filed, on ${SCREENS.length} screens) fit, each button holds its words, and on small screens the pair is no wider than before`)

// ---- the client's side of the feeding, run against stubs -------------------------------------------
const js = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
const slice = (source, from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a)
  assert.ok(a >= 0 && b > a, `game.ts still has ${from} .. ${to}`)
  return source.slice(a, b)
}
function machine(cows = 12, rare = 1) {
  const said = [], shots = [], played = [], locks = []
  const context = vm.createContext({
    kudosHud: { launching: true }, setInputLocked: (on) => locks.push(on),
    // the game as it was when the ship was walked; with the TV as the menu it is tests/tv-menu.cjs
    hubUi: { on: false },
    hud: { mode: 'results', feed: { state: 'none', cows: 0, golden: 0, kudos: 0 }, results: { saved: '' } },
    run: { cows, rare }, GOLDEN, phase: 'results', phaseTime: 9,
    t: (text, ...args) => args.reduce((out, a, i) => out.split(`{${i}}`).join(String(a)), text),
    toast: (text) => said.push(text), playGlobal: (src) => played.push(src), SFX: { ringChime: 'chime' },
    camera: true,
    startVolley: (count, golden, kudos, done, live) => { if (!context.camera) return false; shots.push({ count, golden, kudos, done, live }); return true }
  })
  vm.runInContext(js(slice(game, '/** Seconds FEED THE BLACK HOLE has been waiting', '/** The keys 1 to 4')), context)
  return { context, said, shots, played, locks, hud: context.hud }
}
{
  const m = machine()
  m.context.setFeed('wait')
  assert.equal(m.hud.results.saved, '12 cows aboard. Feed them to the black hole for more kudos.\n1 golden: each pays 5x kudos.')
  m.context.setFeed('sending')
  assert.equal(m.hud.results.saved, 'Firing them at the black hole...')
  // the server's answer: the shot takes the screen
  m.context.onFed({ cows: 12, golden: 1, kudos: 16 })
  assert.equal([m.context.phase, m.hud.mode, m.context.phaseTime].join(), 'feeding,feeding,0')
  assert.equal(JSON.stringify(m.shots.map(({ count, golden, kudos }) => [count, golden, kudos])), '[[12,1,16]]', 'the shot is of the cows the server fed')
  assert.equal(m.hud.feed.kudos, 16)
  // and gives it back when it is over or cut short
  m.context.phaseTime = 5
  m.shots[0].done()
  assert.equal([m.context.phase, m.hud.mode, m.hud.feed.state, m.context.phaseTime].join(), 'results,results,done,0', 'the results come back with their guard running again: the press that cut the shot is not PLAY AGAIN')
  assert.equal(m.hud.results.saved, 'The black hole ate 12 cows.')
  assert.equal(m.played.join(), 'chime')
  m.shots[0].done()
  assert.equal(m.played.join(), 'chime', 'a shot can only end once')
  // a second answer (there is none, but a late one must not start a second shot)
  m.context.onFed({ cows: 12, golden: 1, kudos: 16 })
  assert.equal(m.shots.length, 1)
  assert.equal(m.context.phase, 'results')
}
{
  // something else has the camera: no shot, the results are simply paid
  const m = machine(1, 0)
  m.context.setFeed('wait')
  assert.equal(m.hud.results.saved, '1 cow aboard. Feed it to the black hole for more kudos.')
  m.context.setFeed('sending')
  m.context.camera = false
  m.context.onFed({ cows: 1, golden: 0, kudos: 1 })
  assert.equal([m.context.phase, m.hud.mode, m.hud.feed.state, m.hud.results.saved].join('|'), 'results|results|done|The black hole ate your cow.')
}
{
  // the server fed nothing (the five minutes were up, or the cows were carried off): said, and the next round is offered
  const m = machine()
  m.context.setFeed('sending')
  m.context.onFed({ cows: 0, golden: 0, kudos: 0 })
  assert.equal([m.context.phase, m.hud.feed.state, m.shots.length].join(), 'results,done,0')
  assert.equal(m.hud.results.saved, 'Those cows are in the cargo bay now. Catch more, or carry one to the launcher.')
}
{
  // answered after the pilot had left the results: no shot is started on the ship, and it is still said
  const m = machine()
  m.context.setFeed('sending')
  m.context.phase = 'idle'; m.hud.mode = 'hidden'
  m.context.onFed({ cows: 12, golden: 1, kudos: 16 })
  assert.equal([m.context.phase, m.hud.mode, m.shots.length].join(), 'idle,hidden,0')
  assert.equal(m.said.join(), 'The black hole ate 12 cows. +16 KUDOS')
  m.context.onFed({ cows: 0, golden: 0, kudos: 0 })
  assert.equal(m.said.length, 1, 'nothing fed is nothing to say')
  // a round with no cows
  const none = machine(0, 0)
  none.context.setFeed('none')
  assert.equal(none.hud.results.saved, 'no cows caught: nothing to feed the black hole this time')
  none.context.onFed({ cows: 3, golden: 0, kudos: 3 })
  assert.equal(none.context.phase, 'results', 'and an answer nobody asked for starts nothing')
}
console.log('PASS: the client says what there is to feed, hands the screen to the shot when the server has fed it, takes it back once, and copes with no camera, nothing fed and a pilot who left')

// ---- LAUNCH ALL COWS on the dock: the same shot, from the deck ----
{
  const deck = () => { const m = machine(); m.context.phase = 'idle'; m.hud.mode = 'hidden'; return m }
  const m = deck()
  m.context.onBayFed({ cows: 160, golden: 5, kudos: 180 })
  assert.equal(m.context.kudosHud.launching, false, 'the button is given back')
  assert.equal(JSON.stringify(m.shots.map(({ count, golden, kudos }) => [count, golden, kudos])), '[[160,5,180]]', 'the shot is of the cows the server fed')
  assert.equal(m.locks.join(), 'true', 'the player is held where they stand while the camera is away')
  assert.equal([m.context.phase, m.hud.mode].join(), 'idle,hidden', 'and is still on the ship: no round, no results')
  assert.equal(m.shots[0].live(), true)
  m.hud.mode = 'playing'
  assert.equal(m.shots[0].live(), false, 'the shot ends if the deck is no longer what is on screen')
  m.hud.mode = 'hidden'
  assert.equal(m.said.length, 0, 'what it paid is said when the shot is over, not under it')
  m.shots[0].done()
  assert.equal(m.locks.join(), 'true,false', 'then they are let go')
  assert.equal(m.said.join(), 'The black hole ate 160 cows. +180 KUDOS')
  assert.equal(m.played.join(), 'chime')
  // one cow
  const one = deck()
  one.context.onBayFed({ cows: 1, golden: 0, kudos: 1 })
  one.shots[0].done()
  assert.equal(one.said.join(), 'The black hole ate 1 cow. +1 KUDOS')
  // nothing to launch: the server has said why (a toast of its own), and no shot is started
  const none = deck()
  none.context.onBayFed({ cows: 0, golden: 0, kudos: 0 })
  assert.equal([none.context.kudosHud.launching, none.shots.length, none.said.length, none.locks.length].join(), 'false,0,0,0')
  // something else has the camera: no shot, it is simply said, and nobody is left held
  const blind = deck()
  blind.context.camera = false
  blind.context.onBayFed({ cows: 9, golden: 0, kudos: 9 })
  assert.equal([blind.shots.length, blind.locks.join(), blind.said.join()].join('|'), '0|true,false|The black hole ate 9 cows. +9 KUDOS')
  // answered after the player went up in the pod: no shot over their round, no lock touched, still said
  const gone = deck()
  gone.context.phase = 'pickup'
  gone.context.onBayFed({ cows: 9, golden: 0, kudos: 9 })
  assert.equal([gone.shots.length, gone.locks.length, gone.said.join()].join('|'), '0|0|The black hole ate 9 cows. +9 KUDOS')
}
console.log('PASS: the dock\'s launch plays the same shot from the deck, holds the player still for it and lets go, and copes with no camera, nothing launched and a player who went up in the pod')

// ---- the dock: PLAY and LAUNCH ALL COWS, on every screen ----
{
  let rows = 0
  for (const screen of SCREENS) {
    const s = scene(screen)
    s.story(2, 3); s.arrive(); s.tick(12)
    busy(s)
    const what = `the dock at ${screen.w}x${screen.h}`
    const dock = () => find(s.everything(), (n) => n.props.key === 'dock')[0]
    let played = 0, launched = 0
    s.ui.hud.onPlay = () => { played++; return true }
    s.ui.kudosHud.onLaunch = () => launched++
    const play = button(dock(), 'PLAY')
    assert.equal(play.props.uiBackground.texture.src, 'images/ui/button.png', `${what}: PLAY is the lit button`)
    play.props.onMouseDown()
    assert.equal(played, 1, `${what}: PLAY starts a round`)
    // the cargo bay: how many cows, and one button for all of them
    assert.ok(labels(dock()).includes('5 COWS') && labels(dock()).includes('1 GOLDEN'), `${what}: the cargo bay is a number`)
    const launch = button(dock(), 'LAUNCH ALL COWS')
    assert.equal(launch.props.uiBackground.texture.src, 'images/ui/button-gold.png')
    launch.props.onMouseDown()
    assert.equal(launched, 1, `${what}: LAUNCH ALL COWS asks for the launch`)
    s.ui.kudosHud.launching = true
    button(dock(), 'LAUNCHING...').props.onMouseDown()
    assert.equal(launched, 1, `${what}: and is dead until the server answers`)
    assert.equal(button(dock(), 'LAUNCHING...').props.uiBackground.texture.src, 'images/ui/tile.png')
    s.ui.kudosHud.launching = false
    s.ui.kudosHud.cargo = 0; s.ui.kudosHud.rare = 0
    button(dock(), 'NO COWS TO LAUNCH').props.onMouseDown()
    assert.equal(launched, 1, `${what}: an empty bay has nothing to launch`)
    assert.ok(labels(dock()).includes('0 COWS') && labels(dock()).includes('PLAY A ROUND TO CATCH COWS'), `${what}: and says where cows come from`)
    s.ui.kudosHud.cargo = 1
    assert.ok(labels(dock()).includes('1 COW'))
    // calling the hole is for cows fired by hand: offered only while some are outside
    assert.ok(button(dock(), 'CALL THE HOLE  /  50 KUDOS'), `${what}: cows outside, so the hole can be called`)
    s.ui.kudosHud.floating = 0
    assert.ok(!button(dock(), 'CALL THE HOLE  /  50 KUDOS') && !labels(dock()).includes('YOUR COWS OUTSIDE'), `${what}: none outside, nothing to call it for`)
    s.ui.kudosHud.floating = 9
    // every tab: each row's label and number fit their halves of the dock, and no tab is a paragraph
    // the week's board is a tab: the ten on the dome wall, this pilot's row lit, and where they stand
    let asked = 0
    s.ui.hud.onBoard = () => asked++
    const listed = () => find(dock(), (n) => /^place-\d+$/.test(String(n.props.key || ''))).length
    const lit = () => find(dock(), (n) => n.props.uiBackground?.color && n.children.length === 3).map((n) => labels(n).join(' '))
    button(dock(), 'BOARD').props.onMouseDown()
    assert.equal(asked, 1, `${what}: opening the board asks the server where this pilot stands`)
    assert.ok(labels(dock()).includes('No rounds on the board yet this week.') && labels(dock()).includes('YOUR PLACE') && labels(dock()).includes('...'), `${what}: before the server has said anything the board says so`)
    const short = screen.h < 700
    week(s, 4, 23)
    assert.equal(listed(), short ? 5 : 10, `${what}: the top ${short ? 'five' : 'ten'}`)
    assert.ok(['1ST', 'PEARL', '61,200', '4TH', 'TEST PILOT', '47,850'].every((l) => labels(dock()).includes(l)), `${what}: places, names and scores`)
    assert.equal(lit().join(), '4TH TEST PILOT 47,850', `${what}: this pilot's row is the lit one`)
    assert.ok(['YOUR PLACE OF 23', 'YOUR BEST ROUND', 'BEHIND 3RD', '4,410', 'NEW BOARD IN', 'LAST WEEK', 'GUS'].every((l) => labels(dock()).includes(l)), `${what}: and where they stand, how far the next place is and when the board ends`)
    week(s, 1, 23)
    assert.ok(lit().join() === '1ST TEST PILOT 61,200' && !labels(dock()).some((l) => l.startsWith('BEHIND')), `${what}: the leader is behind nobody`)
    week(s, 0, 23)
    assert.ok(lit().length === 0 && labels(dock()).includes('UNRANKED') && labels(dock()).includes('Any round with a cow in it puts you on it.'), `${what}: a pilot with no round this week is told how to get on it`)
    week(s, 112, 250)
    assert.equal(lit().join(), '112TH YOU 9,800', `${what}: a pilot below the list has a row of their own under it`)
    assert.ok(labels(dock()).includes('. . .') && labels(dock()).includes('YOUR PLACE OF 250'))
    for (const tab of ['CARGO', 'SHIP', 'CREW', 'BOARD', 'SUITS']) {
      button(dock(), tab).props.onMouseDown()
      const d = dock()
      // the least room a row can have: the dock, less its padding, less the padding of a tile it may sit in
      const room = d.props.uiTransform.width - 4 * d.props.uiTransform.padding
      for (const row of find(d, (n) => n.children.length === 2 && n.children.every((c) => c.type === 'Label') && n.children[0].props.uiTransform?.width === '55%' && n.children[1].props.uiTransform?.width === '45%')) {
        const [name, value] = row.children
        const wide = (label) => String(label.props.value).length * label.props.fontSize * (String(label.props.value) === String(label.props.value).toUpperCase() ? 0.68 : 0.5)
        assert.ok(wide(name) <= room * 0.55, `${what}, ${tab}: "${name.props.value}" fits its half of the row (${wide(name).toFixed(0)} of ${(room * 0.55).toFixed(0)} px)`)
        assert.ok(wide(value) <= room * 0.45, `${what}, ${tab}: "${value.props.value}" fits its half of the row (${wide(value).toFixed(0)} of ${(room * 0.45).toFixed(0)} px)`)
        rows++
      }
      for (const text of labels(d)) assert.ok(text.length <= 62, `${what}, ${tab}: "${text}" is a line, not a paragraph`)
    }
    button(dock(), 'CARGO').props.onMouseDown()
    // folded, it is still where a round starts
    button(dock(), '−').props.onMouseDown()
    assert.ok(button(dock(), 'PLAY') && !button(dock(), 'LAUNCH ALL COWS') && !button(dock(), 'CARGO'), `${what}: folded, the dock is its header and PLAY`)
    button(dock(), 'PLAY').props.onMouseDown()
    assert.equal(played, 2)
    button(dock(), '+').props.onMouseDown()
    assert.ok(button(dock(), 'LAUNCH ALL COWS'))
    // the chapter is said once: on the tracker when it has the top of the screen, on the dock's strip when it has not
    const said = labels(s.everything()).filter((l) => l === 'Feed the black hole 8 cows.').length
    assert.equal(said, 1, `${what}: the open chapter is on screen once, not twice (${said})`)
    assert.ok(button(dock(), 'STORY') || labels(dock()).some((l) => l.startsWith('CHAPTER 3 OF 6')), `${what}: and the paper can still be opened from the dock`)
    // the foot of the dock: what there is to read and listen to, each button's words inside its share of the row
    const inner = dock().props.uiTransform.width - 2 * dock().props.uiTransform.padding
    for (const name of ['HOW TO PLAY', 'TAPES', 'MUSIC ON', ...(button(dock(), 'STORY') ? ['STORY'] : [])]) {
      const b = button(dock(), name)
      assert.ok(b, `${what}: ${name} is on the dock`)
      const [text] = find(b, (n) => n.type === 'Label')
      const share = parseFloat(b.props.uiTransform.width) / 100
      assert.ok(name.length * text.props.fontSize * 0.68 <= inner * share, `${what}: "${name}" fits its ${Math.round(share * 100)}% of the dock's foot`)
    }
    for (const tab of ['CARGO', 'SHIP', 'CREW', 'BOARD', 'SUITS']) {
      const [text] = find(button(dock(), tab), (n) => n.type === 'Label')
      assert.ok(tab.length * text.props.fontSize * 0.68 <= inner / 5, `${what}: the ${tab} tab fits a fifth of the dock`)
    }
  }
  console.log(`PASS: on ${SCREENS.length} screens the dock starts a round with PLAY (open or folded), launches the cargo bay with one button that is dead while it waits or the bay is empty, offers the call only with cows outside, says the chapter once, and ${rows} label and number rows fit`)
}

// ---- wiring ---------------------------------------------------------------------------------------------
{
  // the round ends in the results, which wait for the server before offering the button
  assert.match(game, /setFeed\(run\.cows > 0 \? 'wait' : 'none'\)\s*hud\.storyFrom = storyHud\.synced \? storyHud\.chapter : -1/, 'a finished round with cows waits to be fed; where the story stood is kept for the results')
  assert.match(game, /if \(feed === 'wait' && \(hud\.week\.known \|\| phaseTime > 4\)\) setFeed\('ready'\)/, 'ready when the server has answered the round (its answer is the standing), or has had the time to')
  assert.match(read('src/server/leaderboardServer.ts'), /addCargo\(/, 'which the server sends after the cows are in the cargo bay')
  // E is the lit button
  assert.match(game, /const armed = phaseTime > RESULTS_GUARD\s*if \(armed && inputSystem\.isTriggered\(InputAction\.IA_PRIMARY, PointerEventType\.PET_DOWN\)\) \{\s*if \(feed === 'ready'\) hud\.onFeed\(\)\s*else if \(feed === 'none' \|\| feed === 'done'\) hud\.onReplay\(\)\s*\}/, 'E feeds while there are cows to feed and plays again after; never both, and not within the guard')
  assert.match(game, /hud\.onFeed = \(\) => \{\s*if \(phase !== 'results' \|\| hud\.feed\.state !== 'ready'\) return\s*playGlobal\(SFX\.uiClick, 0\.8\)\s*feedWait = 0\s*setFeed\('sending'\)\s*room\.send\('cowsFeed', \{ v: 1 \}\)/, 'feeding asks the server, once')
  assert.match(game, /room\.onMessage\('cowsFed', onFed\)/)
  // nobody is left on a dead button
  assert.match(game, /if \(feedWait > 6\) \{\s*feedMissed\+\+\s*if \(feedMissed >= 2\) setFeed\('done', [^\n]*\)\s*else setFeed\('ready', [^\n]*\)/, 'no answer in six seconds: the button comes back, and after a second silence the next round is offered instead')
  assert.match(game, /else if \(phaseTime > 60 && feed !== 'sending'\) returnToDome\(scoreMessage\(\)\)/, 'the results still time out')
  assert.match(game, /\} else if \(phase === 'feeding'\) \{[^}]*events = step\(field, dt, input\)\s*\}/, 'the pasture keeps running under the shot')
  // LEAVE GAME in a round ends the round: its cows are not thrown away
  assert.match(game, /hud\.onLeave = \(\) => \{[^}]*if \(phase === 'playing'\) \{\s*playGlobal\(SFX\.uiClick, 0\.8\)\s*return finalizeRound\(\)\s*\}/, 'leaving a round ends it into the results')
  assert.match(read('src/client/ui.tsx'), /hud\.mode === 'playing' \? t\('END ROUND'\) : t\('LEAVE GAME'\)/, 'and in a round the button says so')
  // the practice cow leads into the first round, not back to the ship
  const practice = slice(game, "if (phase === 'practice') {", "} else if (phase === 'countdown') {")
  assert.match(practice, /if \(hud\.practiceDone && phaseTime > GAME\.liftSeconds \+ 0\.5\) \{[^}]*practiced = true\s*onboarding\.stage = 'done'\s*beginCountdown\(px, pz\)/, 'practice ends in the first round')
  assert.ok(!/returnToDome|tutorialCaught/.test(practice) && !/tutorialCaught/.test(game), 'and no longer in a trip back to carry the practice cow')
  // the first flight
  assert.match(game, /const board = \(\) => \{\s*if \(phase !== 'idle' \|\| podBusy\(\) \|\| volleyBusy\(\) \|\| zoomUi\.active \|\| startUi\.open\) return false\s*phase = 'pickup'\s*phaseTime = 0\s*setInputLocked\(true\)\s*standInPod\(\)\s*sealPod\(\)\s*return true/, 'the ship puts a player in the pod, which then runs exactly as if they had walked in')
  assert.match(game, /startUi\.onFly = \(\) => \{\s*if \(onboarding\.completed \|\| !board\(\)\) return/, 'a new player, once')
  // PLAY and LAUNCH ALL COWS on the dock
  assert.match(game, /hud\.onPlay = \(\) => \{\s*playGlobal\(SFX\.uiClick, 0\.8\)\s*if \(board\(\)\) return true/, 'PLAY on the dock is the same trip, for anyone')
  assert.match(game, /kudosHud\.onLaunch = \(\) => \{\s*(?:\/\/[^\n]*\n\s*)?if \(phase !== 'idle' \|\| kudosHud\.launching \|\| kudosHud\.cargo <= 0 \|\| volleyBusy\(\) \|\| \(hubUi\.on \? !hubUi\.atMenu\(\) : zoomUi\.active\)\) return\s*playGlobal\(SFX\.uiClick, 0\.8\)\s*kudosHud\.launching = true\s*bayWait = 0\s*room\.send\('cargoFeed', \{ v: 1 \}\)/, 'LAUNCH ALL COWS asks the server, once')
  assert.match(game, /room\.onMessage\('cargoFed', onBayFed\)/)
  assert.match(game, /if \(bayWait > 6\) \{\s*bayWait = -1\s*kudosHud\.launching = false/, 'no answer in six seconds: the button comes back')
  assert.match(game, /createPod\(\(\) => \{\s*if \(phase !== 'idle' \|\| volleyBusy\(\)\) return/, 'nobody is taken up in the pod from under the shot')
  const volley = read('src/client/volley.ts')
  assert.match(volley, /if \(shot \|\| zoomUi\.active \|\| MainCamera\.getOrNull\(engine\.CameraEntity\)\?\.virtualCameraEntity\) return false/, 'the shot never takes a camera something else has')
  assert.match(volley, /const cut = s\.t > SKIP_AFTER && \(inputSystem\.isTriggered\(InputAction\.IA_PRIMARY, PointerEventType\.PET_DOWN\) \|\| inputSystem\.isTriggered\(InputAction\.IA_SECONDARY, PointerEventType\.PET_DOWN\)\)/, 'E or F cuts it short')
  assert.match(volley, /if \(cut \|\| s\.t >= s\.total \|\| !s\.live\(\) \|\|/, 'and it ends with what it belongs to')
  assert.match(volley, /live: \(\) => boolean = \(\) => hud\.mode === 'feeding'\): boolean/, 'which is the results screen unless the caller says otherwise')
  assert.match(volley, /virtualCameraEntity === s\.camera\) MainCamera\.createOrReplace\(engine\.CameraEntity, \{ virtualCameraEntity: undefined \}\)\s*zoomUi\.active = false\s*zoomUi\.hint = ''/, 'it gives back the camera and the screen')
  assert.ok(!/TextShape|Billboard/.test(volley), 'with nothing written in the air')
  assert.ok(!/room\.send/.test(volley), 'and it tells the server nothing: the cows were fed and paid for before it started')
  for (const text of [...volley.matchAll(/t\('([^']+)'/g)].map((m) => m[1])) assert.ok(text.length <= 44 && !/[\u2013\u2014]/.test(text), `"${text}" is a short line at the foot of the screen`)
}
console.log('PASS: E on the results feeds, then plays again; a silent server never leaves a dead button; LEAVE in a round ends it into the results; practice leads into the first round (wiring only)')

// ---- the first flight ---------------------------------------------------------------------------------
{
  const flown = (s) => { let n = 0; s.ui.startUi.onFly = () => n++; return () => n }
  // a new player: the paper, the beam, HOW TO PLAY, and when START PLAYING puts it down the ship takes them up
  const s = scene(BIG)
  const flights = flown(s)
  s.story(0, 0)
  s.answer()
  s.until(() => s.ui.startUi.open, 8, 'HOW TO PLAY')
  s.tick(0.5)
  assert.equal(flights(), 0, 'nobody is taken anywhere while they are reading how to play')
  s.press('E')
  assert.equal(flights(), 0, 'nor on the press that puts it down')
  s.tick(0.2)
  assert.equal(flights(), 1, 'the moment the screen lets go, a new player is flown to their first round')
  s.tick(5)
  assert.equal(flights(), 1, 'once')
  // opening HOW TO PLAY or the paper again later takes nobody anywhere
  assert.equal(s.guide(), true); s.tick(0.5); s.press('E'); s.tick(1)
  assert.equal(s.open(), true); s.tick(0.6); s.press('E'); s.tick(1)
  assert.equal(flights(), 1, 'putting a sheet down later is not a first flight')

  // anyone who has fired a cow lands on the ship, as before
  for (let chapter = 1; chapter <= CHAPTERS.length; chapter++) {
    const r = scene(BIG)
    const again = flown(r)
    r.story(chapter, 0); r.arrive(); r.tick(5)
    assert.equal(again(), 0, `with ${chapter} chapters filed the player is given the deck`)
  }
  // a player the server has said nothing about yet is not flown on a guess: they get the deck and the tracker
  const u = scene(BIG)
  const unknown = flown(u)
  u.tick(0.5); u.press('E')
  u.until(() => !u.ui.startUi.open, 5, 'the beam')
  u.until(() => u.ui.startUi.open, 8, 'HOW TO PLAY')
  u.tick(0.5); u.press('E'); u.tick(1)
  assert.equal(unknown(), 0, 'no story, no flight')
  // and one whose story turns out to be under way, as the sheet is put down, is left on the ship too
  const v = scene(BIG)
  const late = flown(v)
  v.tick(0.5); v.press('E')
  v.until(() => !v.ui.startUi.open, 5, 'the beam')
  v.until(() => v.ui.startUi.open, 8, 'HOW TO PLAY')
  v.tick(0.5); v.story(3, 0); v.press('E'); v.tick(1)
  assert.equal(late(), 0)
  // the ship never arrives with its beam: the player is let go all the same, and a new one still flies
  const b = scene(BIG, { beam: false })
  const dark = flown(b)
  b.story(0, 0); b.answer()
  b.until(() => b.ui.startUi.open, 12, 'HOW TO PLAY without the beam')
  b.tick(0.5); b.press('E'); b.tick(1)
  assert.equal(dark(), 1)
}
console.log('PASS: a new player is flown to their first round the moment HOW TO PLAY is put down, once; returning players, and players the server has not spoken for, are given the deck')
