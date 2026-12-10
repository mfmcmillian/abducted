// The paper: the Antrom Valley Gazette (src/shared/gazette.ts, src/client/startScreen.tsx) as the start
// screen, the story so far, the back issues and the ending, with story mode's client side
// (src/client/story.ts) and the dock's story strip (src/client/ui.tsx).
// Checks the copy, the assets, that every page fits the screen it is drawn on, and the opening in the
// order a player lives it, run against the real arrival beam (src/client/arrival.ts): the paper on the
// kitchen table, answering it, being taken, the beam, and standing free on the deck with the screen and
// the controls handed back.
// What this cannot check is how being taken looks and sounds: that has to be seen in the Explorer.
// What this cannot check is how the client's serif font really measures: see the note at the fit test.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

// ---- the copy ---------------------------------------------------------------------------------
const pure = sandbox()
const gazette = pure.load('src/shared/gazette.ts', { './story': 'src/shared/story.ts' })
const { CHAPTERS } = pure.load('src/shared/story.ts')
const { HOW_TO_PLAY } = pure.load('src/shared/howToPlay.ts', { './crew': 'src/shared/crew.ts', './gameConfig': 'src/shared/gameConfig.ts' })
const { RADIO_EPISODES } = pure.load('src/client/radioScript.ts')
const { EDITIONS, editionFor, dateline, tally, notice, GAZETTE, WITNESSES, MISSING, COLLECTED } = gazette
const LAST = EDITIONS.length - 1

assert.equal(EDITIONS.length, CHAPTERS.length + 1, 'one edition for each chapter of the story, and one for its ending')
assert.equal(EDITIONS.length, RADIO_EPISODES.length + 1, 'which is one for each tape on the bench by the door, and one after the last')
for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) assert.equal(editionFor(chapter), chapter, `${chapter} chapters filed is edition ${chapter + 1}`)
assert.equal(editionFor(-2), 0)
assert.equal(editionFor(99), LAST)
assert.equal(editionFor(NaN), 0)

const everyString = []
const collect = (v) => { if (typeof v === 'string') everyString.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(collect) }
collect([EDITIONS, GAZETTE, WITNESSES, MISSING, COLLECTED])
const LIMITS = { headline: 36, deck: 48, body: 340, caption: 58, officeHeadline: 40, officeBody: 180 }
const seen = new Set()
EDITIONS.forEach((e, i) => {
  assert.equal(e.headline, e.headline.toUpperCase(), `headline ${i} is set in capitals`)
  assert.equal(e.office.headline, e.office.headline.toUpperCase())
  assert.ok(e.headline.length <= LIMITS.headline, `headline ${i} fits two lines (${e.headline.length})`)
  assert.ok(e.deck.length <= LIMITS.deck, `deck ${i} fits (${e.deck.length})`)
  assert.ok(e.body.length >= 200 && e.body.length <= LIMITS.body, `body ${i} fills its column and no more (${e.body.length})`)
  assert.ok(e.caption.length <= LIMITS.caption, `caption ${i} fits (${e.caption.length})`)
  assert.ok(e.office.headline.length <= LIMITS.officeHeadline, `office headline ${i} fits (${e.office.headline.length})`)
  assert.ok(e.office.body.length <= LIMITS.officeBody, `office story ${i} fits (${e.office.body.length})`)
  assert.ok(!seen.has(e.headline) && !seen.has(e.photo), `edition ${i} is its own story with its own photograph`)
  seen.add(e.headline); seen.add(e.photo)
  const file = `images/gazette/${e.photo}.jpg`
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.ok(fs.statSync(file).size < 90 * 1024, `${file} is a small download`)
})
assert.ok(fs.existsSync('images/gazette/paper.jpg'), 'the paper texture exists')
assert.ok(!/^images\b/m.test(fs.readFileSync('.dclignore', 'utf8')), 'images ship with the scene')
assert.equal(WITNESSES.steps.length, 3, 'what witnesses saw is the loop, in three steps')
assert.ok(/saucer/.test(WITNESSES.steps[0]) && /beam/.test(WITNESSES.steps[1]) && /black hole/.test(WITNESSES.steps[2]))
assert.ok(!/carr|launcher/i.test(WITNESSES.steps.join(' ') + WITNESSES.tip), 'the loop as it is played now: nobody at the fence has seen a cow carried')
assert.ok(/who is flying it/.test(WITNESSES.tip), 'and the one thing they cannot say is the part the reader is about to play')
// The paper runs back in time: this morning, then the crew's clippings, each older than the last, then this morning again
assert.equal(EDITIONS.map((e) => e.when).join(' | '), 'THIS MORNING | OCTOBER 1974 | JUNE 1957 | JULY 1947 | APRIL 1897 | MAY 1851 | THIS MORNING')
const years = EDITIONS.slice(1, LAST).map((e) => Number(e.when.slice(-4)))
assert.ok(years.every((year, i) => i === 0 || year < years[i - 1]), 'every clipping is older than the one before it')
assert.equal([0, 1, 5, LAST].map(dateline).join(' | '), "LATE EDITION, THIS MORNING | FROM THE SHIP'S FILES, OCTOBER 1974 | FROM THE SHIP'S FILES, MAY 1851 | LATE EDITION, THIS MORNING")
for (let i = 0; i <= LAST; i++) assert.ok(dateline(i).length <= 40, `a date line is one line of a third of the page (${dateline(i).length})`)
// every year has its official, and every official has an explanation of his own
assert.equal(new Set(EDITIONS.map((e) => e.office.headline)).size, EDITIONS.length)
assert.equal(new Set(EDITIONS.slice(0, LAST).map((e) => e.office.headline.split(': ')[1])).size, LAST, 'no excuse is used twice')
assert.ok(/grandfathers/.test(EDITIONS[5].body), 'and the oldest page says it was already old')
assert.ok(/stay indoors/.test(EDITIONS[0].body) && /not to go out and look/.test(EDITIONS[0].body), 'this morning the county office says to stay indoors')
assert.ok(/went out to look/.test(EDITIONS[LAST].body) && /carrying a cow/.test(EDITIONS[LAST].body), 'and the last page is about the reader, who did not')
for (const line of Object.values(COLLECTED)) assert.ok(line.length <= 40 && /Hold still\.$/.test(line), `the ship's line is short: ${line}`)
assert.equal(GAZETTE.briefs.length, 4)
for (const brief of GAZETTE.briefs) assert.ok(brief.length <= 44, `a brief is one line of half a column (${brief.length})`)

