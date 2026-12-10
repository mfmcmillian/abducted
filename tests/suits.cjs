// The SUITS tab of the dock (src/client/ui.tsx `SuitsDetails`, `SuitCard`): the three crew suits in the
// order they are earned, each with its picture, what it costs, how far along the player is and the one
// button that gets it. The first is won in the volunteer draw (src/server/upgradeServer.ts), the others
// are claimed with kudos (src/server/claimServer.ts, tests/claims.cjs). Their pictures are cut from the
// wearables' own thumbnails by tools/suit-art.py.
//
// This draws the real dock against stubs. What it cannot show is how the client draws it.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, busy, labels, find, button, measure, SCREENS } = require('./lib/gazette-scene.cjs')

const suits = sandbox().load('src/shared/suits.ts')
const crew = sandbox().load('src/shared/crew.ts')
const plain = (v) => JSON.parse(JSON.stringify(v))

// ---- the pictures ------------------------------------------------------------------------------------
const png = (file) => { const b = fs.readFileSync(file); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: b[25] === 6 } }
assert.deepEqual(plain(suits.SUIT_IDS), ['suit-blue', 'suit-green', 'suit-red'], 'three suits, in the order they are earned')
assert.equal(suits.DRAW_SUIT.id, 'suit-blue', 'the first is the one the draw gives')
const ignored = fs.readFileSync('.dclignore', 'utf8').split(/\r?\n/).map((l) => l.trim())
for (const id of suits.SUIT_IDS) {
  const look = suits.suitLook(id)
  assert.ok(fs.existsSync(look.picture), `${look.picture} exists`)
  assert.deepEqual(png(look.picture), { w: 160, h: 320, alpha: true }, `${look.picture} is 160 by 320 on a see-through ground`)
  assert.ok(fs.statSync(look.picture).size < 60 * 1024, `${look.picture} is a small download`)
  assert.ok(!ignored.some((l) => l && !l.startsWith('#') && look.picture.startsWith(l.replace(/\/?\*?\*?$/, ''))), `${look.picture} ships with the scene`)
}
assert.equal(suits.suitLook('toString'), undefined, 'a name that is not a suit has no picture')
assert.equal(suits.suitLook('suit-purple'), undefined)
const server = fs.readFileSync('src/server/upgradeServer.ts', 'utf8')
assert.match(server, new RegExp(`PERIOD = ${suits.DRAW_PERIOD * 1000}\\b`), 'the bar under the draw suit runs for as long as the server takes between picks')
console.log(`PASS: ${suits.SUIT_IDS.length} suits have a picture that ships, each 160 by 320 with a see-through ground`)

