// The opening (src/shared/opener.ts, played by src/client/startScreen.tsx): the start screen and its
// ENTER button, the walk up to the house (the camera is client/earthZoom.ts's; here a stand-in says
// when it has reached the TV), and the morning news on the TV, with its anchor at his desk: the
// reel of three exhibits in the picture beside him, and then the menu, with the exhibits over his
// shoulder.
// Checks the words, that what is spoken is what is printed and the shots are timed to the spoken
// lines, that the pictures and sounds ship, that nothing plays until ENTER is pressed, that the music
// is off until the player is on the ship, that the walk and the reel can always be skipped, what each
// of the menu's three buttons does, and that every screen of it fits every screen.
// What this cannot check is how it looks, sounds and reads in the client: the street, the walk, the
// camera going in through the window to the TV, the narrator's voice, the effects, the push in on
// the pictures (it is done with the pictures' own coordinates, which a client may not honour: the
// picture is then still), whether the client has a picture ready when its shot comes, and the news:
// the anchor's picture behind the words, the exhibits' picture drawing back over his shoulder, the
// ticker crawling and the TV's glass over it.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const pure = sandbox()
const { OPENER, openerVoice, openerPicture, openerSeconds } = pure.load('src/shared/opener.ts')
const { GAZETTE, WITNESSES, COLLECTED, EDITIONS, MISSING } = pure.load('src/shared/gazette.ts', { './story': 'src/shared/story.ts' })
const { HOW_TO_PLAY } = pure.load('src/shared/howToPlay.ts', { './crew': 'src/shared/crew.ts', './gameConfig': 'src/shared/gameConfig.ts' })
const shots = OPENER.shots

// ---- the words, the pictures, the sounds ---------------------------------------------------------
assert.equal(shots.length, 3, 'three exhibits')
assert.equal(shots.map((s) => s.exhibit.slice(0, 9)).join(), 'EXHIBIT A,EXHIBIT B,EXHIBIT C')
// what a player needs to know before the menu makes sense: cattle are being taken, some who go out to look do not come back, a ship feeds a black hole
assert.ok(/[Cc]attle/.test(shots[0].says) && /missing/.test(shots[0].says))
assert.ok(/go out to look/.test(shots[1].says) && /come back/.test(shots[1].says))
assert.ok(/ship/.test(shots[2].says) && /cows/.test(shots[2].says) && /black hole/.test(shots[2].says))
assert.ok(shots[2].says.endsWith('They appear to be enjoying it.'), 'the last exhibit ends on the game\'s own line')
assert.ok(JSON.parse(fs.readFileSync('scene.json', 'utf8')).display.title.includes('They appear to be enjoying it'), 'which is the line under the World\'s title')
// the start screen has one button, and it is not another PLAY: that is the dock's, and starts a round
assert.equal(OPENER.start.button, 'ENTER')
assert.equal(Object.keys(OPENER.start).join(), 'picture,button,hint', 'and no line of its own: the wordmark, the button and how to press it')
assert.ok(/county office/.test(OPENER.menu.says) && /stay indoors/.test(OPENER.menu.says), 'the menu\'s line is the one instruction there is')
assert.equal(WITNESSES.button, 'GO OUTSIDE', 'and its first button is to do the opposite')
assert.ok(/stay indoors/.test(EDITIONS[0].body), 'which is what this morning\'s paper says the county office said')
assert.ok(/returned again/.test(OPENER.menu.again.says) && /going back out/.test(OPENER.menu.again.says), 'a returning player is told why they are at home again, and what they do about it')
assert.ok(/^COUNTY OFFICE: /.test(OPENER.news.again) && !/return|again|back/i.test(OPENER.news.again), 'and their headline is what the county office makes of it, not their line over again')
// the menu is the morning news, and its story is this morning's paper's
const news = OPENER.news
assert.equal(news.headline, EDITIONS[0].headline, 'the news leads with the front page')
assert.equal(shots[0].picture, EDITIONS[0].photo, 'and its first exhibit is the front page\'s photograph')
assert.ok(news.turn >= 3 && news.turn <= 8, 'at the menu each exhibit is over the anchor\'s shoulder long enough to be looked at')
for (const shot of shots) assert.ok(/^EXHIBIT [A-C]  \/  [A-Z ]+$/.test(shot.exhibit), `an exhibit's label has a short name before the stroke: ${shot.exhibit}`)
// the ticker is the front page, a line at a time: every line is made of the page's own words (a headline may change one, for its tense)
{
  const front = [EDITIONS[0].deck, EDITIONS[0].body, EDITIONS[0].office.headline, EDITIONS[0].office.body].join(' ').toUpperCase().replace(/[.,:]/g, '')
  assert.ok(news.crawl.length >= 4, 'enough lines for a ticker')
  for (const line of news.crawl) {
    const strangers = line.replace(/[.,:]/g, '').split(' ').filter((word) => word.length > 3 && !front.includes(word))
    assert.ok(strangers.length <= 1, `the ticker quotes the paper: ${line} (${strangers.join(', ')})`)
    assert.ok(line.length <= 48, `a line of the ticker is a headline: ${line}`)
  }
  // each stamp is its exhibit's own moment: the ticker does not give it away
  for (const shot of shots) assert.ok(!news.crawl.join(' ').includes(shot.stamp), `${shot.stamp} is not in the ticker`)
  assert.ok(news.crawl[news.crawl.length - 1].startsWith('COUNTY OFFICE: '), 'and the county office has the last word')
  assert.notEqual(news.latest, OPENER.office, 'the ticker\'s heading is its own: what goes by is not all the county office\'s')
}
assert.deepEqual(Object.keys(news.notes).join(), 'outside,guide,paper', 'each button says what it is, in the news\'s words')
assert.ok(/not a cow/i.test(COLLECTED.first) && !/not a cow/i.test(COLLECTED.again), 'the first time, the beam was meant for a cow; after that the ship knows them')
// the county office's three explanations are the ship's own three classifications
const direction = fs.readFileSync('docs/V1-DIRECTION.md', 'utf8')
assert.equal(shots.map((s) => s.stamp).join(' / '), 'WEATHER BALLOON / ATMOSPHERIC INTERFERENCE / SWAMP GAS')
for (const shot of shots) assert.ok(direction.toUpperCase().includes(shot.stamp + '. CONTINUE LOADING.'), `${shot.stamp} is one of the three agreed lines`)
const printed = [
  OPENER.start.button, OPENER.start.hint, OPENER.title.place, OPENER.title.when, OPENER.office, OPENER.skip,
  OPENER.menu.says, OPENER.menu.again.says, OPENER.menu.paper, OPENER.menu.hint, OPENER.menu.back, OPENER.menu.paperHint,
  news.station, news.desk, news.live, news.kicker, news.headline, news.again, news.next, news.latest, ...news.crawl, ...Object.values(news.notes),
  ...shots.flatMap((s) => [s.exhibit, s.says, s.stamp])
]
for (const text of printed) {
  assert.ok(typeof text === 'string' && text.length > 0)
  assert.ok(!/[\u2013\u2014]/.test(text), `no dashes: ${text}`)
  assert.ok(!/\s{2,}|^\s|\s$/.test(text.replace('  /  ', ' / ')), `tidy spacing: ${text}`)
}
for (const shot of shots) {
  assert.ok(shot.says.length <= 96, `a line is short enough to read as it is said (${shot.says.length})`)
  assert.ok(shot.stamp === shot.stamp.toUpperCase() && shot.stamp.length <= 24, `a stamp is a few words in capitals: ${shot.stamp}`)
  assert.ok(shot.zoom.every((z) => z >= 1 && z <= 1.3) && shot.zoom[0] !== shot.zoom[1], 'the picture moves, and never shrinks below the screen')
  assert.ok(shot.toward.every((p) => p >= 0 && p <= 1))
}
// the paper names nobody, and neither does this
assert.ok(!printed.some((text) => /\b(Dale|Tammy|Erwin)\b/.test(text)))
// nor a station that is on the air
assert.ok(!/\b(ABC|CBS|NBC|FOX|CNN|BBC|PBS)\b/.test(printed.join(' ')), 'the station is the valley\'s own')
for (const text of [news.station, news.desk, news.live, news.kicker, news.headline, news.again, news.next, news.latest, ...news.crawl]) assert.equal(text, text.toUpperCase(), `the screen's furniture is in capitals: ${text}`)
assert.ok(news.headline.length <= 32 && news.again.length <= 32, 'a headline is one line')
for (const note of Object.values(news.notes)) assert.ok(note.length <= 24, `a button's note is a few words: ${note}`)
// the menu's first button is the paper's own, so it says the same thing in both places
assert.notEqual(OPENER.menu.paper, WITNESSES.button)
assert.ok(OPENER.menu.hint.toLowerCase().includes(WITNESSES.button.toLowerCase()), 'and the hint says what E does')

