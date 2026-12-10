// The TV as the game's menu (src/client/ui.tsx hubUi, drawn by src/client/startScreen.tsx; the owner's
// direction of 2026-12-09, docs/V1-DIRECTION.md). The player is never set down on the ship: the news on
// the TV in the house is where everything is done from, and the ship is only seen in the shot of the pod
// taking them up for a round and the shot of the cows being fired.
// Checks the menu's words and their order, that W, S, A and D move between its buttons and E presses the
// one they are on, each page (SHIP, SUITS, BOARD, CREW) and the way back from it, the tapes laid out over
// the TV and a tape playing under the anchor, the paper with its editions and its way back, HOW TO PLAY
// with the TV's own last step, PLAY handing the player to the pod and the round handing them back
// with a line, LAUNCH ALL COWS, what a toast becomes, that nothing of the ship's dock is ever drawn, and
// that all of it fits every screen. The pieces of game.ts and cargo.ts that it leans on are run or read.
// What this cannot check is anything a client does: whether the pointer is really let go at the menu,
// whether W, S, A and D are reported while the player is held, how the pages scroll, how the cut from the
// TV to the pod and back looks, and whether other players are really hidden on the ship. None of it has
// been seen running.
const assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), ts = require('typescript')
const { sandbox } = require('./lib/load.cjs')
const { scene, busy, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const pure = sandbox()
const { OPENER } = pure.load('src/shared/opener.ts')
const { WITNESSES, EDITIONS, editionFor } = pure.load('src/shared/gazette.ts', { './story': 'src/shared/story.ts' })
const { HOW_TO_PLAY } = pure.load('src/shared/howToPlay.ts', { './crew': 'src/shared/crew.ts', './gameConfig': 'src/shared/gameConfig.ts' })
const { CHAPTERS } = pure.load('src/shared/story.ts')
const { CAST, lineFor } = pure.load('src/shared/crewCast.ts')
const H = OPENER.hub
const read = (file) => fs.readFileSync(file, 'utf8').replace(/\r/g, '')

// ---- the words ------------------------------------------------------------------------------------
const SMALL = [H.ship, H.suits, H.board, H.crew, H.tapes, H.paper, HOW_TO_PLAY.title, 'MUSIC ON']
for (const text of [...Object.values(H), HOW_TO_PLAY.tv.step.verb, HOW_TO_PLAY.tv.step.what, HOW_TO_PLAY.tv.step.keys, HOW_TO_PLAY.tv.tapes]) {
  assert.ok(typeof text === 'string' && text.length > 0)
  assert.ok(!/[\u2013\u2014]/.test(text), `no dashes: ${text}`)
}
for (const text of [H.play, H.launch, H.ship, H.suits, H.board, H.crew, H.tapes, H.paper]) assert.equal(text, text.toUpperCase(), `a button is in capitals: ${text}`)
for (const text of [H.firing, H.wait, H.empty, H.one, H.many.replace('{0}', '999') + H.golden.replace('{0}', '99')]) assert.ok(text.length <= 28, `a button's note is a few words: ${text}`)
assert.ok(HOW_TO_PLAY.tv.step.what.length <= Math.max(...HOW_TO_PLAY.steps.map((step) => step.what.length)), 'the TV\'s step is no longer than the longest of the others, so the sheet still fits')
assert.ok(HOW_TO_PLAY.tv.tapes.length <= HOW_TO_PLAY.notes[2].text.length + 4, 'nor is its note about the tapes')
assert.ok(/TV/.test(HOW_TO_PLAY.tv.step.what) && HOW_TO_PLAY.tv.step.what.includes(H.play) && !/GO OUTSIDE/i.test([HOW_TO_PLAY.tv.step.what, H.busy, H.nothing].join(' ')) && !/dome|dock/i.test(HOW_TO_PLAY.tv.step.what), 'and says where everything is now')
console.log('PASS: the menu\'s words are short, in capitals where they are buttons, and HOW TO PLAY has a last step for the TV')

// ---- helpers --------------------------------------------------------------------------------------
const BIG = { w: 1920, h: 1080 }
const part = (s, key) => find(s.page(), (n) => n.props.key === key)[0]
const page = (s) => labels(s.page())
const step = (s, seconds) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) s.tick(0.05) }
const withHouse = (s) => {
  const house = { started: 0, cut: 0, ended: 0 }
  s.ui.houseUi.start = () => { house.started++; return true }
  s.ui.houseUi.toTv = () => { house.cut++ }
  s.ui.houseUi.end = () => { house.ended++ }
  return house
}
/** the scene as it runs, at the TV's menu: ENTER, skip the walk, and long enough for the menu to take a press */
const atTv = (canvas = BIG, chapter = 0) => {
  const s = scene(canvas, { opener: true, hub: true })
  const house = withHouse(s)
  const pod = { asked: 0, takes: true }
  s.ui.hud.onPlay = () => { pod.asked++; return pod.takes }
  const bay = { asked: 0 }
  s.ui.kudosHud.onLaunch = () => { bay.asked++ }
  const board = { asked: 0 }
  s.ui.hud.onBoard = () => { board.asked++ }
  s.story(chapter, 0)
  s.tick(0.6); s.press('E')
  s.until(() => house.started > 0, 2, 'the street')
  s.tick(0.6); s.press('F'); s.tick(0.6)
  assert.ok(part(s, 'menu'), 'the menu')
  return { s, house, pod, bay, board }
}
/** which of the menu's buttons the keys are on: the one with an edge that shows */
const picked = (s) => find(part(s, 'menu'), (n) => 'onMouseDown' in n.props && n.props.uiTransform.borderColor && n.props.uiTransform.borderColor.a !== 0).map((n) => n.props.key).join()
const under = (s) => labels(part(s, 'line')).join(' ')
const slip = (s) => labels(part(s, 'kicker')).join(' ')
const frame = (node) => node.props.uiBackground.texture.src.replace('images/ui/', '').replace('.png', '')
/** The pieces of the news that hold words, each held to its own box (the ticker's lines run off the screen on purpose). */
const fits = (s, what) => {
  const problems = []
  for (const key of ['menu', 'lower', 'hub-page', 'live']) {
    const piece = part(s, key)
    if (piece) measure(piece, `${what} ${key}`, problems)
  }
  return problems.join('\n')
}