// the corner box and the count box, for every place a story can stand and every page it can be read from
for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
  const story = { chapter, n: chapter < CHAPTERS.length ? CHAPTERS[chapter].need - 1 : 0 }
  for (let index = 0; index <= editionFor(chapter); index++) {
    const n = notice(index, story, 'Test Pilot')
    collect(n)
    assert.ok(n.title.length <= 17 && n.short.length <= 17, `a box title is one line (${n.title})`)
    assert.ok(n.steps.length ? !n.goal : n.goal.length > 0 && n.goal.length <= 40, 'a box has the three steps or one goal of one line')
    assert.ok(n.tip.length > 0 && n.tip.length <= 72, 'and a tip of two')
    if (index === LAST) assert.equal([n.title, n.lead].join('|'), 'MISSING|Test Pilot', 'the last edition is about the reader')
    else if (index < chapter) assert.equal([n.title, n.lead, n.goal].join('|'), [`CHAPTER ${index + 1} FILED`, CHAPTERS[index].title, CHAPTERS[index].goal].join('|'), 'a back issue carries its filed chapter')
    else if (index === 0) assert.equal([n.title, ...n.steps].join('|'), ['WITNESSES SAY', ...WITNESSES.steps].join('|'), 'the first page is what witnesses say')
    else assert.equal([n.short, n.lead, n.goal, n.tip].join('|'), [`CHAPTER ${index + 1} OF 6`, `Chapter ${index + 1} of 6: ${CHAPTERS[index].title}`, CHAPTERS[index].goal, CHAPTERS[index].tip].join('|'), 'the current page carries the open chapter')
  }
  const lines = tally(9999999, story)
  collect([...lines])
  for (const line of lines) assert.ok(line.length <= 40, `a count line is one line (${line.length}): ${line}`)
}
assert.equal(tally(0, { chapter: 0, n: 0 }).join(' | '), 'Missing cattle: still being counted | Chapter 1 of 6: Not a Cow | Assignment: not done yet')
assert.equal(tally(12345, { chapter: 2, n: 3 }).join(' | '), '12,345 head of cattle unaccounted for | Chapter 3 of 6: Feeding Time | Assignment: 3 of 8')
assert.equal(tally(1, { chapter: 5, n: 120 })[2], 'Assignment: 120 of 300 kudos')
assert.equal(tally(600, { chapter: 6, n: 0 }).slice(1).join(' | '), 'Case closed: all 6 chapters filed | Sky: do not look straight at it')
assert.ok(MISSING.tip.includes('I appear to be enjoying it.'), 'the story ends on the game\'s own line, said by the reader')
for (const s of everyString) {
  assert.ok(!/[\u2013\u2014]/.test(s), `no dashes in print: ${s}`)
  assert.ok(!/\s{2,}|^\s|\s$/.test(s), `tidy spacing: ${s}`)
}
// the tapes name the couple who made them; the paper is the valley's, and names nobody but its reader
assert.ok(!everyString.some((s) => /\b(Dale|Tammy|Erwin)\b/.test(s)), 'the paper names no one')
console.log('PASS: seven editions follow the six chapters and the tapes, back through the years and home again; the copy fits its columns, the pictures ship')

// ---- arrival ----------------------------------------------------------------------------------
const WELCOME = 'The crew says you can stay if you are useful. Catch cows and feed them to the black hole.'
assert.ok(fs.readFileSync('src/client/onboarding.ts', 'utf8').includes(`toast('${WELCOME}'`), 'which is the line the scene says')

