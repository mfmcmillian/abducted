// HOW TO PLAY: the one place the loop is explained (src/shared/howToPlay.ts), as a screen a new player
// is shown on the ship, when the beam has set them down, and anyone can open again (src/client/startScreen.tsx `Guide`), and the
// coach line (src/client/ui.tsx `Coach`, howToPlay.ts COACH) that talks a player on the ship through the pod and a cow carried by hand.
// Checks the words against the rules they describe, when the screen is shown and how it is left, that it
// fills and fits every screen, that its art ships, and that the coach gives way to whatever else is being said.
// What this cannot check is whether a person understands it: that takes someone new playing it.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const pure = sandbox()
const shared = { './crew': 'src/shared/crew.ts', './gameConfig': 'src/shared/gameConfig.ts', './story': 'src/shared/story.ts' }
const { HOW_TO_PLAY: HOW, COACH, stepHeading } = pure.load('src/shared/howToPlay.ts', shared)
const { GAME, KUDOS } = pure.load('src/shared/gameConfig.ts')
const { GOLDEN } = pure.load('src/shared/crew.ts')
const { CHAPTERS } = pure.load('src/shared/story.ts')
const { WITNESSES, GAZETTE } = pure.load('src/shared/gazette.ts', shared)

// ---- the words ----------------------------------------------------------------------------------
assert.equal(HOW.steps.length, 4, 'the loop is four steps')
assert.equal(HOW.steps.map((s) => s.verb).join(' > '), 'CATCH > FEED > UPGRADE > THE SHIP', 'the round is the game: the ship comes last, and nothing on the sheet asks for a cow to be carried')
const printed = [HOW.title, HOW.goal, HOW.start, HOW.done, HOW.hint, HOW.open]
HOW.steps.forEach((step, i) => {
  printed.push(step.verb, step.what, step.keys)
  assert.ok(step.verb === step.verb.toUpperCase() && step.verb.split(' ').length <= 2, `step ${i + 1} has a name of a word or two`)
  assert.ok(step.what.length <= 120, `step ${i + 1} is told in five short lines (${step.what.length})`)
  assert.ok(step.keys.length <= 34, `step ${i + 1}'s control is one line (${step.keys.length})`)
  const file = `images/howto/${step.picture}.jpg`
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.ok(fs.statSync(file).size < 48 * 1024, `${file} is a small download`)
})
// the coach: four lines for a player on the ship, in the order client/onboarding.ts counts its stages
assert.equal(COACH.map((c) => c.verb).join(' > '), 'GO UP > CATCH > CARRY > FIRE')
COACH.forEach((line, i) => {
  printed.push(line.verb, line.now)
  assert.ok(line.now.length <= 80, `coach line ${i + 1} is short (${line.now.length})`)
  assert.equal(stepHeading(i + 1), `NEXT  /  ${line.verb}`, 'headed by what comes next, not by a step of the loop: carrying is nobody\'s step any more')
})
assert.equal(new Set(HOW.steps.map((s) => s.picture)).size, 4, 'each step has its own picture')
assert.equal(HOW.notes.length, 3)
for (const note of HOW.notes) {
  printed.push(note.head, note.text)
  assert.ok(note.head === note.head.toUpperCase() && note.text.length <= 70, `a note is two lines (${note.text.length})`)
}
// the numbers it gives are the game's own
assert.ok(HOW.steps[0].what.includes(`A round is ${GAME.roundSeconds / 60} minutes.`), 'the round length is the real one')
assert.ok(HOW.notes[0].text.includes(`It pays ${GOLDEN.multiplier} times the kudos.`), 'so is what a golden cow pays')
assert.ok(COACH[3].now.includes(`It pays ${KUDOS.perCow} kudos.`) && KUDOS.perCow > KUDOS.perCatch + KUDOS.perFed, 'and a cow carried by hand, which pays more than one fed from the screen')
const ui = fs.readFileSync('src/client/ui.tsx', 'utf8')
assert.ok(HOW.steps[1].what.includes('press FEED THE BLACK HOLE') && ui.includes("t('FEED THE BLACK HOLE  (E)')"), 'the button it names is the one on the results screen')
assert.ok(HOW.steps[3].what.includes('BACK TO THE DOME') && ui.includes("t('BACK TO THE DOME  (F)')"), 'and so is the way to the ship')
// and each control is the one the code listens for
const game = fs.readFileSync('src/client/game.ts', 'utf8'), cargo = fs.readFileSync('src/client/cargo.ts', 'utf8')
assert.ok(/isPressed\(InputAction\.IA_POINTER\) \|\| inputSystem\.isPressed\(InputAction\.IA_PRIMARY\)/.test(game) && /Click, tap or E/.test(HOW.steps[0].keys) && /Hold/.test(HOW.steps[0].keys), 'the beam: a click, a tap or E, held to widen it (tests/pasture.cjs)')
assert.ok(/isTriggered\(InputAction\.IA_PRIMARY, PointerEventType\.PET_DOWN\)\) \{\s*if \(feed === 'ready'\) hud\.onFeed\(\)/.test(game) && /Press E when the round ends/.test(HOW.steps[1].keys), 'feeding: E on the results while there are cows to feed')
assert.ok(/FIT_KEYS\.forEach\(\(key, i\) => \{ if \(inputSystem\.isTriggered\(key, PointerEventType\.PET_DOWN\)\) kudosHud\.onFit/.test(game) && /Keys 1 to 4 after a round/.test(HOW.steps[2].keys), 'fitting a part: the keys 1 to 4 on the results (tests/ship.cjs)')
assert.ok(/Press PLAY/.test(HOW.steps[3].keys) && /walk into the pod/.test(HOW.steps[3].keys) && ui.includes('<DockButton id="play" text="<b>PLAY</b>"') && /PLAY takes the pod up again/.test(HOW.steps[3].what), 'and the way back up from the ship is PLAY on its menu, or the pod itself')
assert.ok(/^TAPES on the ship's menu/.test(HOW.notes[2].text) && ui.includes('<DockButton id="tapes" text="TAPES"'), 'the tapes are where the sheet says: a button on the dock')
assert.ok(/isTriggered\(InputAction\.IA_PRIMARY, PointerEventType\.PET_DOWN\)\) pickUp\(nearest\)/.test(cargo) && /press E to pick it up/.test(COACH[2].now), 'the coach, picking up: E beside a cow')
assert.ok(/flatDistance\(position, hopperTop\) > LOAD_REACH\) return\n[^]*?if \(inputSystem\.isTriggered\(InputAction\.IA_PRIMARY, PointerEventType\.PET_DOWN\)\) onLaunchClick\(\)/.test(cargo.replace(/\r/g, '')) && /launcher and press E to fire/.test(COACH[3].now), 'the coach, firing: E beside the launcher (tests/launcher-e.cjs)')
// one name for each place, the one on the scene's own signs and messages
const everywhere = [...printed, ...WITNESSES.steps, ...CHAPTERS.flatMap((c) => [c.goal, c.tip])]
for (const text of everywhere) {
  assert.ok(!/cannon|\bpen\b|elevator|lift pod/i.test(text), `the launcher, the cargo bay and the pod keep one name each: ${text}`)
  assert.ok(!/[\u2013\u2014]/.test(text) && !/\s{2,}|^\s|\s$/.test(text.replace('  /  ', ' / ')), `tidy print: ${text}`)
}
assert.ok(/pod/.test(COACH[0].now) && /cargo bay/.test(COACH[2].now) && /launcher/.test(COACH[3].now) && /black hole/i.test(HOW.steps[1].what) && /pod/.test(HOW.steps[3].what))
assert.ok(!HOW.steps.some((step) => /launcher|cargo bay|carry/i.test(step.what + step.keys)), 'the sheet does not send anyone to the launcher')
assert.ok(!fs.existsSync('images/howto/carry.jpg'), 'and the picture of carrying is no longer shipped')
assert.ok(!/^images\b/m.test(fs.readFileSync('.dclignore', 'utf8')), 'images ship with the scene')
console.log('PASS: four steps in plain words (catch, feed, upgrade, the ship), with the game\'s own numbers, controls and place names, and a picture each; the coach has a line for the pod and for a cow carried by hand')

// ---- when it is shown, and how it is left -----------------------------------------------------------
const png = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 } }
const pictures = (node) => find(node, (n) => String(n.props.uiBackground?.texture?.src || '').startsWith('images/howto/'))