// ---- the menu -------------------------------------------------------------------------------------
{
  const { s, house, pod, bay } = atTv()
  assert.ok(s.ui.hubUi.on && s.ui.startUi.open && s.ui.zoomUi.active && s.locked(), 'the TV has the screen and the player is held')
  assert.equal(s.pointer.locked, false, 'the pointer is asked for, so the buttons can be clicked')
  assert.ok(s.ui.hubUi.atMenu() && s.ui.hubUi.home())
  const ticker = labels(part(s, 'ticker'))
  const menu = labels(part(s, 'menu'))
  assert.equal(menu.join('|'), ['', H.play, OPENER.news.notes.outside, H.launch, H.wait, ...SMALL, H.hint].join('|'), 'the kudos, then PLAY, launch, and what the dock held, a button each')
  assert.equal(H.play, 'PLAY', 'the way into a round is called what a game calls it')
  assert.ok(!page(s).includes(OPENER.news.next) && !page(s).includes(WITNESSES.button), 'with no heading over the buttons, and nothing called GO OUTSIDE')
  assert.ok(!menu.includes(OPENER.menu.paper) && !menu.includes(OPENER.news.notes.guide), 'the opening\'s three big buttons are not what is on it')
  assert.ok(page(s).includes(OPENER.menu.says) && !ticker.includes(OPENER.menu.says), 'the anchor says what the county office says, as on any morning')
  assert.equal(picked(s), 'outside', 'the keys start on PLAY, which is what E has always done here')
  assert.equal(s.ducks[s.ducks.length - 1], 0.3, 'the music comes on, low behind the broadcast')
  // what the player has, once the server has said
  busy(s)
  assert.equal(labels(part(s, 'menu'))[0], '1,240 KUDOS')
  assert.ok(labels(part(s, 'menu')).includes('5 cows aboard, 1 golden'), 'LAUNCH ALL COWS says what is in the cargo bay')
  s.ui.kudosHud.cargo = 1; s.ui.kudosHud.rare = 0
  assert.ok(labels(part(s, 'menu')).includes(H.one))
  s.ui.kudosHud.cargo = 0
  assert.ok(labels(part(s, 'menu')).includes(H.empty))
  assert.equal(frame(part(s, 'launch')), 'tile', 'and is drawn dead when there is nothing to launch')
  s.ui.kudosHud.cargo = 5
  assert.equal(frame(part(s, 'launch')), 'button')
  s.ui.kudosHud.launching = true
  assert.ok(labels(part(s, 'menu')).includes(H.firing) && frame(part(s, 'launch')) === 'tile')
  s.ui.kudosHud.launching = false

  // the keys: two wide buttons one under the other, then two to a row
  const walk = (keys) => keys.split('').map((k) => { s.press(k); return picked(s) }).join()
  assert.equal(walk('SSDSAWWWW'), 'launch,ship,suits,crew,board,ship,launch,outside,outside')
  assert.equal(walk('SSSSS'), 'launch,ship,board,tapes,guide', 'down the left of the grid')
  assert.equal(walk('SDDSAW'), 'guide,music,music,music,guide,tapes', 'and it stops at the edges')
  assert.equal(walk('DWWW'), 'paper,crew,suits,launch', 'and from the top row it is LAUNCH ALL COWS whichever side')
  assert.equal(walk('AD'), 'launch,launch', 'A and D do nothing on the wide buttons')
  // a button the pointer is over is the one the keys go on from
  part(s, 'crew').props.onMouseEnter()
  assert.equal(picked(s), 'crew')
  assert.equal(walk('A'), 'board')
  part(s, 'board').props.onMouseLeave()

  // E presses the one the keys are on
  s.press('W'); s.press('W')
  assert.equal(picked(s), 'launch')
  s.press('E')
  assert.equal(bay.asked, 1, 'LAUNCH ALL COWS asks the ship')
  s.ui.kudosHud.launching = true
  s.press('E')
  assert.equal(bay.asked, 1, 'once')
  s.press('W'); s.press('E')
  assert.ok(part(s, 'menu') && pod.asked === 0, 'and nobody goes outside while the cows are on their way')
  s.ui.kudosHud.launching = false
  // nothing to launch: it says so, under the anchor
  s.ui.kudosHud.cargo = 0
  s.press('S'); s.press('E')
  assert.equal(bay.asked, 1)
  assert.equal(under(s), H.nothing)
  s.ui.kudosHud.cargo = 5

  // MUSIC goes round
  const music = []
  s.ui.hubUi.note = ''
  for (let i = 0; i < 3; i++) { part(s, 'music').props.onMouseDown(); music.push(labels(part(s, 'music')).join()) }
  assert.equal(new Set(music).size >= 1 && music.every((label) => /^MUSIC (ON|LOW|OFF)$/.test(label)), true, `MUSIC says its setting: ${music.join()}`)
  assert.ok(part(s, 'menu'), 'and stays on the menu')
  assert.equal([house.started, house.ended].join(), '1,0')
}
console.log('PASS: the menu is PLAY, LAUNCH ALL COWS and eight small buttons; W, S, A and D move between them, E presses one, and LAUNCH ALL COWS says what is aboard and asks once')