// what is spoken is what is printed
const script = JSON.parse(fs.readFileSync('tools/opener-audio.json', 'utf8'))
const spoken = (name) => script.find((line) => line.name === name).text
for (const beat of [...shots, OPENER.menu, OPENER.menu.again]) assert.equal(spoken(beat.voice), beat.says, `${beat.voice} says what is printed`)
assert.equal(new Set(script.filter((line) => line.text).map((line) => line.voice)).size, 1, 'one narrator')

// the shots are timed to the spoken lines (mono 96 kbit/s, as tools/build-opener.mjs writes them: 12,000 bytes a second)
const clip = (name) => {
  const file = openerVoice(name)
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.ok(fs.statSync(file).size < 100 * 1024, `${file} is a small download`)
  return fs.statSync(file).size / 12000
}
for (const shot of shots) {
  const over = OPENER.speakAt + clip(shot.voice)
  assert.ok(shot.stampAt >= over - 0.1 && shot.stampAt <= over + 0.5, `${shot.stamp} comes down as the line ends (${over.toFixed(2)} s, stamp at ${shot.stampAt})`)
  assert.ok(shot.seconds - shot.stampAt >= 1 && shot.seconds - shot.stampAt <= 1.5, 'and is left up long enough to read, not longer')
}
for (const line of [OPENER.menu, OPENER.menu.again]) assert.ok(clip(line.voice) <= 4, 'the menu\'s line is a short one')
assert.ok(openerSeconds() <= 22, `the reel is ${openerSeconds().toFixed(1)} seconds`)
assert.ok(OPENER.title.seconds >= 3 && OPENER.title.seconds <= 6, 'the caption over the street is up long enough to read, and gone before the camera reaches the house')

const jpeg = (file) => {
  const b = fs.readFileSync(file)
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) {
    assert.equal(b[i], 0xff, `${file} is a JPEG`)
    if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc3) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) }
  }
  throw new Error(`${file}: no size found`)
}
assert.equal(new Set(shots.map((s) => s.picture)).size, 3, 'each exhibit has its own picture')
// the exhibits are evidence: three photographs (tools/build-opener.mjs cuts them in grey; that is not checked here).
// The key art is a painted poster, and is the start screen's alone
assert.ok(!shots.some((s) => s.picture === OPENER.start.picture), 'the start screen\'s picture is not one of the exhibits')
{
  const file = openerPicture(OPENER.start.picture)
  assert.equal(JSON.stringify(jpeg(file)), JSON.stringify({ w: 1280, h: 720 }), `${file} is the size it is drawn at`)
  assert.ok(fs.statSync(file).size < 180 * 1024, `${file} is a small download`)
}
for (const shot of shots) {
  const file = openerPicture(shot.picture)
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.equal(JSON.stringify(jpeg(file)), JSON.stringify({ w: 1280, h: 720 }), `${file} is the size it is drawn at`)
  assert.ok(fs.statSync(file).size < 180 * 1024, `${file} is a small download`)
}
// the anchor's picture and the TV's glass
{
  const file = openerPicture(news.picture)
  assert.ok(!shots.some((shot) => shot.picture === news.picture), 'the anchor is not one of the exhibits')
  assert.ok(fs.existsSync(file), `${file} exists`)
  assert.equal(JSON.stringify(jpeg(file)), JSON.stringify({ w: 1280, h: 720 }), `${file} is the size it is drawn at`)
  assert.ok(fs.statSync(file).size < 180 * 1024, `${file} is a small download`)
  assert.ok(fs.existsSync('images/ui/crt.png') && fs.statSync('images/ui/crt.png').size < 40 * 1024, 'the TV\'s glass is a small picture')
  assert.ok(fs.readFileSync('tools/build-opener.mjs', 'utf8').includes(`'${news.picture}'`), 'tools/build-opener.mjs makes the anchor\'s picture')
  assert.ok(fs.readFileSync('tools/ui-chrome.cjs', 'utf8').includes('crt'), 'and tools/ui-chrome.cjs the glass')
}
const sfx = fs.readFileSync('src/client/sfx.ts', 'utf8')
for (const [name, most] of [['slide', 30], ['stamp', 30], ['paper', 30], ['morning', 160]]) {
  assert.ok(sfx.includes(`'sounds/opener/${name}.mp3'`) && fs.existsSync(`sounds/opener/${name}.mp3`), `the ${name} sound exists`)
  assert.ok(fs.statSync(`sounds/opener/${name}.mp3`).size < most * 1024, `and is under ${most} KB`)
}
const ignore = fs.readFileSync('.dclignore', 'utf8')
assert.ok(!/^images\b/m.test(ignore) && !/^sounds\/?$/m.test(ignore) && !/^sounds\/opener/m.test(ignore), 'the pictures and sounds ship with the scene')
assert.ok(/^sounds\/auditions$/m.test(ignore), 'the raw renders do not')
console.log(`PASS: three exhibits say what is going on, in ${openerSeconds().toFixed(1)} seconds; the news leads with the front page; what is spoken is printed, the stamps are timed to the lines, the pictures and sounds ship`)

// ---- the order of it -----------------------------------------------------------------------------
const WELCOME = 'Welcome aboard.'
const BIG = { w: 1920, h: 1080 }
const part = (s, key) => find(s.page(), (n) => n.props.key === key)[0]
const page = (s) => labels(s.page())
const step = (s, seconds) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) s.tick(0.05) }
/** let time pass until `test` holds, and say how long that took */
const took = (s, test, what, most = 12) => {
  let t = 0
  for (; !test(); t += 0.05) {
    assert.ok(t <= most, `${most} seconds passed without ${what}`)
    s.tick(0.05)
  }
  return t
}
/** to within a frame or two of the test's own clock */
const near = (got, want, what) => assert.ok(Math.abs(got - want) <= 0.11, `${what}: ${got.toFixed(2)} s, wanted ${want}`)
const list = (values) => JSON.stringify(values)
/** A stand-in for the house (client/earthZoom.ts fills houseUi in the scene): it counts what it is asked, and the test says when the camera is on the TV. */
const withHouse = (s) => {
  const house = { started: 0, cut: 0, ended: 0, onTv: null }
  s.ui.houseUi.start = (onTv) => { house.started++; house.onTv = onTv; return true }
  s.ui.houseUi.toTv = () => { house.cut++ }
  s.ui.houseUi.end = () => { house.ended++ }
  return house
}
/** press ENTER, once the start screen will take a press */
const play = (s, how = 'E') => {
  s.tick(0.6)
  if (how === 'click') button(s.page(), OPENER.start.button).props.onMouseDown()
  else s.press(how)
}
/** from the start screen to the menu by the shortest way: ENTER, then skip */
const toMenu = (s) => {
  play(s)
  took(s, () => s.sounds.includes('slide') || part(s, 'house'), 'the start screen going dark', 1)
  s.tick(0.6); s.press('F'); s.tick(0.6)
  assert.ok(part(s, 'menu'), 'the menu')
}
/** let the reel run from its first frame, checking each exhibit; `before` is how many things the voice had done already */
const reel = (s, before) => {
  shots.forEach((shot, i) => {
    const count = (sound) => s.sounds.filter((heard) => heard === sound).length
    assert.ok(page(s).includes(shot.exhibit) && part(s, 'picture').props.uiBackground.texture.src === openerPicture(shot.picture), `exhibit ${i + 1} is up`)
    assert.ok(part(s, 'news') && !part(s, 'menu') && part(s, 'anchor').props.uiBackground.texture.src === openerPicture(OPENER.news.picture) && page(s).includes(OPENER.news.headline), 'on the news, beside the anchor, under this morning\'s headline')
    assert.ok(!page(s).includes(shot.says) && s.said.length === before + i, 'for a moment without a word')
    let at = took(s, () => s.said.length > before + i, 'its line')
    near(at, OPENER.speakAt, 'then its line is spoken')
    assert.equal(s.said[before + i], openerVoice(shot.voice))
    assert.ok(page(s).includes(shot.says), 'and printed')
    assert.ok(!page(s).includes(shot.stamp) && !part(s, 'stamp'), 'the county office has not spoken yet')
    assert.ok(labels(find(part(s, 'window'), (n) => n.props.key === 'under')[0]).includes(shot.says), 'the line is under the picture')
    at += took(s, () => count('stamp') > i, 'its stamp')
    near(at, shot.stampAt, 'when the line is over its stamp comes down')
    assert.equal(count('stamp'), i + 1, 'and is heard, once')
    assert.equal(labels(part(s, 'stamp')).join(), [OPENER.office, shot.stamp].join())
    assert.ok(page(s).includes(shot.says))
    assert.ok(part(s, 'stamp').props.uiTransform.borderColor && s.locked() && s.ui.zoomUi.active)
    at += took(s, () => !part(s, 'exhibit') || !labels(part(s, 'exhibit')).includes(shot.exhibit), 'the next shot')
    near(at, shot.seconds, 'it is left up to be read, then gives way')
    assert.equal(count('slide'), Math.min(shots.length, i + 2), i < 2 ? 'to the next exhibit' : 'the last exhibit is not followed by another')
  })
}

