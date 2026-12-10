// The tapes by the door: which are on the bench (src/shared/tapes.ts), the recorder (src/client/radio.ts)
// and what it puts on the screen (src/client/tapeDeck.tsx), run against the stubs in tests/lib/gazette-scene.cjs.
// What the tapes say is tested in tests/story.cjs.
//
// This proves the rules, the keys and the arithmetic of the three pieces on every screen. It cannot show the
// bench standing in the dome, the pictures or how the client draws any of it: that has to be looked at.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const pure = sandbox()
const { shelf, upNext, step, cueAt, clock, recClock, spoken, isSound, written, LINGER } = pure.load('src/shared/tapes.ts')
const { RADIO_EPISODES } = pure.load('src/client/radioScript.ts')
const { MISSING_TIME, MISSING_TIME_JUMP } = pure.load('src/client/missingTime.ts')
const { CHAPTERS } = pure.load('src/shared/story.ts')
const { COSMOS_TIERS } = pure.load('src/shared/cosmos.ts')
const TAPES = [...RADIO_EPISODES, MISSING_TIME]
const BLANK = TAPES.length - 1
const name = (i) => (i === BLANK ? 'UNMARKED TAPE' : 'TAPE ' + TAPES[i].title.replace(' / ', '  /  '))

// ---- the rules ----------------------------------------------------------------------------------
{
  const states = (slots) => slots.map((s) => s.state).join()
  // somebody who has just arrived, in a World that has fed the hole nothing
  let slots = shelf(TAPES, { reach: 0, chapter: 0, fresh: [0], playing: -1 })
  assert.equal(slots.length, 7, 'seven cassettes: the six of the story and the one with nothing written on it')
  assert.equal(states(slots), 'new,missing,missing,missing,missing,missing,have', 'the first tape and the blank one are there from the start')
  assert.equal(slots.map((s) => s.number).join(), '1,2,3,4,5,6,0', 'the story\'s tapes are numbered, the blank one is not')
  assert.equal(slots.map((s) => s.chapter).join(), '0,1,2,3,4,5,0', 'a missing tape knows the chapter that brings it')
  assert.equal(slots.map((s) => s.open).join(), 'false,true,false,false,false,false,false', 'and whether that is the chapter the player is on')
  assert.equal(upNext(slots, -1), 0, 'the tape to reach for is the new one')
  // three chapters in, the fourth tape in the recorder
  slots = shelf(TAPES, { reach: 3, chapter: 3, fresh: [3], playing: 3 })
  assert.equal(states(slots), 'have,have,have,playing,missing,missing,have', 'the one playing is the one playing, new or not')
  assert.equal(upNext(slots, 3), 3)
  assert.equal(upNext(shelf(TAPES, { reach: 3, chapter: 3, fresh: [1], playing: 2 }), 2), 2, 'with a tape in the recorder, that is the one: it is what the bench was opened over')
  assert.equal(slots[4].open, true)
  // the World got there first: the tapes are on the bench before the player's own story has reached them
  slots = shelf(TAPES, { reach: 5, chapter: 1, fresh: [], playing: -1 })
  assert.equal(states(slots), 'have,have,have,have,have,have,have')
  assert.equal(upNext(slots, -1), 5, 'with nothing new and nothing played this visit, it is the latest tape of the story')
  assert.equal(upNext(slots, 5), BLANK, 'then the one after the last played')
  assert.equal(upNext(slots, BLANK), 0, 'and round to the first')
  slots = shelf(TAPES, { reach: 1, chapter: 1, fresh: [], playing: -1 })
  assert.equal(upNext(slots, 1), BLANK, 'missing tapes are passed over')
  assert.equal(upNext(shelf(TAPES, { reach: 2, chapter: 2, fresh: [2, 1], playing: -1 }), 0), 1, 'the lowest new tape first: they are a story, in order')
  assert.equal(step(slots, 0, 1), 1)
  assert.equal(step(slots, 1, 1), 2, 'every slot can be looked at, the missing ones too')
  assert.equal(step(slots, BLANK, 1), 0)
  assert.equal(step(slots, 0, -1), BLANK)

  const tape = TAPES[0], [first, second] = tape.cues
  assert.equal(cueAt(tape, first.at - 0.01), null, 'nothing is printed before anything is said')
  assert.equal(cueAt(tape, first.at + 0.1).text, first.text)
  assert.equal(cueAt(tape, second.at + 0.01).text, second.text, 'the next line takes over the moment it starts')
  const end = tape.cues.at(-1)
  assert.equal(cueAt(tape, end.at + end.seconds + LINGER - 0.01).text, end.text)
  assert.equal(cueAt(tape, end.at + end.seconds + LINGER + 0.01), null, 'and the last line goes when it has been said')
  assert.equal([clock(0), clock(7.9), clock(61), clock(-3)].join(), '0:00,0:07,1:01,0:00')
  assert.equal(recClock(0, MISSING_TIME_JUMP), 'REC 02:14:00')
  assert.equal(recClock(MISSING_TIME_JUMP - 0.1, MISSING_TIME_JUMP), 'REC 02:14:04')
  assert.equal(recClock(MISSING_TIME_JUMP, MISSING_TIME_JUMP), 'REC 02:25:00', 'the blank tape\'s counter is suddenly eleven minutes later')
  assert.equal(recClock(MISSING_TIME_JUMP + 9.2, MISSING_TIME_JUMP), 'REC 02:25:09')
  assert.equal(spoken(MISSING_TIME.cues[0]), 'Cargo check. Four accounted for. Outer hatch is...', 'the recorder\'s stamp is on its counter, not typed into what is said')
  assert.ok(MISSING_TIME.cues.every((cue) => !/REC/.test(spoken(cue))))
  assert.equal(MISSING_TIME.cues.filter(isSound).map(spoken).join(), '[Two knocks from inside the hatch]', 'a noise is a noise, and nobody is named as saying it')
  assert.ok(RADIO_EPISODES.every((tape) => !tape.cues.some(isSound)))
  assert.equal(JSON.stringify(written(TAPES[1])), JSON.stringify({ number: '02', name: TAPES[1].title.slice(5) }))
  assert.equal(JSON.stringify(written(MISSING_TIME)), JSON.stringify({ number: '', name: '' }), 'nothing is written on the cargo check')
  assert.equal(MISSING_TIME.tier, 0)
  console.log('PASS: seven cassettes, the ones a player has and the ones to come, the one to reach for, the line being said and the two counters')
}