// A new player: the paper, being taken, the beam, then HOW TO PLAY on the ship (the opening itself is tests/start-screen.cjs)
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(0, 0)
  s.ui.toast('Welcome aboard.', 12)
  s.tick(0.5)
  button(s.page(), WITNESSES.button).props.onMouseDown()
  s.tick(0.5)
  assert.ok(s.ui.startUi.open && !labels(s.page()).includes(HOW.title), 'GO OUTSIDE does not turn the paper over to the rules: the player is taken first')
  s.until(() => !s.ui.startUi.open, 3, 'the hand-over to the beam')
  s.until(() => s.ui.startUi.open, 3, 'the beam setting them down')
  const page = labels(s.page())
  for (const text of [HOW.title, HOW.goal, HOW.start, HOW.hint, '1', '2', '3', '4', ...HOW.steps.flatMap((step) => [step.verb, step.what, step.keys]), ...HOW.notes.flatMap((n) => [n.head, n.text])]) assert.ok(page.includes(text), `HOW TO PLAY says: ${text}`)
  assert.ok(!page.includes(GAZETTE.name) && !page.includes(HOW.done), 'and nothing of the paper is left on it')
  assert.equal(pictures(s.page()).map((n) => n.props.uiBackground.texture.src).join(), HOW.steps.map((step) => `images/howto/${step.picture}.jpg`).join(), 'a picture for each step, in order')
  s.tick(0.05)
  assert.ok(s.locked() && s.ui.zoomUi.active && s.ducks[s.ducks.length - 1] === 0.3, 'the player, the screen and the music are held as they were behind the paper')
  button(s.page(), HOW.start).props.onMouseDown()
  assert.equal(s.ui.startUi.open, true, 'a click made as it comes up is not taken as leaving it')
  s.tick(0.4)
  button(s.page(), HOW.start).props.onMouseDown()
  assert.equal(s.ui.startUi.open, false, 'START PLAYING puts it down')
  assert.ok(!s.locked(), 'and gives the player the deck: the beam has already let go')
  s.tick(0.2)
  assert.ok(!s.ui.zoomUi.active && labels(s.everything()).includes('Welcome aboard.'), 'then the screen is free and the welcome is said')
  s.tick(0.4)
  assert.equal(s.page(), null)
  // F works as well as E
  const f = scene({ w: 1920, h: 1080 })
  f.story(0, 3); f.tick(0.5); f.press('F')
  f.until(() => f.ui.startUi.open && labels(f.page()).includes(HOW.title), 8, 'HOW TO PLAY')
  f.tick(0.5); f.press('F')
  assert.equal(f.ui.startUi.open, false)
}
// Once the first cow has been fired it is not put in the way again
for (let chapter = 1; chapter <= CHAPTERS.length; chapter++) {
  const s = scene({ w: 1920, h: 1080 })
  s.story(chapter, 0); s.arrive()
  assert.ok(!s.ui.startUi.open && !s.locked() && s.sounds.join() === 'click,ship', `with ${chapter} chapters filed the beam sets the player down free: there was no second sheet to put down`)
}