// ---- the tab ---------------------------------------------------------------------------------------------
function tab(screen = { w: 1920, h: 1080 }) {
  const s = scene(screen)
  s.story(2, 3); s.arrive(); s.tick(12)
  busy(s)
  const dock = () => find(s.everything(), (n) => n.props.key === 'dock')[0]
  button(dock(), 'SUITS').props.onMouseDown()
  const cards = () => find(dock(), (n) => /^suit-suit-/.test(String(n.props.key || '')))
  const card = (id) => cards().find((n) => n.props.key === 'suit-' + id)
  return { s, dock, cards, card, u: s.ui.upgradeHud, k: s.ui.kudosHud }
}
{
  const { s, dock, cards, card, u, k } = tab()
  assert.deepEqual(cards().map((c) => c.props.key), ['suit-suit-blue', 'suit-suit-green', 'suit-suit-red'], 'blue, green, red')
  for (const id of suits.SUIT_IDS) {
    const [picture] = find(card(id), (n) => n.props.uiBackground?.texture?.src === suits.suitLook(id).picture)
    assert.ok(picture, `${id} is shown with its own picture`)
    assert.equal(picture.props.uiTransform.height / picture.props.uiTransform.width, 2, 'unstretched')
    assert.ok(labels(card(id)).includes(suits.suitLook(id).rarity), `${id} says how rare it is`)
  }
  // nothing of the old lottery page
  const said = labels(dock())
  for (const old of ['Connecting to event service', 'EVENT STATUS', 'WEARABLE DRAW', 'OPTIONAL']) assert.ok(!said.includes(old), `"${old}" is gone`)
  assert.ok(!said.some((l) => /reward types|Entry opens when/.test(l)), said.join(' / '))

  // the draw suit: free, one button, and a clock
  let toggled = 0
  u.toggle = () => toggled++
  // a higher rank is more tickets in the draw (src/shared/crew.ts), and the card says how many this pilot has
  const tickets = crew.drawTickets(crew.rankFor(k.earned))
  assert.ok(tickets > 1, 'the pilot of a busy evening has more than the one ticket everyone has')
  const free = `FREE  /  ${tickets} DRAW TICKETS`
  assert.deepEqual(labels(card('suit-blue')), ['BLUE ALIEN SUIT', 'EPIC', free, 'Next volunteer picked in 2:23', 'VOLUNTEER'])
  k.earned = 0
  assert.ok(labels(card('suit-blue')).includes('FREE  /  1 DRAW TICKET'))
  k.synced = false
  assert.ok(labels(card('suit-blue')).includes('FREE  /  WON IN THE DRAW'), 'before the server has said what the pilot has earned')
  Object.assign(k, { synced: true, earned: 2600 })
  assert.equal(button(card('suit-blue'), 'VOLUNTEER').props.uiBackground.texture.src, 'images/ui/button.png', 'VOLUNTEER is the lit button')
  button(card('suit-blue'), 'VOLUNTEER').props.onMouseDown()
  assert.equal(toggled, 1, 'VOLUNTEER enters the draw')
  u.joining = true
  button(card('suit-blue'), 'CHECKING...').props.onMouseDown()
  assert.equal(toggled, 1, 'and is dead until the server answers')
  Object.assign(u, { joining: false, entered: true })
  assert.ok(labels(card('suit-blue')).includes('You are in. Stay aboard: 2:23'))
  button(card('suit-blue'), 'LEAVE THE DRAW').props.onMouseDown()
  assert.equal(toggled, 2, 'a volunteer can step back out')
  assert.equal(button(card('suit-blue'), 'LEAVE THE DRAW').props.uiBackground.texture.src, 'images/ui/tile.png', 'which is not the lit button')
  // the draw not running (the local preview, or an event that is over): said plainly, and nothing to press
  Object.assign(u, { entered: false, active: false, state: 'Connecting to event service' })
  assert.deepEqual(labels(card('suit-blue')).slice(2), [free, 'The draw is not running right now.', 'DRAW CLOSED'])
  button(card('suit-blue'), 'DRAW CLOSED').props.onMouseDown()
  assert.equal(toggled, 2)
  u.state = 'Event paused by the crew'
  assert.ok(labels(card('suit-blue')).includes('The draw is paused.'))
  u.received = false
  assert.ok(labels(card('suit-blue')).includes('Connecting...'), 'before the server has said anything')
  // won
  Object.assign(u, { received: true, active: true, owned: true })
  assert.deepEqual(labels(card('suit-blue')), ['BLUE ALIEN SUIT', 'EPIC', 'IN YOUR BACKPACK', 'You can still watch every pick.'], 'a suit the player has shows no button')
  assert.equal(find(card('suit-blue'), (n) => 'onMouseDown' in n.props).length, 0)
  u.notice = 'No delivery confirmed for this selection.'
  assert.ok(!labels(dock()).includes(u.notice), 'and nothing more is said to them about entering')
  Object.assign(u, { owned: false, notice: '' })

  // the kudos suits: the price, how far off it is, and CLAIM when it is in reach
  const claimed = []
  k.onClaim = (id) => claimed.push(id)
  assert.deepEqual(labels(card('suit-green')), ['GREEN ALIEN SUIT', 'LEGENDARY', '1,000 KUDOS', 'Needs the blue suit', 'CLAIM'])
  assert.deepEqual(labels(card('suit-red')), ['RED ALIEN SUIT', 'MYTHIC', '5,000 KUDOS', 'Needs the blue and green suits', '3,760 MORE KUDOS'])
  button(card('suit-red'), '3,760 MORE KUDOS').props.onMouseDown()
  assert.equal(claimed.length, 0, 'a suit out of reach cannot be claimed')
  assert.equal(button(card('suit-green'), 'CLAIM').props.uiBackground.texture.src, 'images/ui/button.png')
  button(card('suit-green'), 'CLAIM').props.onMouseDown()
  assert.deepEqual(claimed, ['suit-green'], 'CLAIM asks the server for that suit')
  const bar = (id) => find(card(id), (n) => /%$/.test(String(n.props.uiTransform?.width)) && n.props.uiTransform.height === '100%')[0].props.uiTransform.width
  assert.equal([bar('suit-green'), bar('suit-red')].join(), '100%,25%', 'the bar is the kudos held against the price')
  k.claims[0].state = 'pending'
  button(card('suit-green'), 'CONFIRMING...').props.onMouseDown()
  assert.deepEqual(claimed, ['suit-green'], 'a claim on its way cannot be sent again')
  assert.ok(labels(card('suit-green')).includes('On its way. It is never sent twice.'))
  k.claims[0].state = 'claimed'
  assert.deepEqual(labels(card('suit-green')), ['GREEN ALIEN SUIT', 'LEGENDARY', 'IN YOUR BACKPACK', 'Claimed with kudos.'])
  k.claims[0].state = 'open'
  k.synced = false
  button(card('suit-green'), 'CLAIM').props.onMouseDown()
  assert.deepEqual(claimed, ['suit-green'], 'nothing is claimed before the server has said how many kudos there are')
  k.synced = true
  // the foot: who is in the draw
  const foot = () => { const d = dock(), body = find(d, (n) => n.children.some((c) => c.props?.key === 'suit-suit-blue'))[0]; return body.children[body.children.length - 1] }
  for (const line of ['VOLUNTEERS ABOARD', '4', 'LAST PICKED', 'BESS']) assert.ok(labels(foot()).includes(line), `the tab says "${line}"`)
  const high = (node) => { for (const l of find(node, (n) => n.type === 'Label')) if (typeof l.props.uiTransform.height !== 'number') throw new Error('a label with no height'); return measure(node, 'the foot', []).h }
  const rows = high(foot())
  // or what the server last said about a claim, in the same room, so nothing on the tab moves
  k.claimNote = 'You need the blue suit first.'
  assert.deepEqual(labels(foot()), ['You need the blue suit first.'], 'what the server says about a claim is on the tab it was made on')
  assert.equal(high(foot()), rows, 'in the room the two rows had')
  k.claimNote = ''
  u.notice = 'No entry confirmation. Please try again.'
  assert.deepEqual(labels(foot()), ['No entry confirmation. Please try again.'], 'and the same for the draw')
  u.notice = 'Entered. Stay aboard until the next pick.'
  assert.ok(labels(foot()).includes('LAST PICKED'), 'being entered is said on the card, not twice')
  u.notice = ''
  Object.assign(u, { lastWinner: '', lastWinnerName: '' })
  assert.ok(labels(dock()).includes('NOBODY YET'))
  // no claims configured (the server sends none): the draw suit alone
  k.claims = []
  assert.deepEqual(cards().map((c) => c.props.key), ['suit-suit-blue'])

  // and the crew tab is about the crew
  busy(s)
  button(dock(), 'CREW').props.onMouseDown()
  assert.ok(!labels(dock()).some((l) => /CLAIM|ALIEN SUIT/.test(l)), 'no suits on the CREW tab')
}
console.log('PASS: the SUITS tab shows blue, green and red with their pictures; VOLUNTEER enters the draw, CLAIM asks for a suit in reach, and a suit out of reach, on its way or already owned cannot be asked for')