// ---- the pages ------------------------------------------------------------------------------------
{
  const { s, board } = atTv(BIG, 2)
  busy(s)
  const titles = { ship: 'SHIP UPGRADES', suits: 'CREW SUITS', board: 'THIS WEEK', crew: 'THE CREW' }
  for (const [id, title] of Object.entries(titles)) {
    part(s, id).props.onMouseDown()
    const sheet = part(s, 'hub-page')
    assert.ok(sheet && !part(s, 'menu') && part(s, 'dim'), `${id}: its page is up, over the broadcast gone dim, and the menu is gone`)
    assert.ok(labels(sheet).includes(title) && labels(sheet).includes('1,240 KUDOS') && labels(sheet).includes('BACK  (F)'), `${id}: its name, the kudos and the way back`)
    assert.ok(part(s, 'anchor') && part(s, 'ticker'), 'the news is still on behind it')
    assert.ok(!s.ui.hubUi.atMenu() && s.ui.hubUi.home(), 'a page is not the menu, but it is still the TV')
    s.press('E'); s.press('S'); s.press('W')
    assert.ok(part(s, 'hub-page') && labels(part(s, 'hub-page')).includes(title), 'E and the menu\'s keys do nothing on a page')
    s.press('F')
    assert.ok(part(s, 'menu') && !part(s, 'hub-page') && !part(s, 'dim'), 'F goes back')
    assert.equal(picked(s), id, 'to the button it was opened from')
    s.press('E')
    assert.ok(part(s, 'hub-page'), 'E opens it again')
    button(part(s, 'hub-page'), 'BACK  (F)').props.onMouseDown()
    assert.ok(part(s, 'menu') && !part(s, 'hub-page'), 'and so does its button')
  }
  assert.equal(board.asked, 2, 'opening BOARD asks where this pilot stands')
  // SHIP fits a part, SUITS claims a suit: the dock's own handlers
  const fitted = [], claimed = []
  s.ui.kudosHud.onFit = (id) => fitted.push(id)
  s.ui.kudosHud.onClaim = (id) => claimed.push(id)
  part(s, 'ship').props.onMouseDown()
  const fit = find(part(s, 'hub-page'), (n) => 'onMouseDown' in n.props && n.props.key !== 'hub-back' && labels(n).some((text) => /FIT|KUDOS/.test(text)))
  assert.ok(fit.length >= 1, 'SHIP has parts to fit')
  fit[0].props.onMouseDown()
  assert.equal(fitted.length, 1, 'and fitting one asks the ship')
  s.press('F')
  part(s, 'suits').props.onMouseDown()
  assert.ok(labels(part(s, 'hub-page')).some((text) => /GREEN ALIEN SUIT/.test(text)), 'SUITS has the suits the kudos buy')
  s.press('F')
  // gold while there is something to do behind it
  assert.equal([frame(part(s, 'ship')), frame(part(s, 'suits'))].join(), 'button-gold,button-gold', 'SHIP and SUITS are gold while the kudos reach something')
  s.ui.kudosHud.kudos = 0
  assert.equal([frame(part(s, 'ship')), frame(part(s, 'suits')), frame(part(s, 'board')), frame(part(s, 'crew'))].join(), 'tile,tile,tile,tile', 'and not otherwise')

  // THE CREW: what each of the three says, from the first cow to the chapter filed last
  part(s, 'crew').props.onMouseDown()
  const said = () => CAST.map((member) => lineFor(member.id, clue)).filter(Boolean)
  let clue = 2
  for (const line of said()) assert.ok(labels(part(s, 'hub-page')).some((text) => text.includes(line)), `the newest clues are up: ${line}`)
  for (const member of CAST) assert.ok(labels(part(s, 'hub-page')).includes(member.label))
  s.press('A'); clue = 1
  for (const line of said()) assert.ok(labels(part(s, 'hub-page')).some((text) => text.includes(line)), `A is earlier: ${line}`)
  s.press('A'); s.press('A'); s.press('A'); clue = 0
  for (const line of said()) assert.ok(labels(part(s, 'hub-page')).some((text) => text.includes(line)), 'and stops at the beginning')
  s.press('D'); s.press('D'); s.press('D'); s.press('D'); clue = 2
  for (const line of said()) assert.ok(labels(part(s, 'hub-page')).some((text) => text.includes(line)), 'D is later, and stops at the chapter filed last')
  for (const member of CAST) for (let chapter = 3; chapter <= CHAPTERS.length; chapter++) {
    const later = lineFor(member.id, chapter)
    if (later && later !== lineFor(member.id, 2)) assert.ok(!labels(part(s, 'hub-page')).some((text) => text.includes(later)), 'nothing is told before its chapter')
  }
  s.press('F')
  assert.ok(part(s, 'menu'))
}
console.log('PASS: SHIP, SUITS, BOARD and THE CREW are pages over the broadcast with the dock\'s own handlers, F or BACK returns to the button they came from, and the crew\'s clues stop at the chapter filed last')