// Any time after that: the dock's button
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(0, 0)
  s.arrive()
  assert.equal(s.page(), null)
  const how = () => button(s.everything(), HOW.open)
  assert.ok(how(), 'the dock has a HOW TO PLAY button')
  assert.equal(how().props.uiBackground.texture.src, 'images/ui/button.png', 'lit for a player who has not fired a cow yet')
  s.story(1, 0); s.story(2, 0); s.tick(12)
  assert.equal(how().props.uiBackground.texture.src, 'images/ui/tile.png', 'and plain after that')
  assert.equal(s.ui.storyHud.unread, true)

  s.ui.hud.mode = 'playing'
  assert.equal(s.guide(), false, 'it cannot be opened over a round')
  s.ui.hud.mode = 'hidden'; s.ui.zoomUi.active = true
  assert.equal(s.guide(), false, 'or over a cinematic')
  s.ui.zoomUi.active = false; s.ui.upgradeHud.cinematic = true
  assert.equal(s.guide(), false, 'or over the draw')
  s.ui.upgradeHud.cinematic = false; s.lock()
  assert.equal(s.guide(), false, 'or while something else holds the controls')
  s.unlock()

  how().props.onMouseDown()
  assert.equal(s.ui.startUi.open, true, 'a click opens it')
  s.ui.toast('Take your cow to the launcher and press E on the loading basket.', 7)
  s.tick(0.5)
  const page = labels(s.page())
  assert.ok(page.includes(HOW.title) && page.includes(HOW.done) && !page.includes(HOW.start), 'the same sheet, with GOT IT for a button')
  assert.ok(s.locked() && s.ui.zoomUi.active)
  assert.equal(s.ui.storyHud.unread, true, 'reading the rules is not reading the new edition')
  assert.ok(!labels(s.everything()).some((l) => l.includes('Take your cow')), 'what is said meanwhile waits')
  s.press('E')
  assert.ok(!s.ui.startUi.open && !s.locked(), 'E puts it down and gives the controls back')
  s.tick(0.2)
  assert.ok(labels(s.everything()).some((l) => l.includes('Take your cow')), 'and then it is said')
  s.tick(0.4)
  assert.equal(s.page(), null)
  // the paper still opens as the paper afterwards
  assert.equal(s.open(), true)
  assert.ok(labels(s.page()).includes(GAZETTE.name) && !labels(s.page()).includes(HOW.title))
  s.tick(0.5); s.press('E'); s.tick(0.6)
  assert.equal(s.guide(), true)
  button(s.page(), HOW.done).props.onMouseDown()
  assert.ok(!s.ui.startUi.open && !s.locked(), 'the button puts it down too')
}
console.log('PASS: a new player is shown HOW TO PLAY on the ship, when the beam has set them down; anyone can open it from the dock and leave it with E, F or the button')