// A new player: the first edition, what witnesses say, and everything else waits behind the paper
{
  const s = scene({ w: 1920, h: 1080 })
  assert.equal(s.ui.startUi.open, true)
  assert.equal(s.ui.zoomUi.active, true, 'no cinematic, ceremony or prompt may take the screen from the paper')
  s.ui.toast(WELCOME, 12)
  s.ui.toast('Someone fed the hole.', 6)
  s.tick(0.1)
  assert.ok(s.locked(), 'the player stands still while reading')
  s.unlock(); s.tick(0.1)
  assert.ok(s.locked(), 'and still does if another system let go of the lock')
  assert.equal(s.ducks.join(), '0', 'the music is off from the first frame, and stays off until the player is on the ship')
  assert.ok(labels(s.page()).some((l) => l.includes('presses')), 'before the story arrives it says so instead of guessing')
  assert.ok(!labels(s.everything()).some((l) => l.includes('you can stay')), 'the welcome is not said behind the paper')

  s.ui.kudosHud.mass = 40
  s.story(0, 0)
  s.tick(0.1)
  const page = labels(s.page())
  for (const text of [GAZETTE.name, 'LATE EDITION, THIS MORNING', EDITIONS[0].headline, EDITIONS[0].body, EDITIONS[0].office.headline, 'WITNESSES SAY', WITNESSES.tip, ...WITNESSES.steps.map((step, i) => `${i + 1}.  ${step}`)]) assert.ok(page.includes(text), `the first page carries: ${text}`)
  for (const text of ['40 head of cattle unaccounted for', 'Chapter 1 of 6: Not a Cow', 'Assignment: not done yet']) assert.ok(page.includes(text), `the count box carries: ${text}`)
  assert.ok(page.includes(GAZETTE.count) && !page.includes(GAZETTE.crewCount), 'this morning\'s count is the paper\'s own')
  assert.ok(page.some((l) => l.includes('TAPE 01 / South field')), 'and it points at the tape by the ship\'s door that tells the rest')
  assert.ok(button(s.page(), WITNESSES.button).props.onMouseDown, 'the way in')
  assert.ok(!button(s.page(), 'EARLIER'), 'there are no pages to turn on arrival')
  assert.equal(s.sounds.length, 0, 'the story already being where it was is not news')
  assert.equal(s.ui.storyHud.banner.left, 0)

  // E before the page has faded in is ignored (a key held from the loading screen must not skip it)
  const early = scene({ w: 1920, h: 1080 })
  early.story(0, 0); early.tick(0.05); early.press('E')
  assert.equal(early.ui.startUi.open, true)

  s.tick(0.5)
  const part = (key) => find(s.page(), (n) => n.props.key === key)[0]
  const wide = part('backdrop').props.uiTransform.width
  assert.equal(part('light'), undefined)

  // Answering the paper is what gets a player taken. Nothing of the ship is shown until they are on it.
  s.press('E')
  assert.equal(s.ui.startUi.open, true, 'E answers the paper: the opening still has the screen')
  assert.equal(s.sounds.join(), 'click,ship', 'and the ship is heard coming')
  s.tick(0.1)
  assert.ok(labels(s.page()).includes(GAZETTE.name), 'the paper is in their hands for a moment yet')
  s.press('E')
  s.tick(0.3)
  assert.equal(labels(s.page()).join(), COLLECTED.first, 'then it is gone and the ship says why: no rules, no deck, and a doubled press skipped nothing')
  assert.equal(part('backdrop').props.uiBackground.texture.src, 'images/ui/bg-desk.jpg', 'it is still the kitchen table')
  assert.ok(part('light').props.uiBackground.color.a > 0.2 && part('light').props.uiBackground.texture.src === 'images/ui/beam-glow.png', 'with the ship\'s light on it')
  assert.ok(s.locked() && s.ui.zoomUi.active, 'the player and the screen are held')
  s.tick(1)
  assert.ok(part('backdrop').props.uiTransform.width < wide * 0.9, 'the table falls away below')
  assert.equal(part('white'), undefined)
  s.unlock(); s.tick(0.5)
  assert.ok(s.locked(), 'held, whatever else lets go')
  assert.ok(part('white').props.uiBackground.color.a > 0.3, 'and the light takes the screen')
  assert.ok(!labels(s.everything()).some((l) => l.includes('you can stay')), 'the welcome still waits')

  // the white-out hands over to the ship's beam
  s.until(() => !s.ui.startUi.open, 1, 'the hand-over')
  assert.equal(s.page(), null, 'the table is gone')
  assert.equal(s.ui.zoomUi.white, 1, 'the screen is white: the beam clears it')
  assert.equal(s.ducks.join(), '0', 'the music is still off')
  assert.ok(s.locked() && s.ui.zoomUi.active && s.ui.startUi.arriving, 'the player is still held, and the screen is still the opening\'s')
  assert.equal(s.beam.length, 0)
  s.until(() => s.beam.length > 0, 0.5, 'the beam')
  assert.equal(s.beam.join(), 'lift', 'the beam takes them at once')
  s.until(() => s.ui.zoomUi.white <= 0, 1.5, 'the white clearing')
  assert.ok(s.locked() && !s.ui.startUi.open && s.page() === null, 'it clears on the ship, the player standing in the beam')
  assert.ok(!labels(s.everything()).some((l) => l.includes('you can stay')), 'and the welcome still waits')

  // set down, a player who has not fired a cow yet is told how to play (tests/how-to-play.cjs)
  assert.equal(s.beam.join(), 'lift', 'over the hatch they came up through, which is still open')
  s.until(() => s.ui.startUi.open, 3, 'HOW TO PLAY')
  assert.ok(labels(s.page()).includes(HOW_TO_PLAY.title) && !labels(s.page()).includes(GAZETTE.name), 'the beam sets them down into HOW TO PLAY')
  assert.equal(s.beam.join(), 'lift,seal', 'and not before the hatch has sealed under them')
  s.tick(0.5)
  assert.ok(s.locked() && s.ui.zoomUi.active, 'which holds the player and the screen the same way')
  assert.equal(s.ducks.join(), '0,0.3', 'set down, the music comes on, low behind the briefing')
  assert.ok(!labels(s.everything()).some((l) => l.includes('you can stay')))
  s.press('E')
  assert.equal(s.ui.startUi.open, false, 'E puts it down')
  assert.equal(s.ducks[s.ducks.length - 1], null, 'the music comes back')
  assert.equal(s.sounds.join(), 'click,ship,click')
  assert.ok(!s.locked() && !s.ui.startUi.arriving, 'and gives them the deck: the beam has already let go')
  assert.equal(s.ui.zoomUi.active, true, 'the same E press is not passed on to the pod, the tapes or a cow')
  s.tick(0.2)
  assert.equal(s.ui.zoomUi.active, false, 'then the screen is free again')
  assert.ok(labels(s.everything()).some((l) => l.includes('you can stay')), 'and the welcome line is said now, the longest held one')
  s.tick(0.4)
  assert.equal(s.page(), null, 'the screen is gone')
  s.tick(3)
  assert.ok(!s.locked(), 'and never takes the controls again by itself')
  s.press('E')
  assert.equal(s.sounds.join(), 'click,ship,click', 'a later E is not the opening\'s business')
  assert.equal(s.beam.join(), 'lift,seal', 'and nobody is beamed anywhere twice')
}