// ---- going outside, and coming back -----------------------------------------------------------------
{
  const { s, house, pod } = atTv(BIG, 1)
  busy(s)
  const before = s.said.length
  s.press('E')
  assert.ok(s.sounds.includes('ship') && !part(s, 'menu'), 'E on PLAY: the ship comes, as it always has')
  s.until(() => !s.ui.startUi.open, 8, 'the TV letting go')
  assert.equal(pod.asked, 1, 'and the pod is asked to take them up, once')
  assert.equal([s.ui.startUi.open, s.ui.startUi.arriving, s.ui.zoomUi.active, house.ended].join(), 'false,false,false,1', 'the screen and the camera are given up for it')
  assert.equal(s.ui.zoomUi.white, 1, 'under a white that clears by itself')
  assert.equal(s.page(), null, 'nothing of the TV is drawn')
  assert.ok(s.locked(), 'and the player is not let loose on the deck meanwhile')
  assert.equal(s.ducks[s.ducks.length - 1], null, 'the music is the round\'s')
  assert.ok(!s.ui.hubUi.atMenu() && !s.ui.hubUi.home())
  // a round: nothing here moves by itself, whatever is pressed
  s.ui.zoomUi.active = false
  s.ui.hud.mode = 'playing'
  for (const k of ['E', 'F', 'W', 'S', 'A', 'D']) s.press(k)
  step(s, 30)
  assert.equal([s.page(), pod.asked, house.started].join(), ',1,1')
  // nothing of the ship's dock is ever drawn: not in the moment between the pod and the pasture either
  s.ui.hud.mode = 'hidden'; s.ui.zoomUi.white = 0
  const loose = labels(s.everything())
  assert.equal(loose.join('|'), '', `with the screen nobody's, nothing is drawn: ${loose.join('|')}`)
  // a toast up there is a toast
  s.ui.toast('Halfway.', 5)
  assert.ok(labels(s.everything()).includes('Halfway.'))

  // BACK TO THE TV
  const score = 'You scored 4,200 with 12 cows. They appear to be enjoying it.'
  s.ui.hubUi.toMenu(score)
  assert.ok(s.ui.startUi.open && s.ui.zoomUi.active && s.locked() && s.ui.hubUi.atMenu(), 'the TV has the screen again')
  assert.equal([house.started, house.cut].join(), '2,2', 'the camera is put straight on the TV (as it was when the walk was skipped): nobody walks up to the house again')
  assert.ok(part(s, 'menu') && part(s, 'anchor'), 'the news is still on')
  assert.equal(under(s), score, 'and what the round came to is the line under the anchor')
  assert.ok(!labels(s.everything()).includes('Halfway.'), 'what was being said up there has not followed them home')
  assert.equal(s.said.slice(before).filter(Boolean).length, 0, 'the narrator does not say his line again')
  assert.equal(s.pointer.locked, false)
  assert.equal(picked(s), 'outside')
  s.press('E')
  assert.equal(pod.asked, 1, 'the press that ended the round is not a press here')
  step(s, 0.3)
  assert.ok(part(s, 'news').props.uiTransform.opacity > 0 && part(s, 'menu').props.uiTransform.opacity === 1, 'the picture comes back up; the menu is there at once')
  step(s, 13)
  assert.equal(under(s), `CHAPTER 2 OF ${CHAPTERS.length}:  ${CHAPTERS[1].goal}  (0 / ${CHAPTERS[1].need})`, 'when that has been read, the line is what to do next')
  assert.ok(page(s).includes(OPENER.news.again), 'under the headline a returning player gets')

  // a toast at the TV is the anchor's line, not a box over the news
  s.ui.toast('Daily target reached.', 6)
  assert.equal(under(s), 'Daily target reached.')
  assert.ok(!labels(s.everything()).slice(0, labels(s.everything()).indexOf(OPENER.news.live)).includes('Daily target reached.'), 'and is not drawn under the TV as well')
  step(s, 7)
  assert.ok(under(s).startsWith('CHAPTER 2'))
  // a long one is cut to what the strip holds
  s.ui.toast('The scanners report: ' + 'cows, '.repeat(90), 6)
  assert.ok(under(s).endsWith('...') && under(s).length < 400)
  assert.equal(fits(s, 'long note'), '')
  s.ui.hubUi.noteLeft = 0

  // again: and this time the pod cannot take them
  pod.takes = false
  step(s, 0.6); s.press('E')
  s.until(() => pod.asked === 2, 8, 'the pod being asked again')
  s.tick(0.05)
  assert.ok(s.ui.startUi.open && part(s, 'menu'), 'the TV is still on')
  assert.equal(under(s), H.busy, 'and says why they are still in front of it')
  assert.equal([house.started, house.ended].join(), '3,2')
}
console.log('PASS: PLAY hands the player to the pod and gives up the screen, a round hands them back to the menu with its line under the anchor, a toast at the TV is that line, and no dock is ever drawn')