// ---- it fits ---------------------------------------------------------------------------------------------
{
  let drawn = 0
  const STATES = {
    'a busy evening': () => {},
    'the draw closed, 66 kudos': (u, k) => { Object.assign(u, { active: false, state: 'Connecting to event service' }); k.kudos = 66; k.claims.forEach((c) => { c.cost *= 10 }) },
    'everything owned': (u, k) => { u.owned = true; k.claims.forEach((c) => { c.state = 'claimed' }) },
    'a claim refused': (u, k) => { u.entered = true; k.claimNote = 'You need the blue and green suits first.' }
  }
  for (const screen of SCREENS) {
    for (const [name, set] of Object.entries(STATES)) {
      const { dock, cards, u, k } = tab(screen)
      set(u, k)
      const what = `the suits tab, ${name}, at ${screen.w}x${screen.h}`
      const d = dock()
      for (const label of find(d, (n) => n.type === 'Label')) {
        const tr = (label.props.uiTransform ||= {})
        if (typeof tr.height !== 'number') tr.height = label.props.fontSize * 1.2
      }
      // each card's words in the room beside its picture
      const inner = d.props.uiTransform.width - 2 * d.props.uiTransform.padding
      for (const c of cards()) {
        const [picture] = find(c, (n) => /^images\/suits\//.test(n.props.uiBackground?.texture?.src || ''))
        const room = inner - 2 * c.props.uiTransform.padding - picture.props.uiTransform.width - picture.props.uiTransform.margin.right
        const wide = (l) => { const v = String(l.props.value); return v.length * l.props.fontSize * (v === v.toUpperCase() && /[A-Z]/.test(v) ? 0.68 : 0.5) }
        const [head, ...lines] = find(c, (n) => n.type === 'Label')
        const [rarity, ...rest] = lines
        assert.ok(wide(head) + rarity.props.uiTransform.width <= room, `${what}: "${head.props.value}" and its rarity share a line (${(wide(head) + rarity.props.uiTransform.width).toFixed(0)} of ${room.toFixed(0)} px)`)
        assert.ok(wide(rarity) <= rarity.props.uiTransform.width, `${what}: "${rarity.props.value}" fits its corner`)
        for (const l of rest) assert.ok(wide(l) <= room, `${what}: "${l.props.value}" fits beside the picture (${wide(l).toFixed(0)} of ${room.toFixed(0)} px)`)
      }
      // and the whole dock on the screen, wherever a desk screen puts it
      const high = measure(d, what, []).h
      const top = d.props.uiTransform.position.top
      if (screen.page === 'full') assert.ok(top + high <= screen.h, `${what}: the dock is ${high.toFixed(0)} px high from ${top.toFixed(0)}, the screen is ${screen.h}`)
      drawn++
    }
  }
  console.log(`PASS: ${drawn} suits tabs (${Object.keys(STATES).length} states on ${SCREENS.length} screens) keep their words beside the picture, and on a desk screen the dock stays on the screen`)
}