// Being taken can be cut short, but not by the press that answered the paper
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(1, 0); s.tick(0.5); s.press('E'); s.tick(0.5); s.press('E')
  assert.ok(find(s.page(), (n) => n.props.key === 'white').length === 0 && s.ui.startUi.open)
  s.tick(0.3)
  assert.ok(find(s.page(), (n) => n.props.key === 'white')[0].props.uiBackground.color.a > 0.3, 'E goes straight to the white-out')
  s.until(() => !s.ui.startUi.open, 0.6, 'the hand-over, about a second early')
}

// A returning player: the edition their own story has reached, with their assignment in the corner
{
  const s = scene({ w: 1920, h: 1080 })
  s.ui.kudosHud.mass = 5000 // the World is far ahead; this player is not
  s.story(2, 3)
  s.tick(0.5)
  const page = labels(s.page())
  for (const text of ["FROM THE SHIP'S FILES, JUNE 1957", EDITIONS[2].headline, 'FROM THE CREW', 'Chapter 3 of 6: Feeding Time', CHAPTERS[2].goal, CHAPTERS[2].tip, 'Assignment: 3 of 8', '5,000 head of cattle unaccounted for', WITNESSES.button]) assert.ok(page.includes(text), `a returning player's page carries: ${text}`)
  assert.ok(!page.includes('WITNESSES SAY'))
  assert.ok(page.includes(GAZETTE.crewCount) && !page.includes(GAZETTE.count), 'on a clipping the count is the crew\'s: the page is older than the reader')
  assert.ok(page.some((l) => l.includes('TAPE 03 / Front pages')))
  // the hole takes their cows while they read: the page in their hands does not change under them
  s.story(3, 0)
  s.tick(0.1)
  assert.ok(labels(s.page()).includes(EDITIONS[2].headline), 'the edition printed on arrival stays put')
  s.press('E'); s.tick(0.5)
  assert.equal(labels(s.page()).join(), COLLECTED.again, 'they are taken the same way, for another night\'s work')
  s.until(() => !s.ui.startUi.arriving, 6, 'the beam setting them down')
  assert.ok(!s.ui.startUi.open && !s.locked(), 'and a player who has fired a cow is set down free: not walked through how to play again')
  assert.equal(s.sounds.join(), 'click,ship')
  s.tick(0.2)
  assert.equal(s.ui.zoomUi.active, false, 'with the screen theirs')
}

// The button works by itself (touch screens have no E), and so does F
for (const way of ['button', 'F']) {
  const s = scene({ w: 844, h: 390 })
  s.story(1, 0); s.tick(0.5)
  if (way === 'F') s.press('F')
  else button(s.page(), WITNESSES.button).props.onMouseDown()
  assert.equal(s.sounds.join(), 'click,ship', `${way} answers the paper`)
  s.until(() => !s.ui.startUi.arriving, 6, 'the beam setting them down')
  assert.ok(!s.ui.startUi.open && !s.locked())
}