// ---- LAUNCH ALL COWS: the TV steps aside for the shot ------------------------------------------------
{
  const { s, house } = atTv(BIG, 1)
  assert.equal(s.ui.hubUi.leave(), true, 'the TV gives the screen to a shot when asked')
  assert.equal([s.ui.startUi.open, s.ui.zoomUi.active, house.ended, s.page()].join(), 'false,false,1,')
  assert.equal(s.ui.hubUi.leave(), false, 'it has nothing to give twice')
  s.ui.hubUi.toMenu('The black hole ate 9 cows. +9 KUDOS')
  assert.equal(under(s), 'The black hole ate 9 cows. +9 KUDOS')
  // from a page, and from the paper
  step(s, 0.6)
  part(s, 'ship').props.onMouseDown()
  assert.equal(s.ui.hubUi.leave(), true)
  s.ui.hubUi.toMenu('')
  assert.ok(part(s, 'menu') && !part(s, 'hub-page'), 'a page that was up is not up afterwards')
  step(s, 0.6)
  part(s, 'paper').props.onMouseDown()
  assert.equal(s.ui.hubUi.leave(), true)
  s.ui.hubUi.toMenu('')
  assert.ok(part(s, 'menu'))
  // not while the tapes are out over it
  step(s, 0.6)
  part(s, 'tapes').props.onMouseDown()
  assert.equal(s.ui.hubUi.leave(), false, 'the tapes are laid out over the TV: the shot is not started under them')
}
// ...and client/game.ts, which asks: the piece of it that answers the server, run against stubs
const js = (code) => ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText
const slice = (source, from, to) => {
  const a = source.indexOf(from), b = source.indexOf(to, a)
  assert.ok(a >= 0 && b > a, `still has ${from} .. ${to}`)
  return source.slice(a, b)
}
const game = read('src/client/game.ts')
{
  const machine = (leaves = true) => {
    const m = { said: [], shots: [], played: [], locks: [], home: [], left: 0 }
    m.context = vm.createContext({
      kudosHud: { launching: true }, setInputLocked: (on) => m.locks.push(on),
      hubUi: { on: true, leave: () => { m.left++; return leaves }, toMenu: (note) => m.home.push(note) },
      hud: { mode: 'hidden', feed: { state: 'none', cows: 0, golden: 0, kudos: 0 }, results: { saved: '' } },
      run: { cows: 12, rare: 0 }, GOLDEN: { multiplier: 5 }, phase: 'idle', phaseTime: 0,
      t: (text, ...args) => args.reduce((out, a, i) => out.split(`{${i}}`).join(String(a)), text),
      toast: (text) => m.said.push(text), playGlobal: (src) => m.played.push(src), SFX: { ringChime: 'chime' },
      camera: true,
      startVolley: (count, golden, kudos, done, live) => { if (!m.context.camera) return false; m.shots.push({ count, golden, kudos, done, live }); return true }
    })
    vm.runInContext(js(slice(game, '/** Seconds FEED THE BLACK HOLE has been waiting', '/** The keys 1 to 4')), m.context)
    return m
  }
  const m = machine()
  m.context.onBayFed({ cows: 160, golden: 5, kudos: 180 })
  assert.equal([m.context.kudosHud.launching, m.left, m.shots.length, m.locks.length, m.home.length, m.said.length].join(), 'false,1,1,0,0,0', 'the TV lets go, the shot starts, and nobody\'s controls are touched: they are the TV\'s')
  assert.equal(m.shots[0].live(), true)
  m.context.phase = 'pickup'
  assert.equal(m.shots[0].live(), false, 'the shot ends if a round starts under it')
  m.context.phase = 'idle'
  m.shots[0].done()
  assert.equal([m.home.join(), m.played.join(), m.said.length].join('|'), 'The black hole ate 160 cows. +180 KUDOS|chime|0', 'then the TV is on again, saying what was paid')
  // no camera for it: straight back to the menu with the line
  const blind = machine()
  blind.context.camera = false
  blind.context.onBayFed({ cows: 1, golden: 0, kudos: 1 })
  assert.equal([blind.left, blind.home.join(), blind.said.length].join('|'), '1|The black hole ate 1 cow. +1 KUDOS|0')
  // the TV cannot let go (the tapes are out): it is only said, which at the TV is the anchor's line
  const stuck = machine(false)
  stuck.context.onBayFed({ cows: 9, golden: 0, kudos: 9 })
  assert.equal([stuck.shots.length, stuck.home.length, stuck.said.join()].join('|'), '0|0|The black hole ate 9 cows. +9 KUDOS')
  // answered after they went up: said, as a toast over the round
  const gone = machine()
  gone.context.phase = 'arriving'
  gone.context.onBayFed({ cows: 9, golden: 0, kudos: 9 })
  assert.equal([gone.left, gone.shots.length, gone.said.join()].join('|'), '0|0|The black hole ate 9 cows. +9 KUDOS')
  // the results, when the server fed nothing, point at the TV's button
  const none = machine()
  none.context.phase = 'results'
  none.context.setFeed('sending')
  none.context.onFed({ cows: 0, golden: 0, kudos: 0 })
  assert.equal(none.context.hud.results.saved, 'Those cows are in the cargo bay now. LAUNCH ALL COWS on the TV feeds them.')
}
console.log('PASS: the TV gives the screen to the cows\' shot from the menu, a page or the paper (not from under the tapes) and has it back with what was paid; with no camera or no screen to give it is simply said')