// ---- the coach ---------------------------------------------------------------------------------
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(0, 0)
  s.ui.toast('Welcome aboard.', 12)
  const said = () => labels(s.everything())
  const coached = (step) => said().includes(stepHeading(step)) && said().includes(COACH[step - 1].now)
  s.ui.guideHud.step = 1
  s.tick(0.5)
  assert.ok(!said().some((l) => l.includes(stepHeading(1))), 'nothing is coached behind the paper')
  s.arrive()
  assert.ok(said().includes('Welcome aboard.') && !coached(1), 'the welcome is said first')
  s.tick(12)
  assert.ok(coached(1) && !said().includes('Welcome aboard.'), 'then the step the player is on stays up')
  s.tick(600)
  assert.ok(coached(1), 'for as long as it takes')
  s.ui.toast('Someone fed the hole.', 6)
  assert.ok(!coached(1), 'it gives way to whatever else is said')
  s.tick(7)
  assert.ok(coached(1), 'and comes back')
  s.ui.guideHud.step = 2; s.ui.hud.mode = 'practice'
  assert.ok(!said().some((l) => l.includes(stepHeading(2))), 'in the pasture the practice panel does the talking')
  s.ui.hud.mode = 'hidden'; s.ui.guideHud.step = 3
  assert.ok(coached(3))
  s.ui.guideHud.step = 4
  assert.ok(coached(4))
  s.ui.zoomUi.active = true
  assert.ok(!coached(4), 'not over a cinematic')
  s.ui.zoomUi.active = false; s.ui.upgradeHud.cinematic = true
  assert.ok(!coached(4), 'or the draw')
  s.ui.upgradeHud.cinematic = false
  s.ui.guideHud.step = 0
  assert.ok(!said().some((l) => /^NEXT {2}\/ /.test(l)), 'a player who is not being guided is not coached')
  // it takes no input and stands where the toasts do
  s.ui.guideHud.step = 1
  const [box] = find(s.everything(), (n) => n.props.uiTransform?.position && labels(n).includes(stepHeading(1)))
  assert.ok(box.props.uiTransform.position.bottom === 220 && find(box, (n) => 'onMouseDown' in n.props).length === 0)
  for (const screen of SCREENS) {
    const t = scene(screen)
    t.story(0, 0); t.arrive(); t.ui.guideHud.step = 4
    const [line] = find(t.everything(), (n) => n.type === 'Label' && String(n.props.value) === COACH[3].now)
    const [panel] = find(t.everything(), (n) => n.props.uiTransform?.flexDirection === 'column' && typeof n.props.uiTransform.width === 'number' && labels(n).includes(stepHeading(4)) && n.props.key !== 'dock')
    assert.ok(panel.props.uiTransform.width <= screen.w - 24, `${screen.w}x${screen.h}: the coach is inside the screen`)
    const perLine = Math.floor((panel.props.uiTransform.width - 36) / (line.props.fontSize * 0.55))
    assert.ok(line.props.uiTransform.height >= Math.ceil(COACH[3].now.length / perLine) * line.props.fontSize * 1.3, `${screen.w}x${screen.h}: with room for its lines`)
  }
}
console.log('PASS: the coach keeps the next thing to do on the ship on screen, and gives way to toasts, rounds, cinematics and the paper')