// It never waits on the server, and corrects itself if the story turns up late
{
  const s = scene({ w: 1280, h: 720 })
  s.tick(2); s.tick(1.9)
  assert.ok(labels(s.page()).some((l) => l.includes('presses')))
  s.press('E')
  assert.equal(s.sounds.join(), 'click,ship', 'even before anything is printed, E moves on')
  s.until(() => !s.ui.startUi.open, 3, 'the hand-over')
  s.until(() => s.ui.startUi.open, 3, 'HOW TO PLAY')
  assert.ok(labels(s.page()).includes(HOW_TO_PLAY.title), 'and set down they are told how to play, since nothing says this player knows')
  s.tick(0.5); s.press('E')
  assert.ok(!s.ui.startUi.open && !s.locked(), 'and E leaves that')
  // word that they have played before can still come while the beam has them
  const late = scene({ w: 1280, h: 720 })
  late.tick(1); late.press('E')
  late.until(() => !late.ui.startUi.open, 3, 'the hand-over')
  late.story(3, 0)
  late.until(() => !late.ui.startUi.arriving, 3, 'the beam setting them down')
  assert.ok(!late.ui.startUi.open && !late.locked(), 'then they are set down free')
  const t = scene({ w: 1280, h: 720 })
  t.tick(2); t.tick(2.1)
  assert.ok(labels(t.page()).includes(EDITIONS[0].headline), 'with no word from the server it prints the first edition')
  assert.ok(button(t.page(), WITNESSES.button).props.onMouseDown, 'and can be left')
  t.story(4, 0); t.tick(0.1)
  assert.ok(labels(t.page()).includes(EDITIONS[4].headline), 'a late answer reprints the right edition')
  t.story(5, 0); t.tick(0.1)
  assert.ok(labels(t.page()).includes(EDITIONS[4].headline), 'once, and then it stays put')
}
// If the beam never came (it always should), nobody is left held in a white screen
for (const chapter of [0, 2]) {
  const s = scene({ w: 1280, h: 720 }, { beam: false })
  s.story(chapter, 0); s.answer()
  s.tick(5)
  assert.ok(s.locked() && s.ui.zoomUi.white === 1 && s.beam.length === 0)
  s.tick(5.1)
  assert.equal(s.ui.zoomUi.white, 0, 'the screen clears by itself')
  if (chapter === 0) {
    assert.ok(s.ui.startUi.open && labels(s.page()).includes(HOW_TO_PLAY.title), 'a new player still gets HOW TO PLAY')
    s.tick(0.5); s.press('E')
  }
  assert.ok(!s.ui.startUi.open && !s.locked() && !s.ui.startUi.arriving, 'and the controls come back')
  s.tick(0.2)
  assert.equal(s.ui.zoomUi.active, false)
}
console.log('PASS: on arrival the paper shows the player\'s own edition and assignment and holds the screen; E, F or the button answers it, the player is taken from the table, set down by the beam, and briefed if they are new')