// ---- the tapes --------------------------------------------------------------------------------------
{
  const { s } = atTv(BIG, 0)
  step(s, 1)
  assert.equal(frame(part(s, 'tapes')), 'button-gold', 'TAPES is gold while there is one not played')
  assert.ok(!labels(s.everything()).some((text) => /^1\b.*PLAY/.test(text)), 'and nothing is offered at the foot of the TV')
  part(s, 'tapes').props.onMouseDown()
  assert.ok(s.deck.tapeUi.open, 'TAPES lays them out')
  s.until(() => s.deck.tapeUi.shown >= 1, 3, 'the bench coming up')
  const all = s.everything()
  const order = all.children.filter((c) => c && c.type)
  assert.ok(labels(order[order.length - 1]).length > 0 && !labels(order[order.length - 1]).includes(OPENER.news.live), 'over the TV, not under it: the bench is the last thing drawn')
  for (const k of ['W', 'S', 'A', 'D']) s.press(k)
  assert.ok(s.deck.tapeUi.open && !part(s, 'hub-page'), 'the menu\'s keys are the bench\'s while it is out')
  s.press('F')
  s.until(() => s.deck.tapeUi.shown <= 0, 3, 'the bench going')
  assert.ok(part(s, 'menu') && s.ui.hubUi.atMenu() && s.locked() && s.ui.zoomUi.active && s.ui.startUi.open, 'F puts them away: the TV still has the screen and the player is still held')
  // play one
  part(s, 'tapes').props.onMouseDown()
  step(s, 0.5)
  s.press('E')
  assert.ok(s.deck.tapeUi.playing >= 0 && !s.deck.tapeUi.open, 'E plays the one picked, and puts the bench away')
  s.until(() => s.deck.tapeUi.shown <= 0, 3, 'the bench going')
  step(s, 0.2)
  const playing = s.deck.nowPlaying()
  assert.ok(playing && playing.title, 'a tape is in the recorder')
  assert.equal(slip(s), playing.title.toUpperCase().slice(0, slip(s).length), 'its name is on the slip over the headline')
  assert.ok(labels(part(s, 'menu')).includes(H.stop) && !labels(part(s, 'menu')).includes(H.hint), 'and the menu says how to stop it')
  assert.ok(!labels(s.everything()).slice(labels(s.everything()).lastIndexOf(H.stop) + 1).length, 'with no card of its own at the foot of the screen')
  // what is being said is under the anchor
  s.until(() => { const now = s.deck.nowPlaying(); return !!(now && now.text) }, 30, 'the tape\'s first line')
  const now = s.deck.nowPlaying()
  assert.ok(under(s).includes(now.text.slice(0, 20)), `under the anchor: ${under(s)}`)
  // it plays on behind a page and the paper
  part(s, 'board').props.onMouseDown()
  step(s, 1)
  assert.ok(s.deck.tapeUi.playing >= 0)
  s.press('F')
  // 1 stops it
  s.press('1')
  assert.equal(s.deck.tapeUi.playing, -1, '1 stops the tape')
  assert.ok(labels(part(s, 'menu')).includes(H.hint) && slip(s) === OPENER.news.kicker)
  // going outside stops one that is playing
  part(s, 'tapes').props.onMouseDown()
  step(s, 0.5); s.press('E')
  s.until(() => s.deck.tapeUi.shown <= 0, 3, 'the bench going')
  assert.ok(s.deck.tapeUi.playing >= 0)
  assert.equal(s.ui.hubUi.leave(), true)
  s.tick(0.05)
  assert.equal(s.deck.tapeUi.playing, -1, 'a tape does not play on over a round')
}
console.log('PASS: TAPES lays the bench out over the TV, a tape that plays is named on the slip and printed under the anchor, 1 stops it, and it stops when the player goes outside')

// ---- the paper and HOW TO PLAY ------------------------------------------------------------------------
{
  const { s, pod } = atTv(BIG, 3)
  // a chapter was filed while they were out
  s.ui.hubUi.leave()
  s.story(4, 0)
  s.ui.hubUi.toMenu('')
  s.tick(0.05)
  assert.equal(s.sounds.filter((sound) => sound === 'chime').length, 1, 'a chapter filed is heard when they are back at the menu')
  step(s, 1)
  assert.equal(s.sounds.filter((sound) => sound === 'chime').length, 1, 'once')
  assert.equal(slip(s), H.filed.replace('{0}', '4'), 'and is the news')
  assert.ok(page(s).includes(EDITIONS[editionFor(4)].headline.toUpperCase()) || page(s).includes(EDITIONS[editionFor(4)].headline), 'with its front page\'s headline')
  assert.equal(frame(part(s, 'paper')), 'button-gold', 'PAPER is gold until it is read')
  assert.ok(!labels(s.everything()).some((text) => /NEW FRONT PAGE ON THE DOCK/.test(text)), 'and there is no note about a dock')
  part(s, 'paper').props.onMouseDown()
  step(s, 1.5)
  assert.ok(!part(s, 'menu') && !s.ui.storyHud.unread, 'the paper is on the table, and read')
  assert.ok(page(s).some((text) => text.includes(EDITIONS[editionFor(4)].headline)), 'at the newest edition')
  assert.ok(s.ui.hubUi.home() && !s.ui.hubUi.atMenu())
  // A and D leaf through what has been filed
  s.press('A')
  assert.ok(page(s).some((text) => text.includes(EDITIONS[editionFor(4) - 1].headline)), 'A is the edition before')
  for (let i = 0; i < 9; i++) s.press('A')
  assert.ok(page(s).some((text) => text.includes(EDITIONS[0].headline)), 'back to the first')
  for (let i = 0; i < 9; i++) s.press('D')
  assert.ok(page(s).some((text) => text.includes(EDITIONS[editionFor(4)].headline)) && !page(s).some((text) => editionFor(4) + 1 < EDITIONS.length && text.includes(EDITIONS[editionFor(4) + 1].headline)), 'and no further than the newest')
  s.press('F')
  assert.ok(part(s, 'menu'), 'F puts it down')
  assert.equal(frame(part(s, 'paper')), 'tile')
  assert.equal(slip(s), OPENER.news.kicker)
  // from the table, E still goes outside, and the button there has the menu's name for it
  step(s, 0.6)
  part(s, 'paper').props.onMouseDown()
  step(s, 1.5)
  assert.ok(page(s).includes(H.play) && !page(s).includes(WITNESSES.button), 'the paper\'s button is PLAY too')
  s.press('E')
  s.until(() => pod.asked === 1, 8, 'the pod being asked')
  assert.ok(!s.ui.startUi.open)
  s.ui.hubUi.toMenu('')
  step(s, 0.6)

  // HOW TO PLAY: the TV's own last step, and back to the menu
  part(s, 'guide').props.onMouseDown()
  const sheet = page(s)
  assert.ok(sheet.includes(HOW_TO_PLAY.tv.step.verb) && sheet.some((text) => text.includes(HOW_TO_PLAY.tv.step.what)) && sheet.some((text) => text.includes(HOW_TO_PLAY.tv.tapes)), 'its last step is the TV')
  assert.ok(!sheet.includes(HOW_TO_PLAY.steps[3].verb) && !sheet.some((text) => text.includes(HOW_TO_PLAY.notes[2].text)), 'not the ship')
  step(s, 1); s.press('F')
  assert.ok(part(s, 'menu'), 'and it is put down onto the menu')
  // the ending is the paper, opened from the menu
  s.story(CHAPTERS.length, 0)
  step(s, 1)
  assert.ok(!part(s, 'menu') && page(s).some((text) => text.includes(EDITIONS[EDITIONS.length - 1].headline)), 'the last chapter opens the last edition by itself')
  step(s, 1.5); s.press('F')
  assert.ok(part(s, 'menu'))
  assert.equal(under(s), H.closed, 'and the line under the anchor says the case is closed')
}
console.log('PASS: a chapter filed is the news until PAPER is read, the paper leafs through every edition filed and goes back to the menu, HOW TO PLAY ends on the TV, and the ending opens at the menu')