// ---- the recorder ---------------------------------------------------------------------------------
const run = (s, seconds) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) s.tick(0.05) }
const key = (root, k) => find(root, (n) => n.props.key === k)[0]
const said = (s) => labels(s.everything())
/** a new player, set down on the deck by the beam and through HOW TO PLAY */
function arrived(screen = { w: 1920, h: 1080 }, chapter = 0) {
  const s = scene(screen)
  s.fed(0, true)
  s.story(chapter, 0)
  s.arrive()
  s.tick(0.1)
  return s
}
{
  const s = arrived()
  const deck = s.deck.tapeUi
  // what stands in the dome: a bench, a recorder, a cassette for every tape, one thing to click, one word on it
  const models = [...s.parts.values()].map((p) => p.model).filter(Boolean)
  assert.equal(models.filter((m) => m === 'models/tapes/tape-bench.glb').length, 1)
  assert.equal(models.filter((m) => m === 'models/tapes/tape-recorder.glb').length, 1)
  const cassettes = [...s.parts.values()].filter((p) => p.model === 'models/tapes/cassette.glb')
  assert.equal(cassettes.length, TAPES.length, 'a cassette on the bench for each tape')
  assert.equal(cassettes.map((c) => c.scale.x).join(), '1,0,0,0,0,0,1', 'and only the ones this player has are there')
  const prompts = [...s.parts.values()].filter((p) => p.pointer)
  assert.equal(prompts.length, 1, 'one thing to click')
  assert.equal(prompts[0].pointer.length, 1, 'with one prompt')
  assert.equal(prompts[0].pointer[0].eventInfo.hoverText, 'Tapes', 'of one word')
  const source = fs.readFileSync('src/client/radio.ts', 'utf8')
  assert.ok(!/TextShape|Billboard|MeshRenderer|subtitle\(|toast\(/.test(source), 'nothing is written in the air, no box stands in for a table, and the tapes do not talk through the toasts')
  assert.ok(!/distanceSquared|toScene/.test(source), 'and walking away does not stop a tape')
  for (const file of ['models/tapes/tape-bench.glb', 'models/tapes/tape-recorder.glb', 'models/tapes/cassette.glb']) assert.ok(fs.statSync(file).size < 600 * 1024, `${file} is a small download`)

  // the tape left in the recorder is offered to somebody who has never been here
  assert.equal(deck.offer, 0, 'a new player is offered the first tape once they stand free')
  assert.ok(said(s).includes('LEFT IN THE RECORDER BY THE DOOR') && said(s).includes(name(0)) && said(s).includes('PLAY'), 'by name, with where it is and the key that plays it')
  assert.ok(!s.locked() && !s.ui.zoomUi.active, 'the offer takes nothing: no controls, no screen')
  assert.equal(key(s.everything(), 'tape-offer').props.uiBackground.texture.src, 'images/ui/plate-tape-gold.png')

  // 1 plays it there and then
  s.press('1')
  assert.equal(deck.playing, 0)
  assert.equal(deck.offer, -1)
  assert.equal(s.sounds.at(-1), 'tape-play', 'the play key is heard going down')
  assert.equal(s.ducks.at(-1), 0.025, 'and the room\'s music stands back')
  assert.equal(s.tapes.length, 0, 'the tape itself starts a moment after the key')
  run(s, 0.7)
  assert.equal(s.tapes.length, 1)
  assert.equal(JSON.stringify(s.tapes[0]), JSON.stringify({ audioClipUrl: TAPES[0].src, playing: true, loop: false, volume: 1, global: true }), 'full volume wherever the listener stands')
  assert.ok(!s.locked() && !s.ui.zoomUi.active, 'a tape that is playing leaves the player free to get on with it')
  assert.ok(said(s).includes('CARGO'), 'with the dock still there')
  assert.equal(s.radio.isRadioPlaying(), true)

  // the card: who is speaking, what they are saying, the recorder under it
  const cue = TAPES[0].cues[0]
  run(s, cue.at + 0.3)
  let card = key(s.everything(), 'tape-card')
  assert.equal(card.props.uiBackground.texture.src, 'images/ui/plate-tape.png', 'the card is the recorder\'s own box, not the ship\'s')
  assert.equal(key(card, 'who').props.value, `<b>${cue.who.toUpperCase()}</b>`, 'the speaker is named')
  assert.equal(key(card, 'said').props.value, cue.text, 'over what they are saying')
  assert.ok(labels(card).includes(name(0)), 'and the tape is named')
  assert.match(key(card, 'count').props.value, new RegExp(`^0:0\\d / ${clock(TAPES[0].seconds)}$`), 'with how far in it is, and how long it runs')
  const other = TAPES[0].cues.find((c) => c.who !== cue.who)
  run(s, other.at - deck.t + 0.1)
  card = key(s.everything(), 'tape-card')
  assert.equal(key(card, 'who').props.value, `<b>${other.who.toUpperCase()}</b>`)
  assert.notEqual(JSON.stringify(key(card, 'who').props.color), JSON.stringify(s.deck.VOICES[cue.who].color), 'each of the two in their own colour')
  // a toast while it plays is said above the card, not under it
  s.ui.toast('Golden cow in the cargo bay. It pays five times over.', 7)
  s.ui.pickupHud.text = 'E'
  card = key(s.everything(), 'tape-card')
  const top = card.props.uiTransform.position.bottom + card.props.uiTransform.height
  assert.ok(110 + s.ui.speechUi.lift >= top + 6, `the pick up prompt (${110 + s.ui.speechUi.lift}) sits clear of the card (${top.toFixed(0)})`)
  assert.ok(said(s).includes('Golden cow in the cargo bay. It pays five times over.'), 'and the toast is not held back')
  s.ui.pickupHud.text = ''

  // 1 stops it; a tape that was not played through is still new
  s.press('1')
  assert.equal(deck.playing, -1)
  assert.equal(s.tapes[0].playing, false)
  assert.equal(s.sounds.at(-1), 'tape-stop', 'the key is heard coming up')
  assert.equal(s.ducks.at(-1), null, 'and the music comes back')
  assert.equal(key(s.everything(), 'tape-card'), undefined)
  assert.equal(s.ui.speechUi.lift, 0, 'what is said at the foot of the screen goes back where it was')
  assert.equal(deck.slots[0].state, 'new')
  assert.equal(deck.offer, -1, 'stopping a tape is not asking to be offered it again')

  // ---- the bench ----
  s.ui.hud.mode = 'playing'; s.press('click')
  assert.equal(deck.open, false, 'the bench cannot be opened over a round')
  s.ui.hud.mode = 'hidden'; s.ui.upgradeHud.cinematic = true; s.press('click')
  assert.equal(deck.open, false, 'or over the draw')
  s.ui.upgradeHud.cinematic = false; s.lock(); s.press('click')
  assert.equal(deck.open, false, 'or while something else holds the controls')
  s.unlock(); s.press('click')
  assert.equal(deck.open, true, 'a click on the bench lays the tapes out')
  assert.equal(s.sounds.at(-1), 'tape-shelf')
  s.tick(0.3)
  assert.ok(s.locked() && s.ui.zoomUi.active, 'the bench has the screen and the player stays put, as with the paper')
  assert.equal(s.open(), false, 'so the paper cannot be opened over it')
  let page = said(s)
  assert.ok(page.includes('THE TAPES') && !page.includes('CARGO'), 'the tapes, and no dock behind them')
  assert.equal(deck.pick, 0, 'the new tape is the one picked')
  assert.ok(page.includes(name(0)) && page.includes(clock(TAPES[0].seconds)) && page.includes('New. You have not played it yet.'))
  assert.ok(page.includes('NEW') && !page.includes('PLAYING'))
  const pictures = () => find(s.everything(), (n) => /^slot-/.test(n.props.key || '')).map((n) => n.children[0].props.uiBackground.texture.src.replace('images/tapes/', ''))
  assert.equal(pictures().join(), 'tape-1.png,gap-2.png,gap-3.png,gap-4.png,gap-5.png,gap-6.png,tape-blank.png', 'the tapes that are there, and an outline for each that is not')
  // 2 and 1 choose; a tape that is not there says how to get it, and cannot be played
  s.press('2')
  assert.equal(deck.pick, 1)
  s.ui.kudosHud.mass = 4
  s.tick(1.1)
  page = said(s)
  assert.ok(page.includes('TAPE 02') && page.includes('NOT HERE YET'))
  assert.ok(page.includes(`Yours when you file chapter 1: ${CHAPTERS[0].goal} Or once everyone has fed the hole ${COSMOS_TIERS[1]} cows. So far: 4.`), 'the next tape names the chapter that brings it, its goal, and what everyone together would have to do')
  s.press('E')
  assert.ok(deck.open && deck.playing === -1, 'E on a tape that is not there does nothing')
  s.press('2')
  assert.ok(said(s).includes(`Comes after chapter 2 of your story, or once everyone has fed the hole ${COSMOS_TIERS[2]} cows.`), 'a later one only says when')
  s.press('1'); s.press('1'); s.press('1')
  assert.equal(deck.pick, BLANK, 'round the end to the blank one')
  assert.ok(said(s).includes('UNMARKED TAPE') && said(s).includes('It was in with the others. Play it whenever you like.'))
  // E plays the one picked and gives the screen back
  s.press('E')
  assert.equal(deck.playing, BLANK)
  assert.equal(deck.open, false, 'playing a tape closes the bench')
  s.tick(0.1)
  assert.ok(s.ui.zoomUi.active, 'the E that played it is not passed on to a cow')
  s.tick(0.3)
  assert.ok(!s.locked() && !s.ui.zoomUi.active, 'and the player walks off with it playing')
  // the blank tape: nobody is named, a noise is a noise, and its counter is the clock it was recorded with
  run(s, 0.6 + MISSING_TIME.cues[0].at)
  card = key(s.everything(), 'tape-card')
  assert.equal(key(card, 'who').props.value, '<b>A MAN</b>', 'on the blank tape the same two voices are not named')
  assert.equal(key(card, 'said').props.value, 'Cargo check. Four accounted for. Outer hatch is...')
  assert.match(key(card, 'count').props.value, /^REC 02:14:0\d$/)
  run(s, MISSING_TIME_JUMP - deck.t + 0.2)
  assert.match(key(key(s.everything(), 'tape-card'), 'count').props.value, /^REC 02:25:0\d$/, 'eleven minutes go missing on the counter, where they can be seen')
  run(s, MISSING_TIME.cues[2].at - deck.t + 0.2)
  card = key(s.everything(), 'tape-card')
  assert.equal(key(card, 'who').props.value, '')
  assert.equal(key(card, 'said').props.value, '[Two knocks from inside the hatch]')
  // back at the bench while it plays: it is the one picked, and E stops it
  s.press('click'); s.tick(0.3)
  assert.equal(deck.pick, BLANK)
  assert.ok(said(s).includes('PLAYING') && said(s).includes('In the recorder, playing.') && said(s).includes('STOP'))
  assert.equal(s.tapes.at(-1).playing, true, 'looking at the bench does not stop the tape')
  s.press('E')
  assert.ok(deck.playing === -1 && deck.open, 'E stops it and the bench stays')
  // a cassette can be clicked; F closes
  const slot = (i) => key(s.everything(), 'slot-' + i)
  slot(3).props.onMouseEnter()
  assert.equal(deck.pick, 3, 'the pointer picks')
  slot(3).props.onMouseDown()
  assert.ok(deck.open && deck.playing === -1, 'a click on a tape that is not there only looks at it')
  s.press('F')
  assert.equal(deck.open, false)
  s.tick(0.3)
  assert.ok(!s.locked() && !s.ui.zoomUi.active && s.deck.TapeLayer() === null, 'F closes it and everything is given back')
  s.press('click'); s.tick(0.3)
  slot(0).props.onMouseDown()
  assert.ok(deck.playing === 0 && !deck.open, 'a click on a tape plays it')
  s.tick(0.3)

  // played to the end: it is no longer new, the key comes up, the music comes back
  run(s, TAPES[0].seconds + 1.5)
  assert.equal(deck.playing, -1)
  assert.equal(s.sounds.at(-1), 'tape-stop')
  assert.equal(s.ducks.at(-1), null)
  assert.equal(deck.slots[0].state, 'have', 'a tape played through is not new any more')
  assert.equal(deck.offer, -1, 'and with nothing else new, nothing is offered')

  // a chapter filed puts the next tape on the bench and offers it
  s.story(1, 0)
  s.tick(0.1)
  assert.equal(deck.slots[1].state, 'new')
  assert.equal([...s.parts.values()].filter((p) => p.model === 'models/tapes/cassette.glb').map((c) => c.scale.x).join(), '1,1,0,0,0,0,1', 'its cassette is on the bench')
  assert.equal(deck.offer, 1)
  assert.ok(said(s).includes('NEW TAPE ON THE BENCH BY THE DOOR') && said(s).includes(name(1)))
  assert.ok(said(s).includes(`New tape on the bench by the door: "${TAPES[1].title}"`), 'while the chapter\'s note says the same at the top of the screen')
  // the offer waits out a round and comes back; it is not taken away by one
  s.ui.hud.mode = 'playing'; s.tick(0.1)
  assert.equal(deck.offer, -1, 'nothing is offered over a round')
  s.press('1')
  assert.equal(deck.playing, -1, 'and 1 plays nothing there')
  s.ui.hud.mode = 'hidden'; s.tick(0.1)
  assert.equal(deck.offer, 1, 'it is offered again when the round is over')
  // nor to somebody being walked through their first cow
  s.ui.guideHud.step = 2; s.tick(0.1)
  assert.equal(deck.offer, -1)
  s.ui.guideHud.step = 0; s.tick(0.1)
  assert.equal(deck.offer, 1)
  // left alone, it goes; the tape is still new, and the bench still says so
  run(s, 21)
  assert.equal(deck.offer, -1, 'an offer nobody takes goes away')
  assert.equal(deck.slots[1].state, 'new')
  run(s, 30)
  assert.equal(deck.offer, -1, 'and does not come back by itself')

  // two chapters at once, and the World feeding the hole: the lowest new tape is offered, and the next after it
  s.story(2, 0); s.tick(0.1)
  assert.equal(deck.offer, 1, 'the tapes are a story: the earliest one not played is the one offered')
  s.fed(3)
  s.tick(0.1)
  assert.equal(deck.slots.map((x) => x.state).join(), 'have,new,new,new,missing,missing,have', 'the World\'s feeding brings tapes too')
  s.press('1'); s.tick(0.5)
  assert.equal(deck.playing, 1)
  // cut off by a round: it stops without a word, is still new, and is offered again afterwards
  run(s, 3)
  s.ui.hud.mode = 'countdown'; s.tick(0.1)
  assert.equal(deck.playing, -1, 'a round stops the tape')
  assert.equal(s.tapes.at(-1).playing, false)
  assert.equal(s.ducks.at(-1), null)
  assert.equal(deck.slots[1].state, 'new')
  s.ui.hud.mode = 'hidden'; s.tick(0.1)
  assert.equal(deck.offer, 1, 'and it is offered again when the round is over')
  s.press('1')
  run(s, TAPES[1].seconds + 1.5)
  assert.equal(deck.slots[1].state, 'have')
  assert.equal(deck.offer, 2, 'one tape over and another waiting: it is offered next')
  // the paper and the tour stop a tape as well
  s.press('1'); run(s, 2)
  assert.equal(deck.playing, 2)
  assert.equal(s.open(), true)
  s.tick(0.1)
  assert.equal(deck.playing, -1, 'the paper stops the tape')
  s.tick(1); s.press('E')
  s.until(() => deck.offer === 2, 5, 'the tape being offered again after the paper')
  s.press('1'); run(s, 2)
  s.world.tour = true; s.tick(0.1)
  assert.equal(deck.playing, -1, 'and so does the tour')
  s.world.tour = false
  console.log('PASS: a bench, a recorder and a cassette a tape; the offer, 1 to play and stop, the card, the bench with its keys and clicks, tapes that are not there yet, and everything that stops a tape')
}

// somebody who has been here before is offered nothing on arriving; what was on the bench is just on the bench
{
  const s = arrived({ w: 1920, h: 1080 }, 3)
  const deck = s.deck.tapeUi
  run(s, 2)
  assert.equal(deck.offer, -1, 'nothing is offered to a returning player who has earned nothing new')
  assert.equal(deck.slots.map((x) => x.state).join(), 'have,have,have,have,missing,missing,have')
  s.press('click'); s.tick(0.3)
  assert.equal(deck.pick, 3, 'the bench opens on the latest tape they have')
  s.press('F'); s.tick(0.3)
  // the World's first word on arriving is where it already was, not news
  const t = scene({ w: 1920, h: 1080 })
  t.fed(4, true); t.story(1, 0); t.arrive(); run(t, 1)
  assert.equal(t.deck.tapeUi.slots.map((x) => x.state).join(), 'have,have,have,have,have,missing,have')
  assert.equal(t.deck.tapeUi.offer, -1)
  console.log('PASS: a returning player finds their tapes on the bench and is offered nothing they did not just earn')
}

// ---- TAPES on the dock: the same screen, from anywhere on the ship -------------------------------
for (const screen of SCREENS) {
  const s = arrived(screen, 3)
  const deck = s.deck.tapeUi
  const what = `${screen.w}x${screen.h}`
  run(s, 12)
  const tapes = () => button(s.everything(), 'TAPES')
  assert.ok(tapes(), `${what}: the dock has a TAPES button`)
  assert.equal(tapes().props.uiBackground.texture.src, 'images/ui/tile.png', `${what}: plain while every tape there has been met`)
  // it cannot be opened over anything the bench itself cannot
  s.lock(); tapes().props.onMouseDown()
  assert.equal(deck.open, false, `${what}: not while something else holds the controls`)
  s.unlock(); tapes().props.onMouseDown()
  assert.equal(deck.open, true, `${what}: a click lays the tapes out, as a click on the bench does`)
  assert.equal(s.sounds.at(-1), 'tape-shelf')
  s.tick(0.3)
  assert.ok(s.locked() && s.ui.zoomUi.active && !tapes() && labels(s.everything()).includes('THE TAPES'), `${what}: the tapes have the screen, and the dock is not behind them`)
  assert.equal(deck.pick, 3, `${what}: opened on the latest tape they have`)
  s.press('E')
  assert.ok(deck.playing === 3 && !deck.open, `${what}: E plays it and gives the screen back`)
  s.tick(0.5)
  assert.ok(!s.locked() && !s.ui.zoomUi.active && tapes(), `${what}: and the dock is back, with the tape playing`)
  s.press('1')
  assert.equal(deck.playing, -1)
  // a chapter filed brings a new tape: the button is gold until it has been played through
  s.story(4, 0); s.tick(0.1)
  assert.equal(deck.slots[4].state, 'new')
  run(s, 25)
  assert.equal(tapes().props.uiBackground.texture.src, 'images/ui/button-gold.png', `${what}: gold while a tape has not been played`)
  tapes().props.onMouseDown(); s.tick(0.3)
  assert.equal(deck.pick, 4, `${what}: and it opens on the new one`)
  s.press('E'); s.tick(0.5)
  run(s, TAPES[4].seconds + 1.5)
  assert.equal(deck.playing, -1)
  assert.equal(tapes().props.uiBackground.texture.src, 'images/ui/tile.png', `${what}: plain again once it has been heard`)
}
console.log(`PASS: on ${SCREENS.length} screens TAPES on the dock opens the tapes from anywhere on the ship, never over what the bench cannot be opened over, and is gold while a tape has not been played`)

// ---- every screen -------------------------------------------------------------------------------
const png = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) } }
const box = (node) => { const t = node.props.uiTransform; return { l: t.position.left, t: t.position.top, r: t.position.left + t.width, b: t.position.top + t.height } }
const apart = (a, b) => a.r <= b.l + 0.5 || b.r <= a.l + 0.5 || a.b <= b.t + 0.5 || b.b <= a.t + 0.5
let drawn = 0
for (const screen of SCREENS) {
  const at = `${screen.w}x${screen.h}`
  const fits = (node, what) => {
    const problems = []
    const size = measure(node, `${at} ${what}`, problems)
    assert.equal(problems.join('\n'), '', `${at}: ${what} holds what is in it`)
    return size
  }
  const s = arrived(screen, 2)
  const deck = s.deck.tapeUi
  s.ui.kudosHud.mass = COSMOS_TIERS[3] - 1
  s.story(3, 0); s.tick(0.1)

  // the offer, for the longest name there is, both ways it is worded
  const longest = TAPES.slice(0, 6).map((_, i) => i).sort((a, b) => TAPES[b].title.length - TAPES[a].title.length)[0]
  for (const first of [false, true]) {
    Object.assign(deck, { offer: longest, offerLeft: 10, first })
    const offer = key(s.everything(), 'tape-offer')
    const size = fits(offer, 'the offer'), tr = offer.props.uiTransform
    assert.ok(tr.position.left >= 12 && tr.position.left + size.w <= screen.w - 12 && tr.position.bottom >= 8, `${at}: the offer is inside the screen`)
    assert.ok(tr.position.bottom + tr.height <= 110 - 6, `${at}: and under the pick up prompt`)
    assert.ok(tr.height >= 32 && tr.width >= 32, `${at}: its frame has room for its corners`)
    assert.ok(labels(offer).some((l) => /^(NEW TAPE|LEFT IN THE RECORDER)/.test(l)) && labels(offer).includes(name(longest)))
    drawn++
  }
  deck.offer = -1

  // the card, for every tape, at its longest line
  for (let i = 0; i < TAPES.length; i++) {
    const tape = TAPES[i], long = [...tape.cues].sort((a, b) => spoken(b).length - spoken(a).length)[0]
    Object.assign(deck, { playing: i, t: long.at + 0.1 })
    s.tick(0)
    const root = s.everything()
    const card = key(root, 'tape-card')
    assert.equal(key(card, 'said').props.value, spoken(long))
    const size = fits(card, `the card of ${tape.title}`), tr = card.props.uiTransform
    assert.ok(tr.position.left >= 12 && tr.position.left + size.w <= screen.w - 12 && tr.position.bottom >= 8, `${at}: the card is inside the screen`)
    assert.ok(tr.position.bottom + tr.height + 6 <= 110 + s.ui.speechUi.lift, `${at}: the pick up prompt and the toasts are lifted clear of it`)
    assert.ok(tr.position.bottom + tr.height <= screen.h * 0.36, `${at}: and it stays at the foot of the screen (${tr.height.toFixed(0)} px high)`)
    const lines = Math.round(key(card, 'said').props.uiTransform.height / (key(card, 'said').props.fontSize * 1.3))
    if (screen.page === 'full') assert.ok(lines <= 3, `${at}: no line of ${tape.title} is more than three lines of type (${lines})`)
    // the same height from its first line to its last: it does not jump about as they talk
    deck.t = tape.cues[0].at + 0.1
    assert.equal(key(s.everything(), 'tape-card').props.uiTransform.height, tr.height, `${at}: ${tape.title}: the card keeps its height`)
    drawn++
  }
  Object.assign(deck, { playing: -1, t: 0 })
  s.tick(0.05)

  // the bench: a tape playing, one new, two still to come, each of them looked at in turn
  s.press('click'); s.tick(0.3)
  assert.equal(deck.open, true, `${at}: the bench opens`)
  s.deck.tapeUi.onUse(0); s.tick(0.3)
  s.press('click'); s.tick(0.3)
  assert.ok(deck.open && deck.playing === 0)
  for (let pick = 0; pick < TAPES.length; pick++) {
    deck.pick = pick
    const root = key(s.everything(), 'tape-bench')
    const slots = find(root, (n) => /^slot-/.test(n.props.key || ''))
    assert.equal(slots.length, TAPES.length, `${at}: all seven are laid out`)
    const about = key(root, 'about'), keys = key(root, 'keys'), head = key(root, 'head')
    fits(about, 'the box under the tapes'); fits(keys, 'the keys'); fits(head, 'the heading')
    assert.ok(about.props.uiTransform.height >= 32)
    const boxes = [...slots.map(box), box(about), box(keys), box(head)]
    boxes.forEach((b, i) => {
      assert.ok(b.l >= 4 && b.t >= 4 && b.r <= screen.w - 4 && b.b <= screen.h - 4, `${at}: piece ${i} of the bench is inside the screen (${JSON.stringify(b)})`)
      boxes.slice(i + 1).forEach((c, j) => assert.ok(apart(b, c), `${at}: pieces ${i} and ${i + 1 + j} of the bench keep clear of each other`))
    })
    for (const cell of slots) {
      const picture = cell.children[0], tr = picture.props.uiTransform, real = png(picture.props.uiBackground.texture.src)
      assert.ok(Math.abs(tr.width / tr.height - real.w / real.h) < 0.02, `${at}: a cassette is drawn at its own proportions`)
      assert.ok(tr.width >= 96, `${at}: and big enough to make out (${tr.width} px)`)
      fits(cell, 'a cassette')
    }
    const picked = slots.filter((n) => n.props.uiTransform.borderColor.a !== 0)
    assert.equal(picked.length, 1, `${at}: one tape is picked`)
    assert.equal(picked[0].props.key, 'slot-' + pick)
    for (const chip of find(root, (n) => /^chip-/.test(n.props.key || ''))) {
      fits(chip, 'a chip')
      const cell = box(slots[Number(chip.props.key.slice(5))]), c = box(chip)
      assert.ok(c.l >= cell.l && c.r <= cell.r && c.t >= cell.t && c.b <= cell.b, `${at}: a chip sits on its own cassette`)
    }
    assert.equal(find(root, (n) => /^chip-/.test(n.props.key || '')).map((n) => labels(n)[0]).join(), 'PLAYING,NEW')
    drawn++
  }
  const bench = key(s.everything(), 'bench')
  assert.equal(bench.props.uiTransform.width, screen.w)
  const [u0, v0, , v1, u1] = bench.props.uiBackground.uvs
  assert.ok(Math.abs(((u1 - u0) * 1280) / ((v1 - v0) * 720) - screen.w / screen.h) < 0.01, `${at}: the bench top covers the screen unstretched`)
}
console.log(`PASS: ${drawn} drawings (the offer, the card of every tape at its longest line, the bench with each tape picked) on ${SCREENS.length} screens from 360x640 to 4K: everything fits, keeps clear of everything else, and the card never covers the prompt`)