// ---- a chapter is filed -----------------------------------------------------------------------
{
  const s = scene({ w: 1920, h: 1080 })
  s.story(1, 6)
  s.arrive()
  const dock = () => labels(s.everything())
  assert.ok(dock().includes('CHAPTER 2 OF 6  /  USEFUL') && dock().includes(CHAPTERS[1].goal) && dock().includes('6 / 8'), 'the dock carries the open chapter, its goal and the count')
  s.story(1, 7); s.tick(0.1)
  assert.ok(dock().includes('7 / 8'))
  assert.equal(s.ui.storyHud.banner.left, 0, 'progress is not an announcement')

  // filed in the middle of a round: nothing is shown or heard until the round is over
  s.ui.hud.mode = 'results'
  s.story(2, 0)
  s.tick(3)
  assert.equal(s.sounds.join(), 'click,ship', 'no chime over the round')
  assert.ok(!dock().some((l) => l.includes('FILED')))
  s.ui.hud.mode = 'hidden'
  s.tick(0.1)
  assert.equal(s.sounds.join(), 'click,ship,chime', 'one chime when the screen is free')
  for (const text of ['CHAPTER 2 FILED  /  NEW FRONT PAGE ON THE DOCK', `"${EDITIONS[2].headline}"`, 'New tape on the bench by the door: "03 / Front pages"', `Next: ${CHAPTERS[2].goal}`]) assert.ok(dock().includes(text), `the note says: ${text}`)
  assert.ok(dock().includes('NEW FRONT PAGE  /  CLICK TO READ') && dock().includes(CHAPTERS[2].goal), 'and the dock offers the new edition, with the next goal already under it')
  assert.ok(!s.locked() && !s.ui.startUi.open && !s.ui.zoomUi.active, 'the note takes nothing: no controls, no screen')
  // a cinematic takes the screen: the note steps aside and its clock stops
  s.ui.zoomUi.active = true
  s.tick(30)
  assert.ok(!dock().some((l) => l.includes('FILED')))
  s.ui.zoomUi.active = false
  s.tick(0.1)
  assert.ok(dock().some((l) => l.includes('FILED')), 'and it is still owed its time afterwards')
  s.tick(11)
  assert.ok(!dock().some((l) => l.includes('FILED')), 'then it goes')
  assert.equal(s.sounds.join(), 'click,ship,chime')
  assert.ok(dock().includes('NEW FRONT PAGE  /  CLICK TO READ'), 'the dock keeps offering the edition until it is read')

  // ---- the back issues ----
  s.ui.hud.mode = 'playing'
  assert.equal(s.open(), false, 'the paper cannot be opened over a round')
  s.ui.hud.mode = 'hidden'; s.ui.zoomUi.active = true
  assert.equal(s.open(), false, 'or over a cinematic')
  s.ui.zoomUi.active = false; s.ui.upgradeHud.cinematic = true
  assert.equal(s.open(), false, 'or over the draw')
  s.ui.upgradeHud.cinematic = false; s.lock()
  assert.equal(s.open(), false, 'or while something else holds the controls')
  s.unlock()
  assert.equal(s.ui.startUi.open, false)
  const strip = find(s.everything(), (n) => typeof n.props.onMouseDown === 'function' && labels(n).includes('NEW FRONT PAGE  /  CLICK TO READ'))[0]
  strip.props.onMouseDown()
  assert.equal(s.ui.startUi.open, true, 'a click on the dock\'s story strip opens it')
  assert.equal(s.ui.storyHud.unread, false)
  s.tick(0.5)
  assert.ok(s.locked() && s.ui.zoomUi.active, 'and it holds the player and the screen like any other time')
  let page = labels(s.page())
  for (const text of ["FROM THE SHIP'S FILES, JUNE 1957", EDITIONS[2].headline, 'FROM THE CREW', CHAPTERS[2].goal, 'EARLIER', 'LATER', MISSING.button]) assert.ok(page.includes(text), `it opens at the newest edition: ${text}`)
  assert.ok(!page.includes(WITNESSES.button), 'nobody on the deck is told to go outside')
  assert.equal(button(s.page(), 'LATER').props.onMouseDown, undefined, 'there is nothing later than the newest')
  button(s.page(), 'EARLIER').props.onMouseDown()
  page = labels(s.page())
  for (const text of ["FROM THE SHIP'S FILES, OCTOBER 1974", EDITIONS[1].headline, 'CHAPTER 2 FILED', 'Useful', CHAPTERS[1].goal]) assert.ok(page.includes(text), `the issue before it: ${text}`)
  assert.ok(page.some((l) => l.includes('TAPE 02 / Day two')))
  button(s.page(), 'EARLIER').props.onMouseDown()
  page = labels(s.page())
  for (const text of ['LATE EDITION, THIS MORNING', EDITIONS[0].headline, 'CHAPTER 1 FILED', CHAPTERS[0].goal]) assert.ok(page.includes(text), `the first issue: ${text}`)
  assert.ok(!page.includes('WITNESSES SAY'), 'the reader is the one doing the carrying now')
  assert.equal(button(s.page(), 'EARLIER').props.onMouseDown, undefined, 'there is nothing earlier than the first')
  button(s.page(), 'LATER').props.onMouseDown()
  assert.ok(labels(s.page()).includes(EDITIONS[1].headline))
  s.press('E')
  assert.equal(s.ui.startUi.open, false, 'E puts it down')
  assert.ok(!s.locked(), 'and this time the paper gives the controls back itself: there is no beam to do it')
  assert.equal(s.ui.zoomUi.active, true, 'the same E press is not passed on')
  s.tick(0.2)
  assert.equal(s.ui.zoomUi.active, false)
  s.tick(0.4)
  assert.equal(s.page(), null)
  assert.ok(dock().includes('CHAPTER 3 OF 6  /  FEEDING TIME'), 'the dock is back to the open chapter')
  assert.equal(s.open(), true, 'and it can be opened again')
  button(s.page(), MISSING.button).props.onMouseDown()
  assert.ok(!s.ui.startUi.open && !s.locked(), 'the button puts it down too')
}
// The note keeps clear of the dock: beside it with a shorter title on a small screen, and on a screen
// with no room beside the dock it is left to the dock's own strip
for (const [screen, title] of [[{ w: 1920, h: 1080 }, 'CHAPTER 3 FILED  /  NEW FRONT PAGE ON THE DOCK'], [{ w: 844, h: 390 }, 'CHAPTER 3 FILED  /  NEW FRONT PAGE ON THE DOCK'], [{ w: 667, h: 375 }, 'CHAPTER 3 FILED'], [{ w: 390, h: 844 }, null]]) {
  const s = scene(screen)
  s.story(2, 7); s.arrive(); s.story(3, 0); s.tick(0.1)
  const at = `${screen.w}x${screen.h}`
  const [note] = find(s.everything(), (n) => n.props.uiTransform?.position && labels(n).some((l) => l.includes('FILED')))
  const [dock] = find(s.everything(), (n) => n.props.key === 'dock')
  assert.ok(labels(dock).includes('NEW FRONT PAGE  /  CLICK TO READ'), `${at}: the dock says so`)
  assert.equal(s.sounds.join(), 'click,ship,chime', `${at}: and it is heard`)
  if (!title) { assert.equal(note, undefined, `${at}: no room for a note`); continue }
  assert.ok(labels(note).includes(title), `${at}: the note is titled ${title}`)
  const box = note.props.uiTransform, dockBox = dock.props.uiTransform
  assert.ok(box.position.left >= 12 && box.position.left + box.width <= screen.w - dockBox.position.right - dockBox.width - 11.5, `${at}: the note (${box.position.left.toFixed(0)} to ${(box.position.left + box.width).toFixed(0)}) stops short of the dock (${(screen.w - dockBox.position.right - dockBox.width).toFixed(0)})`)
  if (screen.w === 1920) assert.equal(box.position.left + box.width / 2, 960, 'and is in the middle of a big screen')
}
console.log('PASS: a filed chapter is announced once when the screen is free and clear of the dock, and the editions so far can be reread from the dock')