// ---- every screen -----------------------------------------------------------------------------------
{
  let drawn = 0
  const box = (node) => ({ left: node.props.uiTransform.position.left, top: node.props.uiTransform.position.top, w: node.props.uiTransform.width, h: node.props.uiTransform.height })
  for (const canvas of SCREENS) {
    const where = `${canvas.w}x${canvas.h}`
    const { s } = atTv(canvas, 2)
    busy(s)
    const check = (what, whole = false) => {
      const problems = []
      if (whole) measure(s.page(), `${where} ${what}`, problems)
      assert.equal(whole ? problems.join('\n') : fits(s, `${where} ${what}`), '', `${where}: ${what} fits`)
      drawn++
    }
    // the menu: on the screen, clear of the ticker and of what is under the anchor
    const tall = canvas.h > canvas.w
    const menu = box(part(s, 'menu')), ticker = box(part(s, 'ticker')), lower = box(part(s, 'lower')), live = box(part(s, 'live'))
    assert.ok(menu.left >= 0 && menu.left + menu.w <= canvas.w + 0.5 && menu.top >= 0 && menu.top + menu.h <= canvas.h + 0.5, `${where}: the menu is on the screen (${menu.top.toFixed(0)} + ${menu.h.toFixed(0)})`)
    if (tall) assert.ok(menu.top >= ticker.top + ticker.h - 0.5, `${where}: the menu is under the ticker`)
    else {
      assert.ok(menu.top + menu.h <= ticker.top + 0.5, `${where}: the menu is over the ticker (${(menu.top + menu.h).toFixed(0)} against ${ticker.top.toFixed(0)})`)
      assert.ok(lower.left + lower.w <= menu.left + 0.5, `${where}: and beside what is under the anchor`)
    }
    for (const id of ['outside', 'launch', 'ship', 'suits', 'board', 'crew', 'tapes', 'paper', 'guide', 'music']) {
      const b = part(s, id).props.uiTransform
      assert.ok(b.height >= 32 && b.width >= 64, `${where}: ${id} is big enough to be a framed button (${b.width.toFixed(0)} x ${b.height.toFixed(0)})`)
    }
    check('the menu')
    // the longest thing there is to say under the anchor still leaves LIVE alone
    s.ui.toast('The scanners report: ' + 'cows, '.repeat(90), 6)
    const long = box(part(s, 'lower'))
    assert.ok(long.top >= live.top + live.h - 0.5, `${where}: four lines under the anchor stay under LIVE (${long.top.toFixed(0)} against ${(live.top + live.h).toFixed(0)})`)
    check('a long note')
    s.ui.hubUi.noteLeft = 0
    // a chapter filed, a tape's name: the slip holds them
    s.ui.storyHud.unread = true
    check('a chapter filed')
    s.ui.storyHud.unread = false
    // each page: on the screen, over the ticker on a wide one
    for (const id of ['ship', 'suits', 'board', 'crew']) {
      part(s, id).props.onMouseDown()
      const sheet = part(s, 'hub-page').props.uiTransform
      const top = sheet.position.top, left = sheet.position.left
      assert.ok(left >= 0 && left + sheet.width <= canvas.w + 0.5 && top >= 0, `${where}: ${id} is on the screen`)
      if (typeof sheet.height === 'number') assert.ok(top + sheet.height <= (tall ? canvas.h : ticker.top) + 0.5, `${where}: ${id} ends over the ticker`)
      check(id)
      s.press('F')
    }
    // HOW TO PLAY and the paper
    part(s, 'guide').props.onMouseDown()
    check('HOW TO PLAY', true)
    step(s, 1); s.press('F'); step(s, 0.6)
    part(s, 'paper').props.onMouseDown()
    step(s, 1.5)
    assert.ok(!part(s, 'menu'), 'the paper is up')
    check('the paper', true)
    s.press('F')
    assert.ok(part(s, 'menu'), `${where}: back at the menu`)
  }
  console.log(`PASS: ${drawn} screens of it (the menu, a long line, a chapter filed, four pages, HOW TO PLAY and the paper, on ${SCREENS.length} screens) fit, with the menu clear of the ticker and every button big enough to frame`)
}