// ---- it fits the screen it is drawn on -----------------------------------------------------------
let sheets = 0
function check(s, screen, what, label) {
  const [sheet] = find(s.page(), (n) => n.props.key === 'guide-sheet')
  assert.ok(sheet, `${what}: the sheet`)
  const problems = []
  const size = measure(sheet, `${screen.w}x${screen.h} ${what}`, problems)
  assert.equal(problems.join('\n'), '', 'nothing spills out of its box')
  assert.ok(size.w <= screen.w && size.h <= screen.h, `the sheet (${size.w.toFixed(0)}x${size.h.toFixed(0)}) is inside the ${screen.w}x${screen.h} screen`)
  assert.ok(size.h >= screen.h * 0.55 || size.w >= screen.w * 0.9, 'and is big enough to be the screen, not a pop-up')
  const smallest = Math.min(...find(sheet, (n) => n.type === 'Label').map((n) => n.props.fontSize))
  assert.ok(smallest >= 7, `no print smaller than 7 px (${smallest.toFixed(1)})`)
  for (const step of HOW.steps) for (const text of [step.verb, step.what, step.keys]) assert.ok(labels(sheet).includes(text), `${what}: every step is on it whole`)
  assert.equal(pictures(sheet).length, screen.page === 'wide' ? 0 : 4, `${what}: pictures where there is room for them`)
  const frames = find(sheet, (n) => n.props.uiBackground?.textureMode === 'nine-slices')
  assert.equal(frames.filter((n) => n.props.uiBackground.texture.src === 'images/ui/panel.png').length, 4, `${what}: each step in its frame`)
  for (const frame of frames) {
    const cut = frame.props.uiBackground.textureSlices, box = frame.props.uiTransform
    assert.ok(cut.top + cut.bottom < 1 && cut.left + cut.right < 1, 'a frame keeps a middle to stretch')
    // the client draws a frame's corners at the texture's own size: the box has to be at least two corners high
    const corner = png(frame.props.uiBackground.texture.src).w * cut.left
    const high = typeof box.height === 'number' ? box.height : measure(frame, what, []).h
    assert.ok(high >= corner * 2, `${what}: a ${high.toFixed(0)} px box has room for two ${corner} px corners`)
  }
  // full screen: the art behind reaches every edge, at its own proportions, and nothing of the scene shows through
  const root = s.page()
  const [art] = find(root, (n) => n.props.key === 'backdrop')
  const at = art.props.uiTransform
  assert.equal(art.props.uiBackground.texture.src, 'images/ui/bg-briefing.jpg', `${what}: the ship's deck behind it`)
  assert.ok(at.position.left <= 0 && at.position.top <= 0 && at.position.left + at.width >= screen.w && at.position.top + at.height >= screen.h, `${what}: the art covers the ${screen.w}x${screen.h} screen`)
  assert.ok(Math.abs(at.width / at.height - 16 / 9) < 0.001 && (Math.abs(at.width - screen.w) < 0.01 || Math.abs(at.height - screen.h) < 0.01), `${what}: unstretched, and no bigger than it has to be`)
  assert.equal(root.props.uiBackground.color.a, 1, `${what}: the screen is opaque`)
  assert.equal(sheet.props.uiBackground, undefined, `${what}: and the steps sit on the art itself, not on a panel`)
  if (screen.w / screen.h > 1.7 && screen.page === 'full') assert.ok(size.w >= screen.w * 0.9, `${what}: on a 16:9 screen it is ${(100 * size.w / screen.w).toFixed(0)}% of the width`)
  assert.ok(button(sheet, label).props.onMouseDown, `${what}: and the way out`)
  sheets++
}
for (const screen of SCREENS) {
  assert.equal(scene(screen).start.fitGuide(screen.w, screen.h).page, screen.page, `${screen.w}x${screen.h} gets the ${screen.page} sheet`)
  const s = scene(screen)
  s.story(0, 0); s.answer()
  s.until(() => s.ui.startUi.open, 8, 'HOW TO PLAY'); s.tick(0.5)
  check(s, screen, 'on arrival', HOW.start)
  s.press('E'); s.tick(0.2); s.tick(0.4)
  assert.equal(s.guide(), true)
  s.tick(0.5)
  check(s, screen, 'from the dock', HOW.done)
}
// the art and the chrome ship, and are small enough to be there when the screen opens
for (const [file, most] of [['images/ui/bg-briefing.jpg', 200], ['images/ui/bg-desk.jpg', 200], ['images/ui/beam-glow.png', 40], ['images/ui/logo.png', 90], ['images/ui/panel.png', 8], ['images/ui/button.png', 8], ['images/ui/button-hover.png', 8]]) {
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.ok(fs.statSync(file).size < most * 1024, `${file} is under ${most} KB`)
}
assert.equal(JSON.stringify(png('images/ui/panel.png')), JSON.stringify({ w: 96, h: 96, alpha: true }), 'the frame is 96 px with see-through corners: 32 px a slice')
assert.equal(JSON.stringify(png('images/ui/button.png')), JSON.stringify({ w: 36, h: 36, alpha: true }), 'the button is 36 px: 12 px a slice')
assert.equal(JSON.stringify(png('images/ui/button-hover.png')), JSON.stringify(png('images/ui/button.png')))
assert.equal(JSON.stringify(png('images/ui/logo.png')), JSON.stringify({ w: 512, h: 128, alpha: true }), 'the wordmark is four to one, as it is drawn')
assert.equal(JSON.stringify(png('images/ui/beam-glow.png')), JSON.stringify({ w: 256, h: 256, alpha: true }), 'the beam\'s light is a square with a see-through edge, as it is drawn')
// under the paper it is the table, and the paper is still a sheet lying on it
for (const screen of SCREENS) {
  const s = scene(screen)
  s.story(2, 0); s.tick(0.5)
  const [art] = find(s.page(), (n) => n.props.key === 'backdrop')
  const at = art.props.uiTransform
  assert.equal(art.props.uiBackground.texture.src, 'images/ui/bg-desk.jpg')
  assert.ok(at.position.left <= 0 && at.position.top <= 0 && at.position.left + at.width >= screen.w && at.position.top + at.height >= screen.h, `the table covers the ${screen.w}x${screen.h} screen`)
  assert.equal(s.page().props.uiBackground.color.a, 1)
}
console.log(`PASS: ${sheets} HOW TO PLAY screens (on arrival and from the dock, on ${SCREENS.length} screens from 360x640 to 4K) are full screen, every step whole and framed; the art ships`)