// A new player, start to finish: the start screen, ENTER, the street, the TV, the reel, the menu, the ship
{
  const s = scene(BIG, { opener: true })
  const house = withHouse(s)
  s.ui.toast(WELCOME, 12)
  s.tick(0.05)
  assert.ok(s.ui.startUi.open && s.ui.startUi.arriving && s.ui.zoomUi.active && s.locked(), 'it holds the screen and the player from the first frame')
  assert.equal(list(s.ducks), '[0]', 'and the music is off from the first frame')
  for (const text of [OPENER.start.button, OPENER.start.hint]) assert.ok(page(s).includes(text), `the start screen says: ${text}`)
  assert.ok(!labels(s.page()).some((text) => /PLAY|enjoying/.test(text)), 'and neither PLAY nor the game\'s line: the wordmark and one button')
  assert.equal(part(s, 'mark').props.uiBackground.texture.src, 'images/ui/logo.png', 'under the wordmark')
  assert.equal(part(s, 'art').props.uiBackground.texture.src, openerPicture(OPENER.start.picture), 'over the key art')
  assert.equal(find(s.page(), (n) => String(n.props.key).startsWith('ask-')).map((n) => n.props.uiBackground.texture.src).join(), [...shots.map((shot) => openerPicture(shot.picture)), openerPicture(OPENER.news.picture), 'images/ui/crt.png'].join(), 'and asks for the reel\'s pictures, the anchor and the TV\'s glass at once, so they are there when they are wanted')
  assert.equal(labels(s.page()).length, 2, 'nothing else is on it')
  assert.ok(!labels(s.everything()).includes(WELCOME), 'the welcome waits')
  s.press('E')
  button(s.page(), OPENER.start.button).props.onMouseDown()
  assert.equal(s.sounds.length, 0, 'a key or a click still down from the loading screen starts nothing')
  s.story(0, 0)
  step(s, 40)
  assert.ok(page(s).includes(OPENER.start.button) && s.sounds.length === 0 && s.said.length === 0 && house.started === 0, 'and nothing starts by itself: the start screen waits for ENTER, in silence')
  assert.ok(s.locked() && s.ui.startUi.open)

  // ENTER
  s.press('E')
  assert.equal(s.sounds.join(), 'click', 'E presses ENTER')
  s.press('E')
  assert.equal(s.sounds.join(), 'click', 'once')
  near(0.03 + took(s, () => house.started > 0, 'the street', 1), 0.3, 'the start screen goes dark')
  assert.equal(house.started, 1, 'and the camera is put in the street')
  assert.equal(list(s.said), list(['morning']), 'where it is morning')
  assert.equal(s.sounds.join(), 'click')
  assert.equal(s.page().props.uiBackground, undefined, 'nothing is drawn over the street')
  assert.ok(part(s, 'dark').props.uiBackground.color.a > 0.8, 'it comes up out of black')
  assert.ok(part(s, 'bar-top') && part(s, 'bar-bottom') && page(s).includes(OPENER.skip), 'in a film frame, with the way out in the corner')
  near(took(s, () => !part(s, 'dark'), 'the black clearing', 2), 0.7, 'the black clears')
  for (const text of [OPENER.title.place, OPENER.title.when]) assert.ok(page(s).includes(text), `the caption says: ${text}`)
  near(0.7 + took(s, () => !part(s, 'caption'), 'the caption going'), OPENER.title.seconds, 'the caption is up its time')
  step(s, 25)
  assert.ok(part(s, 'house') && house.started === 1 && s.sounds.join() === 'click' && s.said.length === 1, 'the walk takes as long as the camera takes: the reel waits for the TV')
  assert.ok(s.locked() && s.ui.zoomUi.active && s.ui.startUi.open && house.cut === 0)

  // the camera is on the TV
  house.onTv()
  assert.equal(s.sounds.join(), 'click,slide', 'the reel comes on')
  assert.equal(list(s.said), list(['morning', null]), 'and the street is not heard under it')
  house.onTv()
  assert.equal(s.sounds.join(), 'click,slide', 'once')
  s.tick(0.05)
  reel(s, 2)

  // the menu
  assert.ok(part(s, 'menu'), 'then the menu')
  assert.ok(s.page().props.uiBackground.color.a < 0.9, 'the TV shows behind it')
  assert.equal(part(s, 'mark').props.uiBackground.texture.src, 'images/ui/logo.png')
  for (const text of [OPENER.menu.says, WITNESSES.button, HOW_TO_PLAY.title, OPENER.menu.paper, OPENER.menu.hint]) assert.ok(page(s).includes(text), `the menu says: ${text}`)
  // it is the same broadcast: the anchor, live, this morning's headline, the county office's explanations going by, and now what is coming up
  assert.equal(part(s, 'anchor').props.uiBackground.texture.src, openerPicture(OPENER.news.picture), 'the anchor is at his desk')
  for (const text of [OPENER.news.live, OPENER.news.station, OPENER.news.kicker, OPENER.news.headline, OPENER.news.latest, OPENER.news.next, ...Object.values(OPENER.news.notes)]) assert.ok(page(s).includes(text), `the news says: ${text}`)
  assert.ok(!page(s).includes(OPENER.news.again), 'with the new player\'s headline')
  for (const text of OPENER.news.crawl) assert.ok(labels(part(s, 'ticker')).some((line) => line.includes(text)), `the ticker carries: ${text}`)
  assert.equal(page(s).filter((text) => text === OPENER.office).length, 0, 'the county office\'s name is on its stamps, not on the ticker')
  // the reel's last exhibit is still in the picture, which draws back over the anchor's shoulder as COMING UP comes up
  const last = shots[shots.length - 1]
  const wide = () => part(s, 'window').props.uiTransform.width
  const was = wide()
  assert.equal(part(s, 'picture').props.uiBackground.texture.src, openerPicture(last.picture), 'the last exhibit is still up')
  assert.equal(part(s, 'picture').props.uiBackground.color.a, 1, 'and has not blinked')
  assert.ok(part(s, 'menu').props.uiTransform.opacity < 0.1, 'COMING UP is not up yet')
  assert.equal(s.said.length, 6, 'and the menu\'s line is not said at once')
  {
    const crawlAt = () => find(part(s, 'ticker'), (n) => n.props.key === 'crawl-0-0')[0].props.uiTransform.position.left
    const before = crawlAt()
    s.tick(0.2)
    assert.ok(crawlAt() < before, 'the ticker crawls')
  }
  s.press('E')
  assert.equal(s.sounds.includes('ship'), false, 'a key still down from the reel chooses nothing')
  // (a fifth of a second has passed, watching the ticker)
  near(0.016 + 0.2 + took(s, () => s.said.length > 6, 'the menu\'s line'), OPENER.speakAt, 'the narrator says the menu\'s line')
  assert.equal(list(s.said.slice(5)), list([null, openerVoice(OPENER.menu.voice)]), 'a new player is told what the county office says')
  const half = wide()
  s.tick(0.5)
  assert.ok(half < was && wide() < half && wide() < was * 0.6, `the picture draws back (${was.toFixed(0)}, ${half.toFixed(0)}, ${wide().toFixed(0)} px wide)`)
  const there = wide()
  s.tick(0.2)
  assert.equal(wide(), there, 'and stays over his shoulder')
  assert.equal(part(s, 'menu').props.uiTransform.opacity, 1, 'by when COMING UP is up')
  assert.equal(labels(part(s, 'window')).join(), last.exhibit, 'with its name under it')
  assert.equal(labels(part(s, 'stamp')).join(), last.stamp, 'and its stamp still on it')
  {
    const N = OPENER.news
    const carried = labels(part(s, 'ticker'))
    const said = [N.live, last.exhibit, last.stamp, N.station, N.desk, N.kicker, N.headline, OPENER.menu.says, N.next, WITNESSES.button, N.notes.outside, HOW_TO_PLAY.title, N.notes.guide, OPENER.menu.paper, N.notes.paper, OPENER.menu.hint]
    assert.equal(page(s).filter((text) => !carried.includes(text)).sort().join('|'), said.sort().join('|'), 'and nothing else is on it')
  }
  for (const label of [WITNESSES.button, HOW_TO_PLAY.title, OPENER.menu.paper]) assert.ok(button(s.page(), label).props.onMouseDown, `${label} is a button`)
  // the exhibits take turns over his shoulder, each with its own name and stamp, for as long as the menu waits
  {
    const turns = []
    for (let t = 0; t < 30; t += 0.05) {
      s.tick(0.05)
      const src = part(s, 'picture').props.uiBackground.texture.src
      if (turns[turns.length - 1] !== src) turns.push(src)
      const shot = shots.find((candidate) => openerPicture(candidate.picture) === src)
      assert.equal(labels(part(s, 'window')).join(), shot.exhibit)
      assert.equal(labels(part(s, 'stamp')).join(), shot.stamp)
      assert.ok(!part(s, 'exhibit'), 'the label in the corner of the picture is the reel\'s')
    }
    const order = [2, 0, 1, 2, 0, 1, 2].map((i) => openerPicture(shots[i].picture))
    assert.equal(turns.join(), order.slice(0, turns.length).join(), 'in order, from the one the reel ended on')
    assert.ok(turns.length >= 6, `each for ${OPENER.news.turn} seconds`)
  }
  assert.ok(part(s, 'menu') && s.said.length === 7 && house.cut === 0 && house.ended === 0, 'the menu waits, and nothing more is said')
  assert.ok(!labels(s.everything()).includes(WELCOME), 'the welcome has waited all the while')
  assert.equal(list(s.ducks), '[0]', 'and the music is still off')

  // GO OUTSIDE, by E
  s.press('E')
  assert.equal(s.sounds.slice(-2).join(), 'click,ship', 'E goes outside, and the ship is heard coming')
  s.tick(0.4)
  assert.equal(page(s).join(), COLLECTED.first, 'the menu is gone and the ship says why')
  assert.equal(part(s, 'backdrop'), undefined, 'there is no table: it comes for them in front of the TV')
  assert.equal(part(s, 'light').props.uiBackground.texture.src, 'images/ui/beam-glow.png', 'its light comes down into the room')
  assert.ok(s.page().props.uiBackground.color.a < 0.9 && house.ended === 0, 'which is still there behind it')
  s.until(() => part(s, 'white'), 2, 'the white')
  s.until(() => !s.ui.startUi.open, 2, 'the hand-over')
  assert.equal(house.ended, 1, 'under the white the camera is given back')
  assert.equal(s.ui.zoomUi.white, 1)
  assert.equal(s.beam.length, 0, 'the ship\'s beam was not fired by anything before that')
  assert.equal(list(s.ducks), '[0]', 'the music is still off')
  s.until(() => s.ui.startUi.open, 8, 'the briefing')
  assert.ok(page(s).includes(HOW_TO_PLAY.title) && page(s).includes(HOW_TO_PLAY.start), 'a new player who did not read HOW TO PLAY at the menu is briefed on the deck')
  assert.equal(list(s.ducks), '[0,0.3]', 'set down, the music comes on, low behind the briefing')
  s.tick(0.5); s.press('E'); s.tick(0.3)
  assert.equal(list(s.ducks), '[0,0.3,null]', 'and at its own level when the deck is theirs')
  assert.ok(labels(s.everything()).includes(WELCOME), 'the welcome is said now')
  step(s, 30)
  assert.ok(s.said.length === 8 && s.said[7] === null && house.started === 1 && house.ended === 1, 'the opening is over')
}