// ---- what ships -----------------------------------------------------------------------------------
{
  const art = (file, w, h, most) => {
    assert.ok(fs.existsSync(file), `${file} exists`)
    if (file.endsWith('.png')) assert.equal(JSON.stringify(png(file)), JSON.stringify({ w, h }), `${file} is ${w} x ${h}`)
    assert.ok(fs.statSync(file).size < most * 1024, `${file} is under ${most} KB`)
  }
  for (let i = 1; i <= 6; i++) art(`images/tapes/tape-${i}.png`, 480, 304, 240)
  for (let i = 2; i <= 6; i++) art(`images/tapes/gap-${i}.png`, 480, 304, 30)
  art('images/tapes/tape-blank.png', 480, 304, 240)
  for (let i = 1; i <= 3; i++) art(`images/tapes/reel-${i}.png`, 64, 64, 8)
  art('images/tapes/bench.jpg', 1280, 720, 120)
  for (const name of ['play', 'stop', 'shelf']) assert.ok(fs.statSync(`sounds/tapes/${name}.mp3`).size < 40 * 1024, `sounds/tapes/${name}.mp3 ships and is small`)
  const sfx = fs.readFileSync('src/client/sfx.ts', 'utf8')
  for (const name of ['play', 'stop', 'shelf']) assert.ok(sfx.includes(`'sounds/tapes/${name}.mp3'`))
  // the names on the cassettes are drawn from the tapes the game plays, and nothing the tapes no longer use is deployed
  const draw = fs.readFileSync('tools/tape-art.cjs', 'utf8')
  assert.ok(draw.includes("fs.readFileSync('src/client/radioScript.ts', 'utf8')"), 'the cassettes are labelled from the tapes themselves')
  const ignored = fs.readFileSync('.dclignore', 'utf8').split(/\r?\n/)
  for (const gone of ['models/alien-radio.glb', 'sounds/radio-tune.mp3']) assert.ok(ignored.includes(gone) || !fs.existsSync(gone), `${gone} is not deployed any more`)
  const index = fs.readFileSync('src/index.ts', 'utf8')
  assert.ok(/initUi\(StartScreen, TapeLayer\)/.test(index) && /createRadio\(\)/.test(index), 'the scene draws the tapes over the HUD and under the start screen')
  console.log('PASS: the cassettes, the bench top, the reels and the recorder\'s three noises ship and are small (wiring only)')
}
