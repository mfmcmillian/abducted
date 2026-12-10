// The objective: what a player is working towards and the next thing to do about it
// (src/shared/objective.ts), printed at the top of the screen by the HUD's tracker
// (src/client/ui.tsx `Tracker`) and pointed at in the scene by the sign and the floor lights
// (src/client/onboarding.ts).
//
// It exists because a player who had finished the guided first loop was told nothing on arrival.
// Checks that every player at every point of the story has a next step that is true of the state
// they are in, that the tracker is on screen whenever they are on the ship and clear of everything
// else, and that the sign and lights follow it. What it cannot check is whether the tracker is
// noticed: that takes someone playing it.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, busy, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const pure = sandbox()
const shared = { './crew': 'src/shared/crew.ts', './story': 'src/shared/story.ts' }
const { objective } = pure.load('src/shared/objective.ts', shared)
const { CHAPTERS, PART_PRICE } = pure.load('src/shared/story.ts')
const { CREW_RANKS } = pure.load('src/shared/crew.ts')

// ---- the rules --------------------------------------------------------------------------------
const NOBODY = { story: true, chapter: 0, progress: 0, carrying: false, carryingRare: false, cargo: 0, rare: 0, outside: 0, goldOutside: 0, floating: 0, kudos: 0, earned: 0, holeCalled: false, nextHoleIn: 74, day: { target: 0, fed: 0, done: false } }
const at = (chapter, more = {}) => objective({ ...NOBODY, chapter, ...more })
const says = (o, place, ...words) => {
  assert.equal(o.place, place, `"${o.step}" points at ${place || 'nowhere'}`)
  for (const word of words) assert.ok(o.step.includes(word), `"${o.step}" says "${word}"`)
}

// the loop, which every chapter falls back on: the round. A round's cows are fed from its results screen,
// so nobody is sent to the cargo bay, however many cows are in it; a cow picked up by choice still goes to the launcher
const ROUND = 'Press PLAY to fly a round. Feed the black hole when it ends.'
says(at(0), 'pod', ROUND)
says(at(0, { cargo: 3 }), 'pod', ROUND)
says(at(0, { cargo: 3, carrying: true }), 'launcher', 'Carry your cow to the launcher', 'press E to fire it')
// chapter 2 counts cows caught in the pasture
says(at(1, { cargo: 5 }), 'pod', ROUND)
says(at(1, { cargo: 5, carrying: true }), 'launcher')
// chapter 3 counts cows the hole takes: a round feeds it; cows fired by hand are a wait, with something to do meanwhile
says(at(2, { cargo: 2 }), 'pod', ROUND)
says(at(2, { outside: 4 }), 'pod', 'Your cows are outside', 'takes them in 1:14', 'Catch more')
says(at(2, { outside: 4, holeCalled: true }), 'pod', 'any moment')
says(at(2, { outside: 4, carrying: true }), 'launcher')
says(at(2), 'pod', ROUND)
// chapter 4 counts a golden cow the hole takes: caught in a round and fed from its results
says(at(3), 'pod', 'one cow turns gold', 'feed the black hole')
says(at(3, { cargo: 4, rare: 1 }), 'pod', 'one cow turns gold')
says(at(3, { carrying: true, carryingRare: true }), 'launcher', 'golden cow to the launcher')
says(at(3, { carrying: true }), 'launcher', 'Carry your cow')
says(at(3, { outside: 1, goldOutside: 1 }), '', 'Your golden cow is outside', 'in 1:14')
// chapter 5 counts a part fitted to the saucer: the kudos for it, then the dock's SHIP tab
says(at(4, { kudos: PART_PRICE - 1 }), 'pod', `A part costs ${PART_PRICE} kudos, you have ${PART_PRICE - 1}`, 'Press PLAY and fly a round')
says(at(4, { kudos: PART_PRICE }), '', 'Open SHIP on the dock', 'fit a part')
says(at(4, { kudos: PART_PRICE, cargo: 2 }), '', 'Open SHIP on the dock')
says(at(4, { kudos: PART_PRICE, carrying: true }), 'launcher')
// chapter 6 and the first are the loop itself
says(at(5, { cargo: 1 }), 'pod', ROUND)
says(at(5, { carrying: true }), 'launcher')