// A returning player is shown it too, every visit; only the menu's line is theirs, and they are not briefed
{
  const s = scene(BIG, { opener: true })
  const house = withHouse(s)
  s.story(2, 3)
  play(s, 'click')
  assert.equal(s.sounds.join(), 'click', 'a click on ENTER presses it')
  took(s, () => house.started > 0, 'the street', 1)
  step(s, 6); house.onTv()
  took(s, () => part(s, 'menu'), 'the menu', 30)
  took(s, () => s.said.filter(Boolean).length > 4, 'the menu\'s line', 2)
  assert.equal(s.said.filter(Boolean).join(), ['morning', ...shots.map((shot) => openerVoice(shot.voice)), openerVoice(OPENER.menu.again.voice)].join(), 'the same three exhibits, then the news is that they have been returned again')
  assert.ok(page(s).includes(OPENER.menu.again.says) && !page(s).includes(OPENER.menu.says), 'which is what is printed')
  assert.ok(page(s).includes(OPENER.news.again) && !page(s).includes(OPENER.news.headline), 'under a headline of their own')
  s.tick(0.5)
  button(s.page(), WITNESSES.button).props.onMouseDown()
  assert.equal(s.sounds.slice(-2).join(), 'click,ship', 'the button goes outside as E does')
  s.tick(0.4)
  assert.equal(page(s).join(), COLLECTED.again)
  s.until(() => !s.ui.startUi.arriving, 8, 'the beam setting them down')
  assert.ok(!s.ui.startUi.open && house.ended === 1, 'they are set down on the deck, with no briefing')
  assert.equal(list(s.ducks), '[0,null]', 'and the music comes on')
}

// A player nothing is known about is not kept waiting, and is told what the county office says; word that comes during the reel is in time
{
  const s = scene({ w: 1280, h: 720 }, { opener: true })
  play(s)
  near(took(s, () => s.sounds.includes('slide'), 'the reel', 1), 0.3, 'with no house to walk up to, the reel is shown by itself')
  assert.equal(s.said.length, 0, 'and no street is heard')
  s.tick(0.05)
  reel(s, 0)
  assert.equal(s.page().props.uiBackground.color.a, 1, 'the menu is then on black')
  took(s, () => s.said.length > 4, 'the menu\'s line', 2)
  assert.equal(s.said[4], openerVoice(OPENER.menu.voice), 'unheard from, the line is the new player\'s')
  s.story(3, 0); s.tick(0.1)
  assert.ok(page(s).includes(OPENER.menu.says), 'and what was said stays printed')

  const t = scene({ w: 1280, h: 720 }, { opener: true })
  play(t)
  step(t, 6); t.story(4, 0)
  took(t, () => t.said.length > 4, 'the menu\'s line', 30)
  assert.equal(t.said[4], openerVoice(OPENER.menu.again.voice))
}