// ---- the ending -------------------------------------------------------------------------------
{
  const s = scene({ w: 1920, h: 1080 })
  s.player.name = '  <b>Zed</b> the <i>Unready</i> of Antrom Valley  '
  s.story(5, 290)
  s.arrive()
  s.ui.kudosHud.carrying = true
  s.story(6, 0)
  s.tick(0.1)
  const all = () => labels(s.everything())
  for (const text of ['CHAPTER 6 FILED  /  NEW FRONT PAGE ON THE DOCK', `"${EDITIONS[6].headline}"`, 'That was the last chapter. The night shift goes on.']) assert.ok(all().includes(text), `the last note says: ${text}`)
  assert.ok(!all().some((l) => l.includes('New tape')), 'there is no seventh tape to promise')
  s.tick(11)
  assert.equal(s.ui.startUi.open, false, 'the ending waits while the player has a cow in their hands')
  s.ui.kudosHud.carrying = false
  s.ui.hud.mode = 'playing'; s.tick(1)
  assert.equal(s.ui.startUi.open, false, 'and while they are in a round')
  s.ui.hud.mode = 'hidden'; s.tick(0.1)
  assert.equal(s.ui.startUi.open, true, 'then the last edition is put in their hands')
  s.tick(0.5)
  const page = labels(s.page())
  for (const text of ['LATE EDITION, THIS MORNING', EDITIONS[6].headline, 'MISSING', 'Zed the Unready', MISSING.goal, MISSING.tip, MISSING.footer, MISSING.button, 'Case closed: all 6 chapters filed']) assert.ok(page.includes(text), `the ending carries: ${text}`)
  assert.ok(!find(s.page(), (n) => n.type === 'Label').some((n) => /<(?!\/?[bi]>)/.test(String(n.props.value)) || /Zed<|<b><b>/.test(String(n.props.value))), 'a name cannot bring its own markup')
  assert.ok(!button(s.page(), 'EARLIER'), 'the ending is one page')
  s.press('E')
  assert.ok(!s.ui.startUi.open && !s.locked())
  s.tick(30)
  assert.equal(s.ui.startUi.open, false, 'it is shown once')
  assert.ok(all().includes('STORY COMPLETE  /  BACK ISSUES') || button(s.everything(), 'STORY'), 'and the dock keeps the whole run to reread: its story strip, or its STORY button where the tracker has the top of the screen')
  assert.equal(s.open(), true)
  assert.ok(button(s.page(), 'EARLIER').props.onMouseDown && labels(s.page()).includes('MISSING'))

  // a finished story on the next arrival: the last edition, and nothing left to go outside for
  const next = scene({ w: 1920, h: 1080 })
  next.player.name = ''
  next.story(6, 0); next.tick(0.5)
  const front = labels(next.page())
  for (const text of [EDITIONS[6].headline, 'MISSING', 'A local resident', MISSING.button]) assert.ok(front.includes(text), `a finished story arrives on: ${text}`)
  assert.ok(!front.includes(WITNESSES.button))
  next.press('E')
  next.until(() => !next.ui.startUi.open, 3, 'the hand-over')
  assert.ok(next.locked() && next.ui.startUi.arriving, 'and is still taken up to the ship')
  next.until(() => !next.ui.startUi.arriving, 3, 'the beam setting them down')
  assert.ok(!next.locked() && !next.ui.startUi.open)
}
console.log('PASS: the last chapter puts the last edition in the player\'s hands once, when they are free, and it is about them')