// what is being worked towards: the chapter, with its count
for (let chapter = 0; chapter < CHAPTERS.length; chapter++) {
  const open = CHAPTERS[chapter], o = at(chapter, { progress: open.need > 1 ? 3 : 0 })
  assert.equal(o.head, `CHAPTER ${chapter + 1} OF 6  /  ${open.title.toUpperCase()}`)
  assert.equal(o.goal, open.goal)
  assert.equal(o.count, open.need > 1 ? `3 / ${open.need}` : '')
  assert.ok(Math.abs(o.part - (open.need > 1 ? 3 / open.need : 0)) < 1e-9 && o.guided, 'an open chapter is guided')
}
// and when the story is over there is still one: the crew's day, then the next rank, then the night shift
const day = at(6, { day: { target: 120, fed: 77, done: false }, earned: 500 })
assert.equal([day.head, day.count, day.guided].join(), "TODAY'S CREW TARGET,77 / 120,false")
const rank = at(6, { day: { target: 120, fed: 120, done: true }, earned: 500 })
assert.equal([rank.head, rank.goal].join(' | '), `NEXT RANK  /  ${CREW_RANKS[3].name.toUpperCase()} | Earn ${(CREW_RANKS[3].at - 500).toLocaleString('en-US')} more kudos.`)
assert.ok(rank.part > 0 && rank.part < 1)
const top = at(6, { day: { target: 0, fed: 0, done: false }, earned: CREW_RANKS[CREW_RANKS.length - 1].at + 1 })
assert.equal([top.head, top.goal, top.part].join(' | '), 'NIGHT SHIFT | Keep the black hole fed. | 1')
says(top, 'pod')
// before the server has spoken it points at the loop and promises nothing about a chapter
const early = objective({ ...NOBODY, story: false, chapter: 3 })
assert.equal([early.head, early.count, early.guided].join(), 'NIGHT SHIFT,,false')
says(early, 'pod')

// every state there is has a step, in plain short words, with one name for each place
let states = 0
for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) for (const carrying of [false, true]) for (const carryingRare of [false, true]) for (const cargo of [0, 1, 7]) for (const rare of [0, 1]) for (const outside of [0, 2]) for (const goldOutside of [0, 1]) for (const floating of [2, 9]) for (const kudos of [0, 500]) for (const holeCalled of [false, true]) for (const nextHoleIn of [5, 90]) {
  if ((carryingRare && !carrying) || rare > cargo || goldOutside > outside || outside > floating) continue
  const o = at(chapter, { carrying, carryingRare, cargo, rare, outside, goldOutside, floating, kudos, holeCalled, nextHoleIn })
  assert.ok(o.step.length >= 20 && o.step.length <= 100, `a step is one or two short sentences (${o.step.length}): ${o.step}`)
  assert.ok(!/cannon|\u2014|undefined|NaN/.test(o.step + o.head + o.goal), o.step)
  assert.ok(['pod', 'cargo', 'launcher', ''].includes(o.place))
  if (carrying) assert.equal(o.place, 'launcher', 'a cow in hand always goes to the launcher: ' + o.step)
  assert.notEqual(o.place, 'cargo', 'nobody is sent to the cargo bay: ' + o.step)
  if (!carrying) assert.ok(!/launcher|Pick up/.test(o.step), 'or told to carry a cow they have not picked up: ' + o.step)
  if (o.place === 'pod') assert.ok(/PLAY|pod|Catch more/.test(o.step), o.step)
  states++
}
console.log(`PASS: ${states} states across the six chapters and after them each have a next step that is true of them, and a place to do it: the pod, unless a cow is in hand`)

// ---- the tracker ------------------------------------------------------------------------------
const tracker = (s) => find(s.everything(), (n) => n.props.key === 'tracker')[0]
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(2, 3)
  s.tick(0.5)
  assert.equal(tracker(s), undefined, 'not behind the paper')
  s.arrive(); s.tick(12)
  busy(s)
  s.ui.kudosHud.launched = 0
  const said = () => labels(tracker(s))
  assert.equal(said().join(' | '), 'CHAPTER 3 OF 6  /  FEEDING TIME | 3 / 8 | Feed the black hole 8 cows. | NEXT | Press PLAY to fly a round. Feed the black hole when it ends.', 'a returning player is told their chapter and their next step on arrival, and it is the pod though the cargo bay has cows in it')
  assert.equal(find(tracker(s), (n) => Object.keys(n.props).some((k) => k.startsWith('onMouse'))).length, 0, 'it takes no input')
  // it follows what the player does, as they do it
  s.ui.kudosHud.carrying = true
  assert.ok(said().includes('Carry your cow to the launcher and press E to fire it.'))
  Object.assign(s.ui.kudosHud, { carrying: false, launched: 3 })
  assert.ok(said().some((l) => l.startsWith('Your cows are outside. The black hole takes them in 1:14.')))
  // the badge marks a new step for a moment, and a countdown is not a new step
  const badge = () => find(tracker(s), (n) => labels(n).join() === 'NEXT' && n.props.uiBackground)[0].props.uiBackground.color
  assert.equal(badge().r, 1, 'a new step is flagged')
  s.tick(2)
  assert.equal(badge().hex, '#88ffd0ff')
  s.ui.kudosHud.nextHoleIn = 61
  assert.ok(said().some((l) => l.includes('in 1:01')) && badge().hex === '#88ffd0ff', 'the clock running down is not flagged')
  // it gives way to whatever has the screen
  for (const [what, on, off] of [['a round', () => { s.ui.hud.mode = 'playing' }, () => { s.ui.hud.mode = 'hidden' }], ['the results', () => { s.ui.hud.mode = 'results' }, () => { s.ui.hud.mode = 'hidden' }], ['a cinematic', () => { s.ui.zoomUi.active = true }, () => { s.ui.zoomUi.active = false }], ['the draw', () => { s.ui.upgradeHud.cinematic = true }, () => { s.ui.upgradeHud.cinematic = false }]]) {
    on(); assert.equal(tracker(s), undefined, `not over ${what}`)
    off(); assert.ok(tracker(s), `back after ${what}`)
  }
  // a chapter filed: the note has its place and says what is next; then the tracker is on the new chapter
  s.story(3, 0); s.tick(0.1)
  assert.equal(tracker(s), undefined, 'the chapter note takes its place')
  assert.ok(labels(s.everything()).includes('Next: Feed the black hole a golden cow.'))
  s.tick(11)
  assert.ok(said().includes('CHAPTER 4 OF 6  /  THE GOLD ONE') && said().some((l) => l.includes('one cow turns gold')))
  // the story over: still something to work towards
  s.story(4, 0); s.story(5, 0); s.story(6, 0); s.tick(12); s.tick(0.1)
  assert.ok(s.ui.startUi.open && !tracker(s), 'the last edition is read without it')
  s.tick(0.6); s.press('E'); s.tick(1)
  assert.ok(said().includes("TODAY'S CREW TARGET") && said().includes('77 / 120'), 'after the story it is the crew\'s day: ' + said().join(' | '))
}
// a new player has it too, from the moment the paper and HOW TO PLAY are put down
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(0, 0); s.arrive()
  assert.equal(labels(tracker(s)).join(' | '), 'CHAPTER 1 OF 6  /  NOT A COW | Fire your first cow at the black hole. | NEXT | Press PLAY to fly a round. Feed the black hole when it ends.')
}

