// Story mode: the six chapters (src/shared/story.ts) and the real kudos server moving a wallet through
// them (src/server/kudosServer.ts). The paper that shows it is tested in tests/start-screen.cjs.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox, flush } = require('./lib/load.cjs')

const A = '0x' + 'a'.repeat(40), B = '0x' + 'b'.repeat(40)

// ---- the rules ----------------------------------------------------------------------------------
const pure = sandbox()
const { CHAPTERS, PART_PRICE, storyOf, storyStep, openChapter, storyOver, progressText } = pure.load('src/shared/story.ts')
const { RADIO_EPISODES } = pure.load('src/client/radioScript.ts')
const { HOLE_CALL, GOLDEN, DAILY } = pure.load('src/shared/crew.ts')
const { KUDOS, GAME } = pure.load('src/shared/gameConfig.ts')
const { SHIP, SHIP_PARTS } = pure.load('src/shared/ship.ts', { './gameConfig': 'src/shared/gameConfig.ts' })
const state = (chapter, n) => ({ chapter, n }) // plain objects: the ones the module returns belong to its own realm
const same = (a, chapter, n, why) => assert.equal(`${a.chapter}/${a.n}`, `${chapter}/${n}`, why)

assert.equal(CHAPTERS.length, RADIO_EPISODES.length, 'one chapter for each tape on the radio')
// The tapes are the recordings of the couple the ship took before the player, Dale and Tammy. They tell the
// player's own story a step ahead of them, and the last one says what it was for.
const log = RADIO_EPISODES.map((entry) => entry.cues.map((cue) => cue.text).join(' '))
const { COLLECTED } = pure.load('src/shared/gazette.ts', { './story': 'src/shared/story.ts' })
assert.ok(/Tammy/.test(log[0]) && /Dale/.test(log[0]) && /not a cow/.test(log[0]), 'the first tape says who they are, and that the ship said of them what it says of the player')
assert.ok(/black hole/.test(log[0]) && /go home/.test(log[0]) && /It eats cows/.test(log[0]), 'and what they were told: the hole has to be fed before anybody goes home')
// each tape is the chapter the player is on, in the couple's words and with the game's own numbers
assert.ok(/pod/.test(log[1]) && /fire them at the hole/.test(log[1]) && /suit/.test(log[1]), 'the second is the work, and a suit for enough kudos')
assert.ok(KUDOS.perCow === 10 && /Ten kudos a cow/.test(log[1]), 'at the price a cow really pays')
assert.ok(/hole comes round/.test(log[2]) && /1851/.test(log[2]) && /front page/.test(log[2]), 'the third is the hole coming round for them, and the crew\'s front pages, back to the Gazette\'s first number')
assert.ok(/gold/.test(log[3]) && /excuse me/.test(log[3]) && /zipper/.test(log[3]), 'the fourth is the golden cow, and a sneeze inside a helmet')
assert.ok(KUDOS.perCow * GOLDEN.multiplier === 50 && /Fifty kudos/.test(log[3]), 'at the price a golden cow really pays')
assert.ok(HOLE_CALL.cost === 50 && /costs fifty kudos/.test(log[4]) && HOLE_CALL.multiplier === 2 && /pays double/.test(log[4]), 'the fifth is calling the hole, at its real price and its real pay')
assert.ok(/measured us for the suits/.test(log[4]) && /In pencil/.test(log[4]), 'and the suits, which have been worn before')
// the last tape: nobody is from anywhere else, the crew are whoever was taken last, and the two on the tapes are the crew now
assert.ok(/nobody from anywhere else/.test(log[5]) && /in the suits/.test(log[5]) && /reading off a card/.test(log[5]) && /you don't go home till the next two are carrying/.test(log[5]), 'the last tape says what it is: people in suits, and nobody goes home until the next two are carrying')
assert.ok(/hole's real/.test(log[5]) && /That's the con/.test(log[5]), 'and what is true all the same (the hole), and what is not')
assert.ok(log[5].includes(COLLECTED.first), `Dale reads from the card what the ship says to a new player ("${COLLECTED.first}")`)
assert.ok(/at the fence, looking up/.test(log[5]) && RADIO_EPISODES[5].cues.slice(-1)[0].who === 'dale', 'and it ends with the two of them seeing the player')
log.slice(0, 5).forEach((tape, i) => assert.ok(!/anywhere else|the con|took his head off|reading off a card/i.test(tape), `tape ${i + 1} does not give the end away`))
for (const entry of RADIO_EPISODES) {
  assert.ok(entry.cues.every((cue) => (cue.who === 'dale' || cue.who === 'tammy') && !/[\[\]\u2013\u2014]/.test(cue.text)), 'two voices, and no stage directions or dashes in the subtitles')
  assert.ok(entry.cues.some((cue) => cue.who === 'dale') && entry.cues.some((cue) => cue.who === 'tammy'), `${entry.title} has both of them on it`)
  assert.ok(entry.cues.every((cue, i) => i === 0 || cue.at >= entry.cues[i - 1].at + entry.cues[i - 1].seconds), `${entry.title}: nobody talks over anybody`)
  assert.ok(entry.cues.every((cue, i) => i === 0 || cue.at - (entry.cues[i - 1].at + entry.cues[i - 1].seconds) <= 1.2), `${entry.title}: no dead air between two lines`)
  // about 40 seconds each; the last one, which says what it all was, runs a minute
  assert.ok(entry.seconds >= 15 && entry.seconds <= (entry === RADIO_EPISODES[RADIO_EPISODES.length - 1] ? 62 : 42), `${entry.title} is short (${entry.seconds} s)`)
  assert.ok(fs.statSync(entry.src).size < (entry === RADIO_EPISODES[RADIO_EPISODES.length - 1] ? 740 : 500) * 1024, `${entry.src} is a small download`)
}
// the card names them as they speak; on the cargo check, the tape with nothing written on it, the same two are not named (tests/tapes.cjs)
{
  const radio = fs.readFileSync('src/client/radio.ts', 'utf8') + fs.readFileSync('src/client/tapeDeck.tsx', 'utf8')
  assert.match(radio, /dale: \{ name: 'DALE', color: GOLD \},\s*tammy: \{ name: 'TAMMY', color: SKY \}/)
  assert.ok(!/ship's log|entries translated|log entry/i.test(radio), 'and nothing calls them the ship\'s log any more')
}
CHAPTERS.forEach((c, i) => {
  assert.match(RADIO_EPISODES[i].title, new RegExp('^0' + (i + 1) + ' / \\S'), `entry ${i + 1} is numbered`)
  assert.notEqual(RADIO_EPISODES[i].title.slice(5), c.title, 'the tapes and the player\'s chapters are two sides, with their own names')
  assert.ok(!/Dale|Tammy|alien|scam|\bcon\b/i.test(RADIO_EPISODES[i].title), 'a tape\'s name is printed in the paper and on the dock: it names nobody and gives nothing away')
  assert.equal(RADIO_EPISODES[i].tier, i, `and that tape is the one filing chapter ${i} puts on the radio`)
  assert.ok(Number.isInteger(c.need) && c.need >= 1)
  assert.ok(c.goal.length <= 40, `goal ${i + 1} is one line on a phone (${c.goal.length})`)
  assert.ok(c.tip.length <= 72, `tip ${i + 1} is two short lines (${c.tip.length})`)
  assert.ok(!/[\u2013\u2014]/.test(c.goal + c.tip + c.title), 'no dashes')
  if (c.need > 1) assert.ok(c.goal.includes(String(c.need)), `goal ${i + 1} says how many`)
})
assert.equal(new Set(CHAPTERS.map((c) => c.kind)).size, CHAPTERS.length, 'every chapter asks for a different thing')
// each goal is within reach of one player on their own, with what the game already gives them
assert.ok(CHAPTERS[1].need <= GAME.cowCount, 'the pasture holds enough cows for chapter 2 in one round')
assert.ok(GOLDEN.perRound >= CHAPTERS[3].need, 'a round can bring home the golden cow chapter 4 asks for')
// chapter 5 is a part fitted to the saucer (it was a called pass of the hole, which only the ship's launcher could set up)
assert.equal(PART_PRICE, SHIP.costs[0], 'the price the story quotes for a part is the real one')
assert.ok(CHAPTERS[4].tip.includes(String(PART_PRICE)) && /Keys 1 to 4 after a round/.test(CHAPTERS[4].tip), 'chapter 5\'s tip quotes it, and where a part is fitted')
// and none of the six needs the launcher, the cargo bay or a call of the hole: the round and its results screen file them all
assert.equal(CHAPTERS.map((c) => c.kind).join(), 'launched,caught,fed,golden,fitted,kudos')
for (const c of CHAPTERS) assert.ok(!/launcher|cargo bay|carry|call the/i.test(c.goal + c.tip), `"${c.goal} ${c.tip}" sends nobody to the launcher`)
assert.ok(/FEED THE BLACK HOLE/.test(CHAPTERS[0].tip) && /FEED THE BLACK HOLE/.test(CHAPTERS[2].tip), 'the first and third name the button that does it')

same(storyOf(undefined), 0, 0, 'a wallet from before story mode starts at the beginning')
same(storyOf(null), 0, 0)
same(storyOf({ chapter: 2.9, n: 3 }), 2, 3)
same(storyOf({ chapter: 99, n: 5 }), CHAPTERS.length, 0, 'a finished story stays finished')
same(storyOf({ chapter: -4, n: -1 }), 0, 0)
same(storyOf({ chapter: 'x', n: NaN }), 0, 0, 'nonsense in storage is the beginning, not a crash')
same(storyOf({ chapter: 1, n: 500 }), 1, CHAPTERS[1].need - 1, 'a count can never sit at or past its goal without the chapter having been filed')

let at = state(0, 0), step
step = storyStep(at, { caught: 50, fed: 50, golden: 5, fitted: 5, kudos: 5000 })
assert.equal(step.state, at, 'chapter 1 is only moved by a cow fired')
assert.equal(step.filed, null)
step = storyStep(at, { launched: 1 })
same(step.state, 1, 0, 'one cow fired files chapter 1')
assert.equal(step.filed.title, 'Not a Cow')
step = storyStep(state(1, 0), { caught: 5 })
same(step.state, 1, 5)
assert.equal(step.filed, null)
step = storyStep(step.state, { caught: 30 })
same(step.state, 2, 0, 'what is left over does not carry into the next chapter')
assert.equal(step.filed.title, 'Useful')
step = storyStep(state(2, 7), { fed: 3, golden: 3, fitted: 3, kudos: 500 })
same(step.state, 3, 0, 'one event files one chapter, however much it carried')
same(storyStep(state(3, 0), { fed: 9 }).state, 3, 0, 'ordinary cows do not file the golden chapter')
same(storyStep(state(3, 0), { golden: 1 }).state, 4, 0)
same(storyStep(state(4, 0), { launched: 9, caught: 30, fed: 9, golden: 1, kudos: 900 }).state, 4, 0, 'nothing but a part fitted files chapter 5')
same(storyStep(state(4, 0), { fitted: 1 }).state, 5, 0)
same(storyStep(state(5, 250), { kudos: 40 }).state, 5, 290)
step = storyStep(state(5, 290), { kudos: 10 })
same(step.state, 6, 0)
assert.equal(step.filed.title, 'One of the Crew')
assert.ok(storyOver(step.state) && !openChapter(step.state))
at = step.state
assert.equal(storyStep(at, { launched: 9, caught: 9, fed: 9, golden: 9, fitted: 9, kudos: 999 }).state, at, 'nothing moves a finished story')
for (const bad of [{ launched: -3 }, { launched: NaN }, { launched: 0.4 }, { launched: 'many' }, {}]) assert.equal(storyStep(state(0, 0), bad).filed, null, 'a bad count is no count')
assert.equal(progressText(state(1, 3)), '3 of 8')
assert.equal(progressText(state(0, 0)), '', 'a single thing to do has no count')
assert.equal(progressText(state(6, 0)), '')
console.log('PASS: six chapters, one per tape on the radio (the couple before the player, and who is in the suits), each moved by its own kind of event, one at a time, to an end that holds')

// ---- the real server ------------------------------------------------------------------------------
async function boot(store, players, clock, saves = { fail: false }) {
  const handlers = {}, sent = []
  let system
  const math = Object.assign(Object.create(Math), { random: () => 0.5 })
  const { load } = sandbox({ Date: class extends Date { static now() { return clock.now } }, Math: math })
  const kudos = load('src/server/kudosServer.ts', {
    '../shared/classification': 'src/shared/classification.ts',
    '@dcl/sdk/ecs': { engine: { addSystem: (f) => (system = f) } },
    '@dcl/sdk/server': {
      Storage: {
        get: async (k) => store.get(k),
        set: async (k, v) => { store.set(k, v); return true },
        player: { get: async (a, k) => players.get(a + k), set: async (a, k, v) => { if (saves.fail) return false; players.set(a + k, v); return true } }
      }
    },
    '../shared/gameConfig': 'src/shared/gameConfig.ts',
    '../shared/ship': 'src/shared/ship.ts', '../shared/suits': 'src/shared/suits.ts',
    './gameConfig': 'src/shared/gameConfig.ts',
    '../shared/messages': { room: { onMessage: (name, f) => (handlers[name] = f), send: (name, data, opts) => sent.push({ name, data, to: opts && opts.to && opts.to[0] }) } },
    '../shared/crew': 'src/shared/crew.ts',
    '../shared/story': 'src/shared/story.ts',
    './names': { nameOf: (address) => 'Pilot ' + address[2].toUpperCase() }
  })
  kudos.initKudosServer()
  await flush()
  const wallet = (who) => sent.filter((m) => m.name === 'cargoState' && m.to === who).at(-1)?.data
  return {
    kudos, wallet, sent,
    story: (who) => `${wallet(who).chapter}/${wallet(who).storyAt}`,
    stored: (who) => JSON.parse(players.get(who + 'kudos') || '{}').story,
    tick: async (seconds) => { system(seconds); await flush() },
    launch: async (who, n = 1, rare = false) => {
      for (let i = 0; i < n; i++) {
        clock.now += 3100
        handlers.cowPickup({ v: 1, rare }, { from: who })
        await flush()
        handlers.cowLaunch({ v: 1 }, { from: who })
        await flush()
      }
    },
    call: async (who) => { handlers.holeCall({ v: 1 }, { from: who }); await flush() },
    /** FEED THE BLACK HOLE on the results screen: the wallet's last round, fed at once */
    feed: async (who) => { handlers.cowsFeed({ v: 1 }, { from: who }); await flush() },
    /** the next level of a part of the ship, from the results screen or the dock */
    fit: async (who, id = SHIP_PARTS[0].id) => { handlers.shipBuy({ id }, { from: who }); await flush() },
    hello: async (who) => { handlers.cargoGet({ v: 1 }, { from: who }); await flush() },
    tutorialCatch: async (who) => { handlers.tutorialCatch({ v: 1 }, { from: who }); await flush() }
  }
}

;(async () => {
  const store = new Map(), players = new Map()
  const clock = { now: Date.UTC(2026, 11, 9, 9) }
  let s = await boot(store, players, clock)
  const pass = () => s.tick(KUDOS.holePeriodSeconds + 1)

  // The story the way a new wallet lives it now: rounds, each fed from its results screen. No launcher, no cargo bay.
  {
    const N = '0x' + 'e'.repeat(40)
    const n = await boot(new Map(), new Map(), clock)
    await n.hello(N)
    assert.equal(n.story(N), '0/0')
    await n.kudos.addCargo(N, 9, 1, 9)
    assert.equal(n.story(N), '0/0', 'catching cows does not fire one')
    await n.feed(N)
    assert.equal(n.story(N), '1/0', 'the first round fed from the results files chapter 1: those cows were fired')
    assert.equal(n.wallet(N).kudos, 9 * KUDOS.perCatch + (8 + GOLDEN.multiplier) * KUDOS.perFed, 'for what the round and the hole paid: the story mints nothing')
    assert.deepEqual(n.stored(N), { chapter: 1, n: 0 }, 'stored with the wallet')
    await n.kudos.addCargo(N, CHAPTERS[1].need, 0, CHAPTERS[1].need)
    assert.equal(n.story(N), '2/0', 'the next round\'s cows file chapter 2')
    await n.feed(N)
    assert.equal(n.story(N), '3/0', 'and feeding them files chapter 3')
    await n.kudos.addCargo(N, 5, 0, 5)
    await n.feed(N)
    assert.equal(n.story(N), '3/0', 'ordinary cows are not the golden one')
    await n.kudos.addCargo(N, 5, 1, 5)
    assert.equal(n.story(N), '3/0', 'nor is a golden cow that has only been caught')
    await n.feed(N)
    assert.equal(n.story(N), '4/0', 'a golden cow fed from the results files chapter 4')
    assert.ok(n.wallet(N).kudos < PART_PRICE, 'three short rounds do not pay for a part')
    await n.fit(N)
    assert.equal(n.story(N), '4/0', 'and a part that cannot be paid for is not fitted')
    await n.kudos.addCargo(N, 45, 0, 45)
    await n.feed(N)
    assert.ok(n.wallet(N).kudos >= PART_PRICE, 'one good round does')
    const had = n.wallet(N).kudos
    await n.fit(N)
    assert.equal(n.story(N), '5/0', 'fitting a part files chapter 5')
    assert.equal(n.wallet(N).kudos, had - PART_PRICE, 'for its price')
    const from = n.wallet(N).earned
    let rounds = 0
    while (n.wallet(N).chapter < CHAPTERS.length && rounds < 12) {
      await n.kudos.addCargo(N, 40, 0, 40)
      await n.feed(N)
      rounds++
    }
    assert.equal(n.story(N), `${CHAPTERS.length}/0`, 'and rounds alone earn the kudos the last chapter asks for')
    assert.ok(n.wallet(N).earned - from >= CHAPTERS[5].need && rounds <= 4, `in ${rounds} rounds of 40 cows`)
    assert.equal(n.wallet(N).launched, 0, 'without one cow ever having been carried to the launcher')
    console.log(`PASS: a new wallet files all six chapters from rounds fed on the results screen and one part fitted (${rounds} rounds for the last), never touching the launcher`)
  }

  // Chapter 1, the way a wallet that carries its cows lives it: the first delivery's own shot
  await s.hello(A)
  assert.equal(s.story(A), '0/0', 'a new wallet is told its story is at the beginning')
  await s.tutorialCatch(A)
  await s.launch(A)
  assert.equal(s.story(A), '1/0', 'the first delivery files chapter 1')
  assert.equal(s.wallet(A).kudos, KUDOS.perCow, 'and pays what the first delivery always paid: the story mints nothing')
  assert.deepEqual(s.stored(A), { chapter: 1, n: 0 }, 'in the same write as the reward')

  // Chapter 2: cows brought back from the pasture, over as many rounds as it takes
  await s.kudos.addCargo(A, 5, 0)
  assert.equal(s.story(A), '1/5')
  await s.launch(A, 2)
  assert.equal(s.story(A), '1/5', 'firing cows is not catching them')
  await pass()
  assert.equal(s.story(A), '1/5', 'nor is feeding the hole')
  await s.kudos.addCargo(A, 6, 2)
  assert.equal(s.story(A), '2/0', 'the eighth cow caught files chapter 2')

  // Chapter 3: cows the hole takes, counted when it takes them
  await s.launch(A, 7)
  assert.equal(s.story(A), '2/0', 'a cow outside is not fed until the hole comes')
  await pass()
  assert.equal(s.story(A), '2/7')
  // ... and it survives the server going down
  s = await boot(store, players, clock)
  await s.hello(A)
  assert.equal(s.story(A), '2/7', 'the story is in the wallet, so a restart keeps it')
  await s.launch(A, 1, true)
  await pass()
  assert.equal(s.story(A), '3/0', 'the eighth cow fed files chapter 3')
  assert.equal(s.wallet(A).kudos, KUDOS.perCow * (1 + 2 + 7) + KUDOS.perCow * GOLDEN.multiplier, 'kudos are exactly what the hole paid')

  // Chapter 4: a golden cow. The one fed a moment ago was chapter 3's, so it does not count twice
  await s.launch(A, 1, false)
  await pass()
  assert.equal(s.story(A), '3/0', 'an ordinary cow is not a golden one')
  await s.launch(A, 1, true)
  assert.equal(s.story(A), '3/0')
  await pass()
  assert.equal(s.story(A), '4/0', 'a golden cow fed files chapter 4')

  // Chapter 5: a part fitted to the saucer. Nothing else files it
  await s.kudos.addCargo(B, 8, 0)
  assert.equal(s.story(B), '0/0', 'catching cows does nothing for a wallet still on chapter 1')
  await s.launch(B, 1)
  assert.equal(s.story(B), '1/0', 'a wallet from before story mode starts at chapter 1 and files it with its next cow')
  await s.kudos.addCargo(A, 8, 0)
  await s.launch(A, HOLE_CALL.minFloating)
  await s.call(A)
  await s.tick(HOLE_CALL.seconds + 1)
  assert.equal(s.story(A), '4/0', 'a called pass of the hole does not file it any more')
  const before = s.wallet(A).kudos
  await s.fit(A)
  assert.equal(s.story(A), '5/0', 'the part does')
  assert.equal(s.wallet(A).kudos, before - PART_PRICE)
  // B is put at chapter 5 by hand with kudos to spend, and the save of the part fails
  players.set(B + 'kudos', JSON.stringify({ ...JSON.parse(players.get(B + 'kudos')), kudos: 150, story: { chapter: 4, n: 0 } }))
  const saves = { fail: false }
  s = await boot(store, players, clock, saves)
  await s.hello(A)
  await s.hello(B)
  assert.equal(s.story(A), '5/0', 'a filed chapter is in the wallet')
  assert.equal(s.story(B), '4/0')
  saves.fail = true
  await s.fit(B)
  assert.equal(s.story(B), '4/0', 'a part that could not be stored files nothing')
  assert.equal(s.wallet(B).kudos, 150, 'and costs nothing')
  saves.fail = false
  await s.fit(B)
  assert.equal(s.story(B), '5/0', 'and files it when the retry is stored')
  assert.equal(s.wallet(B).kudos, 150 - PART_PRICE)
  // a wallet that reaches chapter 5 with a part already on its saucer is not asked to buy another
  {
    const D = '0x' + 'd'.repeat(40)
    players.set(D + 'kudos', JSON.stringify({ kudos: 0, cargo: 0, launched: 0, lifetime: 40, story: { chapter: 3, n: 0 }, ship: { [SHIP_PARTS[1].id]: 2 } }))
    await s.hello(D)
    assert.equal(s.story(D), '3/0')
    await s.kudos.addCargo(D, 3, 1)
    await s.feed(D)
    assert.equal(s.story(D), '4/0', 'its golden cow files chapter 4: one event, one chapter')
    await s.kudos.addCargo(D, 1, 0)
    assert.equal(s.story(D), '5/0', 'and the next thing it does files chapter 5, for the part it has')
  }

  // Chapter 6: kudos earned, from any source, counted from when the chapter opened
  const opened = s.wallet(A).earned
  await s.kudos.addCargo(A, 12, 0)
  await s.launch(A, 6)
  await pass()
  assert.equal(s.story(A), `5/${6 * KUDOS.perCow}`, 'what was earned before the chapter opened does not count')
  // a failed save: nothing is paid and nothing is counted (the first delivery is a strict write, like a part)
  const fresh = '0x' + 'c'.repeat(40), strict = { fail: false }
  const t = await boot(new Map(), new Map(), clock, strict)
  await t.hello(fresh)
  await t.tutorialCatch(fresh)
  strict.fail = true
  await t.launch(fresh)
  assert.equal(t.story(fresh), '0/0', 'a first delivery that could not be saved files nothing')
  assert.equal(t.wallet(fresh).kudos, 0)
  strict.fail = false
  clock.now += 4000
  await t.launch(fresh)
  assert.equal(t.story(fresh), '1/0', 'and files it when the retry is saved')

  // the daily target's bonus is kudos earned too: B's round takes the crew's day to its target, and A, who fed the hole today, is paid
  const day = () => s.sent.filter((m) => m.name === 'shipDay').at(-1).data
  assert.ok(day().fed > 0 && day().fed < DAILY.target)
  await s.kudos.addCargo(B, DAILY.target - day().fed, 0)
  await s.feed(B)
  assert.equal(day().done, true)
  assert.equal(s.story(A), `5/${6 * KUDOS.perCow + DAILY.bonus}`, 'the bonus counts towards the last chapter')
  const need = CHAPTERS[5].need
  let rounds = 0
  while (s.wallet(A).chapter < CHAPTERS.length && rounds < 12) {
    await s.kudos.addCargo(A, 30, 0, 30)
    await s.feed(A)
    rounds++
  }
  assert.equal(s.story(A), `${CHAPTERS.length}/0`, 'the last chapter is filed and the story is over')
  assert.ok(s.wallet(A).earned - opened >= need, 'after at least the kudos it asks for')
  assert.ok(rounds * 30 * (KUDOS.perCatch + KUDOS.perFed) + 6 * KUDOS.perCow < need, 'sooner than cows alone would have managed: the daily bonus counted')
  const end = s.wallet(A)
  await s.kudos.addCargo(A, 6, 2)
  await s.launch(A, 6, true)
  await pass()
  assert.equal(s.story(A), `${CHAPTERS.length}/0`, 'and nothing reopens it')
  assert.ok(s.wallet(A).kudos > end.kudos, 'while the game itself carries on paying')
  assert.deepEqual(s.stored(A), { chapter: CHAPTERS.length, n: 0 })
  console.log('PASS: the real server walks a wallet that carries its cows through all six chapters too, stores the story with the wallet, mints nothing, takes back a chapter whose part could not be stored, and stops at the end')

  // ---- wiring ---------------------------------------------------------------------------------
  const messages = fs.readFileSync('src/shared/messages.ts', 'utf8')
  assert.match(messages, /cargoState: Schemas\.Map\(\{[\s\S]*?chapter: Schemas\.Int,\s*storyAt: Schemas\.Int,[\s\S]*?\}\)/, 'the story rides with every wallet update')
  const cargo = fs.readFileSync('src/client/cargo.ts', 'utf8')
  assert.match(cargo, /syncStory\(data\.chapter, data\.storyAt\)/, 'and the client hands it to story mode')
  const radio = fs.readFileSync('src/client/radio.ts', 'utf8')
  assert.match(radio, /const reach = \(\) => Math\.max\(cosmosTier\(\), storyHud\.synced \? storyHud\.chapter : 0\)/, 'an entry is on the radio when the World or the player\'s own story has reached it')
  assert.ok((radio.match(/reach\(\)/g) || []).length >= 2 && !/tier <= cosmosTier\(\)|tier > cosmosTier\(\)/.test(radio), 'and the radio asks nothing else')
  console.log('PASS: story state is sent with the wallet, read by the client, and unlocks the tapes on the radio (wiring only)')
})().catch((e) => { console.error(e); process.exitCode = 1 })