// The walk and the reel can be skipped at any point, by E, F or a click; whatever was being said stops, and the menu says nothing
for (const [what, when, how] of [['the walk', 0.8, 'E'], ['the walk', 3, 'F'], ['the walk', 9, 'click'], ['an exhibit, mid line', 2, 'F'], ['the second exhibit', shots[0].seconds + 1, 'click'], ['the last exhibit', shots[0].seconds + shots[1].seconds + 5, 'E']]) {
  const s = scene(BIG, { opener: true })
  const house = withHouse(s)
  s.story(0, 0)
  play(s)
  took(s, () => house.started > 0, 'the street', 1)
  const walking = what === 'the walk'
  if (!walking) { step(s, 5); house.onTv() }
  step(s, when)
  const heard = s.sounds.length
  if (how === 'click') s.page().props.onMouseDown()
  else s.press(how)
  s.tick(0.05)
  assert.ok(part(s, 'menu'), `${how} during ${what} goes to the menu`)
  assert.equal(s.said[s.said.length - 1], null, 'whatever was being said is cut off')
  assert.equal(house.cut, walking ? 1 : 0, walking ? 'the camera is cut to the TV' : 'the camera is on the TV already')
  assert.equal(s.sounds.length, heard, 'without a sound')
  const said = s.said.length
  if (how === 'E') {
    s.press('E')
    assert.ok(part(s, 'menu'), 'a second press on its heels chooses nothing')
  }
  step(s, 30)
  assert.ok(page(s).includes(OPENER.menu.says) && s.said.length === said, 'the menu\'s line is printed and not said')
  if (walking) house.onTv()
  assert.ok(part(s, 'menu') && s.sounds.length === heard, 'and the reel does not come on over the menu')
  assert.ok(s.ui.startUi.open && s.locked() && house.ended === 0, 'the menu waits')
}
// a click on the street in its first half second is not a skip
{
  const s = scene(BIG, { opener: true })
  const house = withHouse(s)
  play(s)
  took(s, () => house.started > 0, 'the street', 1)
  s.tick(0.2); s.page().props.onMouseDown(); s.press('E')
  assert.ok(part(s, 'house') && house.cut === 0)
}
console.log('PASS: the start screen waits for ENTER in silence; the street, the TV, the reel and the menu follow; the menu is the morning news, and a returning player is its story; E, F or a click skips to the menu and stops the narrator; the music comes on when the player is set down')

// ---- the menu's three buttons --------------------------------------------------------------------
{
  const s = scene(BIG, { opener: true })
  const house = withHouse(s)
  s.story(0, 0)
  // the ship flies a new player to their first round when the opening lets go of them (startUi.onFly, tests/feed.cjs)
  let flown = 0
  s.ui.startUi.onFly = () => flown++
  toMenu(s)
  const choose = (label) => button(s.page(), label).props.onMouseDown()
  const said = s.said.filter(Boolean).length

  // HOW TO PLAY is read there and put down again
  choose(HOW_TO_PLAY.title)
  assert.equal(s.sounds[s.sounds.length - 1], 'click')
  s.tick(0.05)
  assert.ok(page(s).includes(HOW_TO_PLAY.title) && page(s).includes(HOW_TO_PLAY.done) && !page(s).includes(HOW_TO_PLAY.start), 'HOW TO PLAY opens, with a way back and not a way in')
  assert.equal(part(s, 'backdrop').props.uiBackground.texture.src, 'images/ui/bg-briefing.jpg')
  s.press('E')
  assert.ok(page(s).includes(HOW_TO_PLAY.title), 'the press that opened it does not close it')
  s.tick(0.4); s.press('F')
  assert.ok(part(s, 'menu'), 'F puts it down, back at the menu')
  s.press('E')
  assert.ok(part(s, 'menu') && !s.sounds.includes('ship'), 'and the press that closed it reports for nothing')
  s.tick(0.6); choose(HOW_TO_PLAY.title); s.tick(0.4)
  button(s.page(), HOW_TO_PLAY.done).props.onMouseDown()
  assert.ok(part(s, 'menu'), 'as does its button')

  // READ THE PAPER puts it on the table, with a way back
  s.tick(0.6); choose(OPENER.menu.paper)
  assert.equal(s.sounds[s.sounds.length - 1], 'paper', 'the paper is heard landing')
  s.press('E')
  assert.ok(!s.sounds.includes('ship'), 'a press made as it lands does not answer it')
  s.tick(0.6)
  for (const text of [GAZETTE.name, 'WITNESSES SAY', WITNESSES.button, OPENER.menu.back, OPENER.menu.paperHint]) assert.ok(page(s).includes(text), `the paper carries: ${text}`)
  assert.equal(part(s, 'backdrop').props.uiBackground.texture.src, 'images/ui/bg-desk.jpg', 'on the kitchen table')
  assert.ok(!page(s).includes(WITNESSES.hint))
  s.press('F')
  assert.ok(part(s, 'menu') && !s.sounds.includes('ship'), 'F puts it down, back at the menu')
  s.tick(0.6); choose(OPENER.menu.paper); s.tick(0.6)
  button(s.page(), OPENER.menu.back).props.onMouseDown()
  assert.ok(part(s, 'menu'), 'as does BACK')
  assert.equal(s.said.filter(Boolean).length, said, 'none of which the narrator has a word about')
  assert.equal(list(s.ducks), '[0]', 'and the music stays off behind all of it')
  assert.equal(house.ended, 0)

  // and its own GO OUTSIDE does what the menu's does, from the table
  s.tick(0.6); choose(OPENER.menu.paper); s.tick(0.6)
  s.press('E')
  assert.equal(s.sounds.slice(-2).join(), 'click,ship', 'E answers the paper')
  s.tick(0.4)
  assert.equal(page(s).join(), COLLECTED.first)
  assert.equal(part(s, 'backdrop').props.uiBackground.texture.src, 'images/ui/bg-desk.jpg', 'and the ship comes for them at the table (tests/start-screen.cjs)')
  s.until(() => !s.ui.startUi.open, 3, 'the hand-over')
  assert.equal(house.ended, 1, 'the camera is given back all the same')
  s.until(() => !s.ui.startUi.arriving, 8, 'the beam setting them down')
  assert.ok(!s.ui.startUi.open, 'having read HOW TO PLAY at the menu, a new player is not shown it again on the deck')
  assert.equal(list(s.ducks), '[0,null]')
  assert.equal(flown, 0, 'nothing they did at the menu, the table or in the beam flew them anywhere')
  s.tick(0.5)
  assert.ok(!s.locked() && !s.ui.zoomUi.active)
  assert.equal(flown, 1, 'with no briefing to put down, the ship takes a new player up as soon as the beam has let go')
  // from the dock it is the same sheet it always was
  s.tick(1)
  assert.equal(s.guide(), true)
  s.tick(0.5)
  assert.ok(page(s).includes(HOW_TO_PLAY.done))
  s.press('E'); s.tick(1)
  assert.equal(flown, 1, 'and only then')
  assert.equal(s.open(), true)
  s.tick(0.5)
  assert.ok(page(s).includes(GAZETTE.name) && !page(s).includes(OPENER.menu.back) && !page(s).includes(OPENER.menu.paperHint), 'and the paper from the dock has no menu behind it')
}
// a finished story: the last edition, read from the menu, can be put down as well
{
  const s = scene(BIG, { opener: true })
  withHouse(s)
  s.story(6, 0)
  toMenu(s)
  button(s.page(), OPENER.menu.paper).props.onMouseDown(); s.tick(0.6)
  assert.ok(page(s).includes(MISSING.button) && page(s).includes(OPENER.menu.back))
  s.press('F')
  assert.ok(part(s, 'menu'))
}
// without the opening (how the other tests start) the paper is simply there, with no menu behind it
{
  const s = scene(BIG)
  s.story(0, 0); s.tick(0.5)
  assert.ok(page(s).includes(GAZETTE.name) && page(s).includes(WITNESSES.hint) && !page(s).includes(OPENER.menu.back) && s.sounds.length === 0 && s.said.length === 0)
  assert.equal(list(s.ducks), '[0]')
}
console.log('PASS: GO OUTSIDE gets the player taken from in front of the TV; HOW TO PLAY is read at the menu and not shown again on the deck; READ THE PAPER puts it on the table, where F or BACK puts it down and E answers it')