// on every screen: inside it, clear of the dock, its words inside its box
let drawn = 0
for (const screen of SCREENS) {
  for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
    const s = scene(screen)
    s.story(chapter, 0); s.arrive(); s.tick(12)
    busy(s)
    if (chapter === 4) s.ui.kudosHud.kudos = 99 // the longest step there is: what a part costs and what there is to spend
    if (chapter === 2) s.ui.kudosHud.nextHoleIn = 119 // and the next longest: cows outside, waiting for the hole
    const what = `chapter ${chapter + 1} at ${screen.w}x${screen.h}`
    const [dock] = find(s.everything(), (n) => n.props.key === 'dock')
    const dockLeft = screen.w - dock.props.uiTransform.position.right - dock.props.uiTransform.width
    let box = tracker(s)
    if (screen.w < 600) {
      // no room beside the dock: an open dock says it itself, a folded one has the tracker under it
      assert.equal(box, undefined, `${what}: an open dock fills the screen and carries the story strip`)
      button(s.everything(), '−').props.onMouseDown()
      box = tracker(s)
      assert.ok(box.props.uiTransform.position.top >= dock.props.uiTransform.position.top + 75, `${what}: under the folded dock`)
    } else {
      assert.ok(box.props.uiTransform.position.left + box.props.uiTransform.width <= dockLeft - 11.5, `${what}: clear of the dock`)
      if (screen.w >= 1280) assert.equal(box.props.uiTransform.position.left + box.props.uiTransform.width / 2, screen.w / 2, `${what}: in the middle of the screen`)
    }
    const tr = box.props.uiTransform
    assert.ok(tr.position.left >= 12 && tr.position.left + tr.width <= screen.w - 12 && tr.position.top >= 16, `${what}: inside the screen`)
    const problems = []
    const size = measure(box, what, problems)
    assert.equal(problems.join('\n'), '', `${what}: the words fit`)
    assert.ok(tr.position.top + size.h <= screen.h - 12, `${what}: ${size.h.toFixed(0)} px high, inside the screen`)
    assert.ok(size.h <= screen.h * 0.36, `${what}: and it leaves the screen to the game (${size.h.toFixed(0)} px of ${screen.h})`)
    assert.equal(box.props.uiBackground.texture.src, 'images/ui/plate.png')
    drawn++
  }
}
console.log(`PASS: the tracker tells new and returning players their chapter and next step, follows what they do, gives way to rounds, cinematics and the chapter note, and fits ${drawn} layouts`)

// ---- the scene points at the same place (wiring only) -------------------------------------------
const guide = fs.readFileSync('src/client/onboarding.ts', 'utf8'), cargo = fs.readFileSync('src/client/cargo.ts', 'utf8')
assert.ok(/const next=stage==='done'\?objectiveNow\(\):null/.test(guide), 'a player past the guided loop is pointed by the objective')
assert.ok(/next\?\.place==='pod'\)\?LAUNCH_PAD:\(stage==='cargo'\|\|next\?\.place==='cargo'\)\?CARGO_BAY:\(stage==='launch'\|\|next\?\.place==='launcher'\)\?LAUNCHER:null/.test(guide), 'each place is its spot on the ship')
assert.ok(/if\(!visible\|\|!target\|\|\(next&&!next\.guided\)\)/.test(guide), 'the floor lights lead there while the story is open; after it only the sign stands')
assert.ok(/kudosHud\.goldOutside = gold/.test(cargo) && !/kudosHud\.floating = floating\.size\n(?!  const me)/.test(cargo.replace(/\r/g, '')), 'the tracker knows when the player\'s golden cow is outside')
console.log('PASS: the sign and the floor lights stand where the tracker says (wiring only)')