// ---- every page fits the screen it is drawn on ---------------------------------------------------
// tests/lib/gazette-scene.cjs `measure` lays the tree out the way flexbox would with the sizes the code
// gives. That proves the arithmetic of the page, not the client's font: the real thing has to be looked
// at in the Explorer.
const LONG_NAME = 'W'.repeat(28)
let pages = 0
function check(s, screen, what, index) {
  const [paper] = find(s.page(), (n) => n.props.uiBackground?.texture?.src === 'images/gazette/paper.jpg')
  assert.ok(paper, `${what}: a sheet of paper`)
  const problems = []
  const size = measure(paper, `${screen.w}x${screen.h} ${what}`, problems)
  assert.equal(problems.join('\n'), '', 'nothing spills out of its box')
  assert.ok(size.w <= screen.w && size.h <= screen.h, `the sheet (${size.w.toFixed(0)}x${size.h.toFixed(0)}) is inside the ${screen.w}x${screen.h} screen`)
  assert.ok(size.h >= screen.h * 0.55 || size.w >= screen.w * 0.9, 'and is big enough to be the screen, not a pop-up')
  const smallest = Math.min(...find(paper, (n) => n.type === 'Label').map((n) => n.props.fontSize))
  assert.ok(smallest >= 7, `no print smaller than 7 px (${smallest.toFixed(1)})`)
  assert.equal(find(paper, (n) => n.props.uiBackground?.texture?.src === `images/gazette/${EDITIONS[index].photo}.jpg`).length, 1, `${what}: with its photograph`)
  assert.ok(labels(paper).includes(dateline(index)), `${what}: and when it was printed (${dateline(index)}), on a phone as well`)
  assert.ok(button(paper, MISSING.button)?.props.onMouseDown || button(paper, WITNESSES.button)?.props.onMouseDown, `${what}: and the way out`)
  pages++
}
for (const screen of SCREENS) {
  assert.equal(scene(screen).start.fitPage(screen.w, screen.h).page, screen.page, `${screen.w}x${screen.h} gets the ${screen.page} page`)
  // arriving at every point of the story, with the longest name and the biggest counts there can be
  for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
    const s = scene(screen)
    s.player.name = LONG_NAME
    s.ui.kudosHud.mass = 9999999
    s.story(chapter, chapter < CHAPTERS.length ? CHAPTERS[chapter].need - 1 : 0)
    s.tick(0.5)
    check(s, screen, `arriving with ${chapter} chapters filed`, chapter)
  }
  // leafing through every issue from the dock, half way through the story and after its end
  for (const chapter of [3, CHAPTERS.length]) {
    const s = scene(screen)
    s.player.name = LONG_NAME
    s.story(chapter, 0)
    s.arrive()
    assert.equal(s.open(), true)
    s.tick(0.5)
    for (let index = chapter; index >= 0; index--) {
      check(s, screen, `issue ${index + 1} of ${chapter + 1}`, index)
      if (index > 0) button(s.page(), 'EARLIER').props.onMouseDown()
    }
  }
  // the ending, opened by itself
  const s = scene(screen)
  s.player.name = LONG_NAME
  s.story(5, 0); s.arrive(); s.story(6, 0); s.tick(11); s.tick(0.1); s.tick(0.5)
  assert.equal(s.ui.startUi.open, true)
  check(s, screen, 'the ending', LAST)
}
console.log(`PASS: ${pages} pages (every edition, arriving, leafing back and ending, on ${SCREENS.length} screens from 360x640 to 4K) fit their sheet and the screen`)

// ---- wiring -----------------------------------------------------------------------------------
const arrival = fs.readFileSync('src/client/arrival.ts', 'utf8')
assert.ok(/if \(startUi\.open\) \{\s*armIn = Math\.min\(armIn, 0\.2\)\s*return\s*\}\s*armIn -= dt/.test(arrival), 'the arrival beam waits for the screen to let go, then fires at once')
assert.ok(/zoomUi\.white = Math\.max\(zoomUi\.white, 0\.7\)/.test(arrival), 'it picks up from the white-out it is handed')
assert.ok(/setHatch\(1\)\s*setBeam\(FLOOR_Y, BEAM_R\)[\s\S]*zoomUi\.white = Math\.max/.test(arrival), 'with the hatch open and the beam already on: the player came up it')
assert.ok(/const SHUT_BY = 0\.76\b/.test(arrival) && /if \(u > 0\.8\) setDown\(\)/.test(arrival), 'the hatch is shut before the beam lets go')
assert.ok(/if \(!startUi\.onLanded\(\) && InputModifier\.has\(engine\.PlayerEntity\)\) InputModifier\.deleteFrom\(engine\.PlayerEntity\)/.test(arrival), 'and setting a player down either hands them to HOW TO PLAY or lets them go')
assert.ok(/let started = false[\s\S]*function system\(dt: number\) \{\s*if \(!started\) \{/.test(arrival), 'and fires once: the paper opened later from the dock does not beam anyone anywhere')
const index = fs.readFileSync('src/index.ts', 'utf8')
assert.ok(/initUi\(StartScreen, TapeLayer\)\s*initStartScreen\(\)\s*initStory\(\)/.test(index), 'the paper and story mode are the first things the client sets up')
assert.ok(index.indexOf('initStartScreen()') < index.indexOf('createArrivalBeam()'))
console.log('PASS: the paper, being taken, the beam, the briefing, the welcome line and the controls follow in that order')