// ---- every screen of it fits every screen --------------------------------------------------------
let frames = 0
for (const screen of SCREENS) {
  const at = `${screen.w}x${screen.h}`
  const bar = Math.round(screen.h * 0.09)
  const box = (node) => ({ left: node.props.uiTransform.position.left, top: node.props.uiTransform.position.top, w: node.props.uiTransform.width, h: node.props.uiTransform.height })
  const covers = (b, what) => assert.ok(b.left <= 0.01 && b.top <= 0.01 && b.left + b.w >= screen.w - 0.01 && b.top + b.h >= screen.h - 0.01, `${at}: ${what} covers the screen`)
  const inside = (b, what, top = 0, bottom = screen.h) => assert.ok(b.left >= 0 && b.left + b.w <= screen.w + 0.01 && b.top >= top && b.top + b.h <= bottom + 0.01, `${at}: ${what} is inside the frame`)
  const fits = (node, what) => {
    const problems = []
    const size = measure(node, `${at} ${what}`, problems)
    assert.equal(problems.join('\n'), '', `${at}: ${what} holds what is in it`)
    return size
  }
  /** a column in the middle of the screen: what is laid out in it (not what is pinned behind it) fits the screen */
  const column = (node, what, smallest) => {
    const size = fits({ ...node, props: { ...node.props, uiTransform: { flexDirection: 'column' } }, children: node.children.filter((c) => c.props.uiTransform?.positionType !== 'absolute') }, what)
    assert.ok(size.w <= screen.w - 16 && size.h <= screen.h - 16, `${at}: ${what} (${size.w.toFixed(0)}x${size.h.toFixed(0)}) is inside the screen`)
    const sizes = find(node, (n) => n.type === 'Label').map((n) => n.props.fontSize)
    assert.ok(Math.min(...sizes) >= smallest, `${at}: ${what} has no print smaller than ${smallest} px (${Math.min(...sizes).toFixed(1)})`)
  }
  /**
   * The news, during the reel and at the menu: the anchor's picture covers a wide screen, and is
   * a band across the top of an upright one; LIVE, the exhibits' picture (beside him during the
   * reel; over his shoulder at the menu, when there is room for it), the words under him, the
   * ticker and the way out or COMING UP are each inside the screen, hold what is in them and keep
   * clear of each other; the picture is unstretched and to the right of him; the ticker's words
   * come out from under its heading and reach the far edge; the glass is under the buttons; and
   * nothing is in print smaller than 11 px.
   */
  const news = (sc, what) => {
    const root = part(sc, 'news')
    assert.ok(root, `${at}: ${what}: the news is on`)
    const piece = (key) => find(root, (n) => n.props.key === key)[0]
    const reel = !piece('menu')
    const way = reel ? 'skip' : 'menu'
    const tall = screen.h > screen.w
    const anchor = box(piece('anchor'))
    assert.ok(Math.abs(anchor.w / anchor.h - 16 / 9) < 0.001, `${at}: ${what}: the anchor is unstretched`)
    if (tall) assert.ok(Math.abs(anchor.left) < 0.01 && Math.abs(anchor.w - screen.w) < 0.01 && anchor.top >= 0, `${at}: ${what}: the anchor's picture is a band across the top`)
    else {
      covers(anchor, `${what}: the anchor's picture`)
      assert.ok(Math.abs(anchor.left) < 0.01, `${at}: ${what}: kept to its left edge, where he sits`)
    }
    assert.ok(!!piece('studio') === tall, `${at}: ${what}: an upright screen has the studio's dark under the band`)
    const boxes = {}
    for (const key of ['live', 'window', 'lower', 'ticker', way]) {
      const node = piece(key)
      if (!node) { assert.ok(key === 'window' && !reel, `${at}: ${what}: ${key} is drawn`); continue }
      boxes[key] = box(node)
      inside(boxes[key], `${what}: ${key}`)
      // the ticker's words are pinned in it and run off its end; its head is measured below
      if (key !== 'ticker') fits(node, `${what}: ${key}`)
    }
    const names = Object.keys(boxes)
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
      const a = boxes[names[i]], b = boxes[names[j]]
      const apart = a.left + a.w <= b.left + 0.01 || b.left + b.w <= a.left + 0.01 || a.top + a.h <= b.top + 0.01 || b.top + b.h <= a.top + 0.01
      assert.ok(apart, `${at}: ${what}: ${names[i]} is clear of ${names[j]}`)
    }
    // the words on the anchor's picture are on it; so is the exhibits' picture, except during the reel on an upright screen, where it is under the ticker
    const below = reel && tall
    for (const key of ['live', 'lower', ...(below ? [] : ['window'])]) if (boxes[key]) assert.ok(boxes[key].top >= anchor.top - 0.01 && boxes[key].top + boxes[key].h <= anchor.top + anchor.h + 0.01, `${at}: ${what}: ${key} is on the anchor's picture`)
    let pic = null
    if (boxes.window) {
      const [picture, under] = piece('window').children
      const frame = piece('window').props.uiTransform.borderWidth
      pic = { left: boxes.window.left + frame, top: boxes.window.top + frame, w: picture.props.uiTransform.width, h: picture.props.uiTransform.height }
      assert.ok(picture.props.key === 'picture' && under.props.key === 'under' && Math.abs(pic.w / pic.h - 16 / 9) < 0.001, `${at}: ${what}: the exhibits' picture is unstretched`)
      if (below) assert.ok(boxes.window.top >= boxes.ticker.top + boxes.ticker.h, `${at}: ${what}: and is under the ticker`)
      else assert.ok(boxes.window.left >= anchor.w * (reel ? 0.37 : 0.33) - 0.01, `${at}: ${what}: and is beside him, not on him`)
      // what is shown of it is a part of the picture, of the picture's own shape
      const uv = picture.props.uiBackground.uvs
      const wide = uv[4] - uv[0], high = uv[3] - uv[1]
      assert.ok(uv.length === 8 && uv[0] === uv[2] && uv[4] === uv[6] && uv[3] === uv[5] && uv[1] === uv[7], `${at}: ${what}: its corners are bottom left, top left, top right, bottom right`)
      assert.ok(uv[0] >= -1e-9 && uv[4] <= 1 + 1e-9 && uv[1] >= -1e-9 && uv[3] <= 1 + 1e-9 && wide > 0.75 && Math.abs(wide - high) < 1e-9, `${at}: ${what}: pushed in on, never past its edge (${uv.map((n) => n.toFixed(3)).join(' ')})`)
      // a stamp on it is on it
      const stamp = piece('stamp')
      if (stamp && !reel) {
        const slip = box(stamp)
        assert.ok(slip.left >= pic.left && slip.left + slip.w <= pic.left + pic.w + 0.01 && slip.top >= pic.top && slip.top + slip.h <= pic.top + pic.h + 0.01, `${at}: ${what}: the stamp is on the picture`)
        fits(stamp, `${what}: the stamp`)
      }
    } else assert.ok(!piece('stamp'), `${at}: ${what}: no stamp without its picture`)
    // the ticker: its heading, then the words, which come out from under it and reach the far edge of the screen
    const ticker = piece('ticker')
    const heading = find(ticker, (n) => n.props.key === 'latest')[0]
    fits(heading, `${what}: the ticker's heading`)
    assert.ok(heading.props.uiTransform.width <= screen.w * 0.3, `${at}: ${what}: which leaves the strip to the words`)
    const crawl = find(ticker, (n) => /^crawl-/.test(n.props.key || ''))
    const first = crawl[0].props.uiTransform, last = crawl[crawl.length - 1].props.uiTransform
    assert.ok(first.position.left <= heading.props.uiTransform.width + first.height, `${at}: ${what}: the ticker's words come out from under its heading`)
    assert.ok(last.position.left + last.width >= screen.w, `${at}: ${what}: and reach the far edge`)
    for (const line of crawl) assert.ok(line.props.uiTransform.width >= line.props.value.length * line.props.fontSize * 0.68, `${at}: ${what}: a line of the ticker is as wide as its words`)
    // the lines go by one after another, evenly, round and round with no hole where they come round, and a dot between each two
    assert.equal(crawl.length % OPENER.news.crawl.length, 0)
    const dots = find(ticker, (n) => /^dot-/.test(n.props.key || ''))
    assert.equal(dots.length, crawl.length, `${at}: ${what}: a dot after every line of the ticker`)
    crawl.forEach((line, i) => {
      const here = line.props.uiTransform, dot = dots[i].props.uiTransform
      assert.equal(line.props.value, OPENER.news.crawl[i % OPENER.news.crawl.length], `${at}: ${what}: the ticker's lines are in the paper's order`)
      assert.equal(line.props.textAlign, 'middle-center')
      const end = here.position.left + here.width
      const next = crawl[i + 1] ? crawl[i + 1].props.uiTransform.position.left : end + (crawl[1].props.uiTransform.position.left - first.position.left - first.width)
      const room = next - end
      assert.ok(room >= here.height * 0.4 && room <= here.height, `${at}: ${what}: the ticker's lines are a little apart (${room.toFixed(1)} px)`)
      assert.ok(Math.abs(dot.position.left + dot.width / 2 - (end + room / 2)) < 0.01 && Math.abs(dot.position.top + dot.height / 2 - here.height / 2) < 0.01, `${at}: ${what}: with the dot half way between them`)
      assert.ok(dot.width >= 3 && dot.width === dot.height && dot.borderRadius === dot.width / 2, `${at}: ${what}: and the dot is round`)
    })
    // the glass is over the broadcast and under the way out or the buttons, and takes no clicks
    const order = root.children.filter(Boolean).map((n) => n.props.key)
    assert.ok(order.indexOf('glass') > order.indexOf('ticker') && order.indexOf('glass') < order.indexOf(way), `${at}: ${what}: the TV's glass is under the buttons`)
    assert.ok(!piece('glass').props.onMouseDown)
    covers(box(piece('glass')), `${what}: the TV's glass`)
    // (the heading on a stamp is small on a small screen, as it was: the word under it is the stamp)
    const sizes = find(root, (n) => n.type === 'Label' && n.props.key !== 'office').map((n) => n.props.fontSize)
    assert.ok(Math.min(...sizes) >= 11, `${at}: ${what} has no print smaller than 11 px (${Math.min(...sizes).toFixed(1)})`)
    return { piece, boxes, pic, tall }
  }
  /** the plate a line is printed on: inside the screen, with room for its words */
  const plate = (said, low) => {
    const [inner] = said.children
    const top = said.props.uiTransform.position.top, wide = inner.props.uiTransform.width, high = inner.props.uiTransform.height
    assert.ok(wide <= screen.w - 24 && top >= 0 && top + high <= low, `${at}: the line's plate is inside the screen`)
    fits(inner, 'the line')
    assert.ok(inner.children[0].props.fontSize >= 14)
    return { top, high }
  }
  const seen = new Set()

  // the start screen
  const s = scene(screen, { opener: true })
  const house = withHouse(s)
  s.story(0, 0)
  s.tick(0.6)
  covers(box(part(s, 'art')), 'the key art')
  assert.ok(Math.abs(box(part(s, 'art')).w / box(part(s, 'art')).h - 16 / 9) < 0.001, `${at}: unstretched`)
  const mark = part(s, 'mark').props.uiTransform
  assert.ok(mark.width <= screen.w - 32 && Math.abs(mark.width / mark.height - 4) < 0.001, `${at}: the wordmark is inside the screen, at its own shape`)
  column(part(s, 'start'), 'the start screen', 11)
  // the picture is the two cows: the wordmark is over the beam above their faces, and ENTER and its hint are
  // below their chins, on the grass or as near to it as the screen has room for
  {
    const art = box(part(s, 'art')), logo = box(part(s, 'mark')), foot = box(part(s, 'foot'))
    const down = (b) => (b - art.top) / art.h
    inside(logo, 'the wordmark')
    inside(foot, 'ENTER and its hint')
    fits(part(s, 'foot'), 'ENTER and its hint')
    assert.ok(labels(part(s, 'foot')).join() === [OPENER.start.button, OPENER.start.hint].join(), `${at}: ENTER and its hint, in that order, and nothing else`)
    assert.ok(Math.abs(down(logo.top + logo.h / 2) - s.start.START_ART.mark) < 0.02, `${at}: the wordmark is over the beam (${down(logo.top + logo.h / 2).toFixed(2)} down the picture)`)
    assert.ok(down(logo.top + logo.h) <= s.start.START_ART.faces - 0.1, `${at}: and ends above the cows' faces`)
    assert.ok(down(foot.top) >= s.start.START_ART.faces, `${at}: ENTER is below the cows' faces (${down(foot.top).toFixed(2)} down the picture)`)
    assert.ok(foot.top >= logo.top + logo.h, `${at}: and below the wordmark`)
  }
  assert.ok(button(s.page(), OPENER.start.button).props.uiTransform.height >= 32, `${at}: ENTER is big enough to press`)
  seen.add('start')

  // the street: the caption and the way out
  s.press('E')
  took(s, () => house.started > 0, 'the street', 1)
  s.tick(1.5)
  inside(box(part(s, 'caption')), 'the caption', bar, screen.h - bar)
  fits(part(s, 'caption'), 'the caption')
  fits(part(s, 'skip'), 'the way out')
  assert.equal(box(part(s, 'bar-top')).h, bar)
  seen.add('street')

  // the reel: on the news, in the picture beside the anchor
  house.onTv()
  let slipWas = 0
  for (let t = 0; t < openerSeconds() - 0.05; t += 0.05) {
    s.tick(0.05)
    assert.ok(part(s, 'news') && !part(s, 'menu'), `${at}: the reel is up at ${t.toFixed(2)} s`)
    const shot = shots.find((candidate) => labels(part(s, 'exhibit')).includes(candidate.exhibit))
    seen.add(shot.picture)
    const { piece, pic, tall } = news(s, `the reel at ${t.toFixed(2)} s`)
    assert.equal(part(s, 'picture').props.uiBackground.texture.src, openerPicture(shot.picture))
    assert.ok(pic.w >= screen.w * (tall ? 0.85 : 0.5), `${at}: the exhibit is the big thing on the screen (${pic.w.toFixed(0)} px wide)`)
    // its label, in the corner of the picture
    const tag = box(part(s, 'exhibit'))
    assert.ok(tag.left >= pic.left && tag.left + tag.w <= pic.left + pic.w && tag.top >= pic.top && tag.top + tag.h <= pic.top + pic.h * 0.3, `${at}: the exhibit's label is in the corner of its picture`)
    assert.ok(part(s, 'exhibit').children[0].props.fontSize >= 11)
    // the line, under it
    const said = piece('said')
    if (said) assert.ok(said.props.value === shot.says && said.props.fontSize >= 13, `${at}: the line is under the picture, big enough to read`)
    const stamp = piece('stamp')
    // the stamp comes down big for an eighth of a second; it is measured once it has settled
    const settled = stamp && stamp.props.uiTransform.width === slipWas
    slipWas = stamp ? stamp.props.uiTransform.width : 0
    if (settled) {
      const slip = box(stamp)
      assert.ok(slip.left >= pic.left && slip.left + slip.w <= pic.left + pic.w + 0.01 && slip.top >= tag.top + tag.h && slip.top + slip.h <= pic.top + pic.h + 0.01, `${at}: ${shot.stamp} is on the picture, under its label and over the line`)
      fits(stamp, 'the stamp')
      assert.ok(find(stamp, (n) => n.props.key === 'word')[0].props.fontSize >= 12)
      // across the foot of the picture, so that what it shows can be seen over the stamp
      assert.ok(slip.top >= pic.top + pic.h * 0.5, `${at}: ${shot.stamp} leaves the upper half of the picture to be seen`)
      // a rubber stamp's impression: a heavy rule with a fine one inside it
      const [impression] = stamp.children
      assert.ok(stamp.props.uiTransform.borderWidth > impression.props.uiTransform.borderWidth && impression.props.uiTransform.borderWidth >= 1, `${at}: the stamp has its two rules`)
      seen.add(shot.stamp)
    }
    frames++
  }

  // the menu, with either line
  took(s, () => part(s, 'menu'), 'the menu', 1)
  s.tick(0.6)
  // each exhibit in turn over his shoulder, and by the end of it the ticker has come all the way across
  const turns = new Set()
  for (let turn = 0; turn < shots.length; turn++) {
    const { pic } = news(s, `the menu, turn ${turn + 1}`)
    if (pic) turns.add(part(s, 'picture').props.uiBackground.texture.src)
    step(s, OPENER.news.turn)
  }
  const { pic: over } = news(s, 'the menu')
  assert.equal(turns.size, over ? shots.length : 0, `${at}: all three exhibits take their turn`)
  for (const label of [WITNESSES.button, HOW_TO_PLAY.title, OPENER.menu.paper]) assert.ok(button(s.page(), label).props.uiTransform.height >= 29 && button(s.page(), label).children[0].props.fontSize >= 12, `${at}: ${label} is big enough to press and read`)
  seen.add('menu')
  const back = scene(screen, { opener: true })
  back.story(5, 1)
  toMenu(back)
  assert.ok(page(back).includes(OPENER.menu.again.says))
  assert.equal(part(back, 'picture') ? part(back, 'picture').props.uiBackground.texture.src : openerPicture(shots[0].picture), openerPicture(shots[0].picture), `${at}: after a skip the exhibits start from the first`)
  news(back, 'a returning player\'s menu')

  // the paper opened from it: the sheet still fits with BACK beside the way in
  for (const [chapter, index] of [[0, 0], [5, 5], [6, 6]]) {
    const p = scene(screen, { opener: true })
    p.player.name = 'W'.repeat(28)
    p.story(chapter, 0)
    toMenu(p)
    button(p.page(), OPENER.menu.paper).props.onMouseDown(); p.tick(0.6)
    const [paper] = find(p.page(), (n) => n.props.uiBackground?.texture?.src === 'images/gazette/paper.jpg')
    const size = fits(paper, `edition ${index + 1} from the menu`)
    assert.ok(size.w <= screen.w && size.h <= screen.h, `${at}: the sheet is inside the screen`)
    assert.ok(button(paper, OPENER.menu.back).props.onMouseDown && (button(paper, WITNESSES.button) || button(paper, MISSING.button)).props.onMouseDown, `${at}: with the way back and the way in`)
    assert.equal(find(paper, (n) => n.props.uiBackground?.texture?.src === `images/gazette/${EDITIONS[index].photo}.jpg`).length, 1)
  }

  // taken from in front of the TV
  s.press('E'); s.tick(0.5)
  plate(find(s.page(), (n) => n.props.key === 'said')[0], screen.h)
  seen.add('taken')
  assert.equal(seen.size, 10, `${at}: the start screen, the street, three pictures, three stamps, the menu and being taken were all drawn (${[...seen].join(', ')})`)
}
console.log(`PASS: the start screen, the street's caption, ${frames} frames of the reel on the news, its menu with each exhibit in turn, the paper opened from it and being taken, on ${SCREENS.length} screens from 360x640 to 4K: the pictures cover the screen, everything fits and keeps clear of everything else`)