// ---- the wiring -------------------------------------------------------------------------------------
{
  const index = read('src/index.ts')
  assert.match(index, /const TV_MENU: boolean = true/, 'the scene runs with the TV as its menu')
  assert.match(index, /function initClient\(\) \{\s*hubUi\.on = TV_MENU\s*initLanguage\(\)\s*initUi\(StartScreen, TapeLayer\)/, 'set before anything is drawn')
  assert.match(index, /if \(!TV_MENU\) createArrivalBeam\(\)/, 'and no beam sets anybody down on the deck')
  // the round hands back to the TV, however it is left
  assert.match(game, /releasePod\(\)\s*void movePlayerTo\(\{ newRelativePosition: sceneToWorld\(Vector3\.create\(LANDING\.x, 0\.2, LANDING\.z\)\)[^\n]*\n\s*\/\/[^\n]*\n\s*if \(hubUi\.on\) hubUi\.toMenu\(message\)\s*else if \(message\) toast\(message, 8\)/, 'every way out of a round ends at the TV, with its line')
  assert.equal((game.match(/returnToDome\(/g) || []).length >= 5, true, 'and they all go through the one place')
  assert.match(game, /if \(phase !== 'idle' \|\| kudosHud\.launching \|\| kudosHud\.cargo <= 0 \|\| volleyBusy\(\) \|\| \(hubUi\.on \? !hubUi\.atMenu\(\) : zoomUi\.active\)\) return/, 'LAUNCH ALL COWS is pressed at the menu, where the screen is the TV\'s')
  assert.match(game, /if \(!hubUi\.on && InputModifier\.has\(engine\.PlayerEntity\)\) InputModifier\.deleteFrom\(engine\.PlayerEntity\)\s*inputLocked = false/, 'a player found up at the pasture after a restart is brought down, and stays held: the opening is on')
  // nobody else is in the ship's shots, and there is no sign on the deck
  assert.match(game, /if \(hubUi\.on\) \{\s*const solo = \(dt: number\) => \{\s*const me = \(getPlayer\(\)\?\.userId \|\| ''\)\.toLowerCase\(\)\s*if \(!me\) return\s*engine\.removeSystem\(solo\)\s*const soloArea = engine\.addEntity\(\)/, 'once the player\'s own id is known')
  assert.match(game, /modifiers: \[AvatarModifierType\.AMT_HIDE_AVATARS, AvatarModifierType\.AMT_HIDE_NAMETAGS, AvatarModifierType\.AMT_DISABLE_PASSPORTS\],\s*excludeIds: \[me\]/, 'every avatar on the ship but their own is hidden')
  assert.match(game, /sealPod\(\)\s*\}\)\s*\/\/[^\n]*\n\s*if \(hubUi\.on\) return\s*\n\s*\/\/ Giant pink 3D "PLAY ME!/, 'and the PLAY ME sign is not built')
  const onboarding = read('src/client/onboarding.ts')
  assert.ok(onboarding.includes('visible = !hubUi.on && !onboarding.completed') && onboarding.includes('const visible=!hubUi.on&&target'), 'nor are the guide\'s badge, sign and lights shown')
  // nothing is carried by hand
  const cargo = read('src/client/cargo.ts')
  assert.match(cargo, /function pickUp\(cow: PenCow\) \{\s*if \(hubUi\.on\) return/)
  assert.match(cargo, /function onLaunchClick\(\) \{\s*if \(hubUi\.on\) return/)
  assert.match(cargo, /pickupHud\.load = false\s*if \(hubUi\.on\) return/, 'no cow is picked up or fired by hand, and nothing offers to')
  assert.match(cargo, /if \(data\.text\) toast\(t\(hubUi\.on \? tvLine\(data\.text\) : data\.text\), 7\)/)
  {
    const box = vm.createContext({})
    vm.runInContext(js(slice(cargo, 'const tvLine', 'function pickUp')) + '\nthis.tvLine = tvLine', box)
    const server = read('src/server/kudosServer.ts')
    const lines = [...server.matchAll(/'([^'\n]*Carry one to the launcher[^'\n]*)'|`([^`\n]*Carry one to the launcher[^`\n]*)`/g)].map((m) => m[1] || m[2])
    assert.ok(lines.length >= 2, 'the server still has its lines about carrying')
    for (const line of lines) assert.ok(!/[Cc]arry|launcher/.test(box.tvLine(line)) && /LAUNCH ALL COWS/.test(box.tvLine(line)), `what the server says about carrying is said about the button: ${box.tvLine(line)}`)
    assert.equal(box.tvLine('Daily target reached.'), 'Daily target reached.')
  }
  // the tapes and the story know where the player is
  const radio = read('src/client/radio.ts')
  assert.match(radio, /const free = \(\) => \(hubUi\.on \? hubUi\.atMenu\(\) : /)
  assert.match(radio, /const mayRun = \(\) => \(hubUi\.on \? hubUi\.home\(\) : /)
  assert.match(radio, /const can = !hubUi\.on && free\(\)/, 'no tape is offered at the foot of the TV')
  // the ship's own HUD stands down
  const ui = read('src/client/ui.tsx')
  for (const name of ['SceneDock', 'Tracker', 'StoryBanner', 'Coach']) assert.match(ui, new RegExp(`function ${name}\\(\\) \\{[^}]*?hubUi\\.on \\|\\|`), `${name} is not drawn`)
  assert.ok(ui.includes("hubUi.on ? t('BACK TO THE TV  (F)') : t('BACK TO THE DOME  (F)')"), 'and the results say where F goes')
  // new words, in English, without dashes
  for (const file of ['src/client/startScreen.tsx', 'src/client/game.ts', 'src/client/cargo.ts', 'src/shared/opener.ts', 'src/shared/howToPlay.ts']) {
    for (const m of read(file).matchAll(/t\('([^'\n]*(?:TV|LAUNCH ALL COWS)[^'\n]*)'/g)) assert.ok(!/[\u2013\u2014]/.test(m[1]), `no dashes: ${m[1]}`)
  }
}
console.log('PASS: the scene turns the TV menu on before anything is drawn; rounds end at the TV, nothing is carried by hand, the deck has no sign and no other avatars, and the ship\'s dock stands down (wiring only)')