// ---- wiring -----------------------------------------------------------------------------------
const onboarding = fs.readFileSync('src/client/onboarding.ts', 'utf8')
assert.ok(/guideHud\.step=stage==='pod'\?1:stage==='catch'\?2:stage==='cargo'\?3:stage==='launch'\?4:0/.test(onboarding), 'the stages on the ship drive the coach: pod, catch, and for a cow carried by hand cargo and launch')
const dome = fs.readFileSync('src/client/dome.ts', 'utf8')
assert.ok(/hoverText: 'Talk'[\s\S]*if \(crewSays\('green'\)\) return[\s\S]*startUi\.onGuide\(\)\s*startOnboarding\(\)/.test(dome), 'the crew guide by the door opens HOW TO PLAY, then starts the guide, unless he has a line of his own for the player (tests/crew-cast.cjs)')
// the guide is an alien in a suit, not a cow, standing where the exclamation mark hangs: one of the costumes the scene already shows until the server names the green crew suit (tests/crew-cast.cjs)
const greeter = dome.slice(dome.indexOf('export function createGreeter()'), dome.indexOf('const PALETTE'))
assert.ok(/AvatarShape\.create\(guide, \{[\s\S]*wearables: \[COSTUME_URNS\[GREETER_SUIT\],/.test(greeter), 'the guide wears the suit')
assert.ok(!/cow\.glb|moo\(/.test(greeter), 'and is no longer a cow')
assert.ok(/MeshCollider\.setBox\(hit, ColliderLayer\.CL_POINTER \| ColliderLayer\.CL_PHYSICS\)[\s\S]*\{ entity: hit,/.test(greeter), 'an avatar cannot be clicked: a pillar round it takes the click')
assert.ok(/position: Vector3\.clone\(GREETER\)/.test(greeter) && /Vector3\.create\(GREETER\.x,3\.3,GREETER\.z\)/.test(onboarding) && /const COW = GREETER\n/.test(fs.readFileSync('src/client/tour.ts', 'utf8').replace(/\r\n/g, '\n')), 'the guide, its exclamation mark and the tour camera share one spot')
assert.ok(/createGreeter\(\)/.test(fs.readFileSync('src/index.ts', 'utf8')), 'and it is in the scene')
console.log('PASS: the guided stages feed the coach and the crew guide by the door, in the invader suit, opens the screen (wiring only)')