// ---- wiring -----------------------------------------------------------------------------------
const index = fs.readFileSync('src/index.ts', 'utf8')
assert.ok(/initUi\(StartScreen, TapeLayer\)\s*initStartScreen\(\)\s*initStory\(\)/.test(index), 'the scene starts at the start screen: initStartScreen() is called with nothing switched off')
assert.ok(index.indexOf('initStartScreen()') < index.indexOf('initMusic(video)') && index.indexOf('initMusic(video)') < index.indexOf('createEarthZoom(video)'), 'before the music is set up, so it starts off')
const start = fs.readFileSync('src/client/startScreen.tsx', 'utf8')
assert.ok(/export function initStartScreen\(fromStart = true\)[\s\S]*?duckMusic\(0\)/.test(start))
const music = fs.readFileSync('src/client/music.ts', 'utf8')
assert.ok(/export function initMusic\(videoEntity: Entity\) \{\s*player = videoEntity\s*(\/\/[^\n]*\s*)*applyVolume\(\)/.test(music), 'the music player takes up the level asked for before it existed')
const zoom = fs.readFileSync('src/client/earthZoom.ts', 'utf8')
assert.ok(/houseUi\.start = startHouse\s*houseUi\.toTv = houseToTv\s*houseUi\.end = endHouse/.test(zoom), 'the house is the infinite zoom\'s street, living room and TV')
assert.ok(/function startHouse\(onTv: \(\) => void\): boolean \{\s*if \(zoom \|\| !earthEntity\(\)\) return false/.test(zoom), 'and says so when it cannot be used')
// one of the player in the picture at a time: the one at the TV waits under the floor, and takes its place in the same step that removes the one outside
assert.ok(/const HOUSE_WAITING = Vector3\.create\(HOUSE_STAND\.x, -8, HOUSE_STAND\.z\)/.test(zoom) && /const inside = spawnDouble\(roomRoot, HOUSE_WAITING, 0\)/.test(zoom), 'the double in the living room starts out of sight')
assert.ok(/function goneIn\(z: [^)]*\) \{\s*z\.leg = null\s*if \(z\.townDouble\) engine\.removeEntity\(z\.townDouble\)\s*z\.townDouble = null\s*swingDoor\(false\)\s*const o = z\.opening\s*if \(!o \|\| o\.seated\) return\s*o\.seated = true\s*Transform\.getMutable\(o\.inside\)\.position = Vector3\.clone\(HOUSE_ENTER\)/.test(zoom), 'and comes in from the hall only once the one outside is through the front door and removed')
assert.ok(/if \(!z\.opening\.seated && t >= z\.path\.key\('window-out'\)\.t\) goneIn\(z\)/.test(zoom), 'by the window at the latest')
assert.ok(/const ROOM_WALK = \[[^\]]*HOUSE_STAND\]/.test(zoom), 'and walks to its place by the TV')
// the walk goes in by the front door: up the porch steps, the door swings open, in, and it shuts behind
const layoutSrc = fs.readFileSync('src/client/earthLayout.ts', 'utf8')
assert.ok(/export const DOOR_BASE = Vector3\.create\(0\.3, GROUND_Y \+ 0\.61, -2\.45\)/.test(layoutSrc) && /export const PORCH_Y = GROUND_Y \+ 0\.59/.test(layoutSrc), 'the door and porch are where the house model has them')
assert.ok(/const HOUSE_WALK = \[[\s\S]*?PORCH_Y[\s\S]*?\]\r?\n/.test(zoom) && /const HOUSE_IN = Vector3\.create\(DOOR_BASE\.x, PORCH_Y, DOOR_BASE\.z \+ 0\.9\)/.test(zoom), 'the walk climbs the porch and ends behind the doorway')
assert.ok(/else swingDoor\(true\)/.test(zoom) && /if \(z\.porchT >= DOOR_SWING \* 0\.6\) z\.leg = beginLeg\(dbl, HOUSE_IN, 1\.4\)/.test(zoom), 'the door opens before the double goes in')
assert.ok(/legPos\(z\.leg\)\.z > DOOR_BASE\.z/.test(zoom), 'and the camera sets off as it crosses the doorway')
assert.equal((zoom.match(/swingDoor\(false, 0\)/g) || []).length, 3, 'the door is shut again at the start, on a skip and at the end')
assert.ok(fs.existsSync('images/earth-door.jpg') && fs.existsSync('sounds/door-open.mp3') && fs.existsSync('sounds/door-close.mp3'), 'with its picture and sounds')
assert.equal(zoom.split('Vector3.clone(HOUSE_STAND)').length - 1, 0, 'it is never put straight there')
assert.ok(/export function narrate\(src: string \| null, volume = 1\)[\s\S]*else if \(AudioSource\.has\(narrator\)\) AudioSource\.deleteFrom\(narrator\)/.test(sfx), 'the narrator has its own emitter, so a line can be cut off')
console.log('PASS: the scene starts at the start screen with the music off, the house is the zoom\'s own set and is gone into by its front door, and the narrator can be stopped (wiring only)')
