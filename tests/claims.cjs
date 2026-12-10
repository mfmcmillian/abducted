// Kudos claims (src/server/claimServer.ts + rewards.ts): kudos are spent exactly once, a reward
// is requested exactly once, and nobody loses kudos for a wearable that never arrives.
const assert = require('node:assert/strict')
const { sandbox, flush } = require('./lib/load.cjs')

const me = '0x' + '1'.repeat(40)
const urn = 'urn:decentraland:matic:collections-v2:0x' + '2'.repeat(40) + ':0'
const urn2 = 'urn:decentraland:matic:collections-v2:0x' + '3'.repeat(40) + ':1'
const shelf = [
  { id: 'helmet', name: 'Abductee Helmet', cost: 500, key: 'key-one', urn },
  { id: 'cape', name: 'Cow Cape', cost: 900, key: 'key-two', urn: urn2 }
]
const HOUR = 3600000

/** One server with one connected wallet. Everything outside the scene code is a stub. */
async function server({ kudos = 600, guest = false, config = shelf } = {}) {
  const t = { now: 1800000000000, posts: 0, checks: 0, owned: false, holding: [], ownershipFails: false, reward: 'ok', persistFails: false, atPost: null, bodies: [] }
  const wallet = { kudos, earned: 600 }
  let stored = JSON.parse(JSON.stringify(wallet))
  const sent = []
  const handlers = {}
  let system
  const { load } = sandbox({
    Date: class extends Date { static now() { return t.now } },
    fetch: async (url, init) => {
      if (url.includes('/wearables')) {
        t.checks++
        if (t.ownershipFails) throw new Error('offline')
        const elements = [...(t.owned ? [urn] : []), ...t.holding].map((u) => ({ urn: u, amount: 1 }))
        return { ok: true, json: async () => ({ elements, totalAmount: elements.length }) }
      }
      t.posts++
      t.atPost = JSON.parse(JSON.stringify(stored))
      t.bodies.push(JSON.parse(init.body))
      if (t.reward === 'throw') throw new Error('network')
      if (t.reward === 'reject') return { ok: false, status: 400, json: async () => ({ ok: false }) }
      if (t.reward === 'rejected-status') return { ok: true, status: 200, json: async () => ({ ok: true, data: [{ id: 'r', status: 'rejected' }] }) }
      if (t.reward === '500') return { ok: false, status: 500, json: async () => ({ ok: false }) }
      if (t.reward === '429') return { ok: false, status: 429, json: async () => ({ ok: false }) }
      if (t.reward === 'garbage') return { ok: true, status: 200, json: async () => { throw new Error('not json') } }
      return { ok: true, status: 200, json: async () => ({ ok: true, data: [{ id: 'reward-1', status: 'assigned' }] }) }
    }
  })
  const modules = {
    '@dcl/sdk/ecs': { engine: { addSystem: (f) => (system = f) } },
    '@dcl/sdk/server': { EnvVar: { get: async () => (config === null ? undefined : typeof config === 'string' ? config : JSON.stringify(config)) } },
    '../shared/messages': { room: { onMessage: (name, f) => (handlers[name] = f), send: (name, data) => sent.push({ name, data }) } },
    './kudosServer': {
      walletOf: async () => wallet,
      persistWallet: async (_address, w) => {
        if (t.persistFails) return false
        stored = JSON.parse(JSON.stringify(w))
        return true
      },
      tellWallet: async () => {}
    },
    './names': { isGuest: () => guest },
    '../shared/suits': 'src/shared/suits.ts',
    './rewards': 'src/server/rewards.ts'
  }
  const claims = load('src/server/claimServer.ts', modules)
  claims.initClaimServer()
  await flush()
  const last = () => sent.filter((m) => m.name === 'claims').at(-1).data
  return {
    t, wallet, claims, last,
    stored: () => stored,
    buy: async (id = 'helmet') => { handlers.claimBuy({ id }, { from: me }); await flush() },
    get: async () => { handlers.claimGet({ v: 1 }, { from: me }); await flush() },
    /** the server's own clock tick: pending claims are looked at once a minute */
    minute: async () => { system(61); await flush() },
    state: (id = 'helmet') => last().items.find((i) => i.id === id).state
  }
}

;(async () => {
  // ---- the shelf comes from one environment variable and nothing else ----
  let s = await server({ config: null })
  assert.equal(s.claims.parseClaims(undefined).length, 0)
  await s.get()
  assert.equal(s.last().items.length, 0, 'no variable, no shelf')
  await s.buy()
  assert.equal(s.t.posts + s.t.checks, 0)
  const parse = s.claims.parseClaims
  assert.equal(parse(JSON.stringify(shelf)).length, 2)
  assert.equal(parse(JSON.stringify([...shelf, { id: 'third', name: 'x', cost: 1, key: 'k', urn: urn.replace(':0', ':7') }])).length, 2, 'two wearables at most')
  assert.equal(parse(JSON.stringify([{ ...shelf[0], urn: urn.toUpperCase().replace('URN:DECENTRALAND:MATIC:COLLECTIONS-V2:0X', 'urn:decentraland:matic:collections-v2:0x') }]))[0].urn, urn, 'urns are compared in lower case')
  for (const bad of [{ id: 'has space' }, { id: '' }, { key: '' }, { urn: 'urn:decentraland:off-chain:base-avatars:eyes_00' }, { cost: 0 }, { cost: 1.5 }, { cost: 'free' }, { cost: 2000000 }])
    assert.throws(() => parse(JSON.stringify([{ ...shelf[0], ...bad }])), 'rejects ' + JSON.stringify(bad))
  assert.throws(() => parse(JSON.stringify([shelf[0], { ...shelf[1], id: 'helmet' }])), 'the same id twice')
  assert.throws(() => parse(JSON.stringify([shelf[0], { ...shelf[1], urn }])), 'the same wearable twice')
  assert.throws(() => parse('{"id":"helmet"}'))
  s = await server({ config: 'not json' })
  await s.get()
  assert.equal(s.last().items.length, 0, 'a broken variable disables claims instead of crashing the server')
  s = await server()
  await s.get()
  assert.equal(JSON.stringify(s.last().items), JSON.stringify([{ id: 'helmet', name: 'Abductee Helmet', cost: 500, state: 'open', needs: '' }, { id: 'cape', name: 'Cow Cape', cost: 900, state: 'open', needs: '' }]), 'the items are names and prices, never keys or urns')
  assert.equal(JSON.stringify(s.last().suits), JSON.stringify(['', '', '']), 'and a shelf that is not the crew suits names no suits')
  // a wearable can require others already in the backpack: a ladder of suits
  const blue = 'urn:decentraland:matic:collections-v2:0x' + '4'.repeat(40) + ':1'
  assert.equal(JSON.stringify(parse(JSON.stringify([{ ...shelf[0], requires: [blue.toUpperCase().replace('URN:DECENTRALAND:MATIC:COLLECTIONS-V2:0X', 'urn:decentraland:matic:collections-v2:0x')], needs: 'Needs the blue suit' }]))[0].requires), JSON.stringify([blue]))
  for (const bad of [{ requires: 'x' }, { requires: ['urn:nope'] }, { requires: [urn] }, { requires: [blue, blue] }, { requires: [blue, urn2, blue.replace(':1', ':5'), blue.replace(':1', ':6')] }])
    assert.throws(() => parse(JSON.stringify([{ ...shelf[0], ...bad }])), 'rejects ' + JSON.stringify(bad))
  // the crew suits: the clients are told which three wearables they are, to dress the crew on the deck (src/client/crewCast.ts), and never a key
  {
    const green = urn, red = urn2
    const suits = [
      { id: 'suit-green', name: 'Green Alien Suit', cost: 500, key: 'key-one', urn: green, requires: [blue], needs: 'Needs the blue suit' },
      { id: 'suit-red', name: 'Red Alien Suit', cost: 900, key: 'key-two', urn: red, requires: [blue, green], needs: 'Needs the blue and green suits' }
    ]
    s = await server({ config: suits })
    await s.get()
    assert.equal(JSON.stringify(s.last().suits), JSON.stringify([blue, green, red]), 'blue (the one green needs), green and red')
    assert.ok(!JSON.stringify(s.last()).includes('key-'), 'no campaign key leaves the server')
    const told = (config) => JSON.stringify(s.claims.crewSuits(parse(JSON.stringify(config))))
    assert.equal(told([suits[1], suits[0]]), JSON.stringify([blue, green, red]), 'in whatever order they are listed')
    assert.equal(told([suits[1]]), JSON.stringify([blue, '', red]), 'red alone: blue is the one of its two that is not green, which cannot be told apart, so the first')
    assert.equal(told([suits[0]]), JSON.stringify([blue, green, '']), 'green alone')
    assert.equal(told([{ ...suits[0], requires: undefined, needs: undefined }]), JSON.stringify(['', green, '']), 'a green suit that needs nothing names no blue one')
    assert.equal(told(shelf), JSON.stringify(['', '', '']))
  }
  console.log('PASS: the claim shelf is configured by KUDOS_CLAIMS, validated, and capped at two; the three crew suits are named to clients, the keys to nobody')

  // ---- a claim that goes through ----
  s = await server()
  await s.buy()
  assert.equal(s.t.posts, 1)
  assert.equal(JSON.stringify(s.t.bodies[0]), JSON.stringify({ campaign_key: 'key-one', beneficiary: me }))
  assert.equal(s.t.atPost.kudos, 100, 'the kudos were already taken and saved when the reward was requested')
  assert.equal(s.t.atPost.claimPending.id, 'helmet', 'and the claim was already on record as pending')
  assert.equal(s.wallet.kudos, 100)
  assert.equal(s.wallet.earned, 600, 'spending kudos never lowers the crew rank')
  assert.equal(s.state(), 'claimed')
  assert.equal(s.stored().claimPending, undefined)
  assert.equal(s.stored().claimed[0], 'helmet')
  await s.buy()
  assert.equal(s.t.posts, 1, 'a claimed wearable is never requested again')
  assert.equal(s.wallet.kudos, 100)
  assert.match(s.last().text, /already claimed/)

  // ---- claims that must not start ----
  s = await server({ kudos: 499 })
  await s.buy()
  assert.equal(s.t.posts + s.t.checks, 0, 'short of kudos: nothing is even looked up')
  assert.equal(s.wallet.kudos, 499)
  s = await server({ guest: true })
  await s.buy()
  assert.equal(s.t.posts, 0)
  assert.match(s.last().text, /Connect a wallet/)
  s = await server()
  await s.buy('nothing-like-this')
  assert.equal(s.t.posts + s.t.checks, 0)
  s = await server()
  s.t.owned = true
  await s.buy()
  assert.equal(s.t.posts, 0, 'already in the backpack: nothing is sent')
  assert.equal(s.wallet.kudos, 600, 'and nothing is spent')
  assert.equal(s.state(), 'claimed')
  s = await server()
  s.t.ownershipFails = true
  await s.buy()
  assert.equal(s.t.posts, 0, 'ownership unknown: fail closed')
  assert.equal(s.wallet.kudos, 600)
  assert.equal(s.state(), 'open')
  s = await server()
  s.t.persistFails = true
  await s.buy()
  assert.equal(s.t.posts, 0, 'the spend could not be saved: no reward is requested')
  assert.equal(s.wallet.kudos, 600)
  assert.equal(s.wallet.claimPending, undefined)
  // ---- a claim that needs other wearables first ----
  const ladder = [{ ...shelf[0], requires: [urn2, blue], needs: 'Needs the blue and green suits' }]
  s = await server({ config: ladder })
  await s.get()
  assert.equal(s.last().items[0].needs, 'Needs the blue and green suits', 'the dock is told what is needed in words')
  await s.buy()
  assert.equal(s.t.posts, 0, 'without what it requires, nothing is sent')
  assert.equal(s.wallet.kudos, 600, 'and nothing is spent')
  assert.equal(s.last().text, 'Needs the blue and green suits. Nothing was spent.')
  s = await server({ config: ladder })
  s.t.holding = [urn2]
  await s.buy()
  assert.equal(s.t.posts + (600 - s.wallet.kudos), 0, 'one of the two is not enough')
  s = await server({ config: ladder })
  s.t.holding = [urn2]
  s.t.ownershipFails = true
  await s.buy()
  assert.equal(s.t.posts, 0, 'requirements unknown: fail closed')
  assert.match(s.last().text, /could not be checked/)
  s = await server({ config: ladder })
  s.t.holding = [blue, urn2]
  await s.buy()
  assert.equal(s.t.posts, 1, 'holding both, it is claimed')
  assert.equal(s.wallet.kudos, 100)
  assert.equal(s.state(), 'claimed')
  console.log('PASS: a claim spends once and sends once; guests, short balances, owners, failed saves and missing requirements send nothing')

  // ---- the rewards service says no: kudos come straight back ----
  for (const reward of ['reject', 'rejected-status']) {
    s = await server()
    s.t.reward = reward
    await s.buy()
    assert.equal(s.t.posts, 1)
    assert.equal(s.wallet.kudos, 600, reward + ': refunded')
    assert.equal(s.stored().kudos, 600)
    assert.equal(s.stored().claimPending, undefined)
    assert.equal(s.state(), 'open', 'and the claim can be tried again')
  }

  // ---- nobody knows whether it went through: never asked twice, settled by the backpack ----
  for (const reward of ['throw', '500', '429', 'garbage']) {
    s = await server()
    s.t.reward = reward
    await s.buy()
    assert.equal(s.t.posts, 1)
    assert.equal(s.wallet.kudos, 100, reward + ': the kudos stay spent while it is uncertain')
    assert.equal(s.state(), 'pending')
    s.t.reward = 'ok'
    await s.buy()
    await s.buy('cape')
    assert.equal(s.t.posts, 1, reward + ': an uncertain reward is never requested a second time')
    await s.minute()
    assert.equal(s.state(), 'pending', 'not in the backpack yet, and not a day old: still pending')
    assert.equal(s.t.posts, 1)
  }
  // it arrives
  s.t.owned = true
  await s.minute()
  assert.equal(s.state(), 'claimed')
  assert.equal(s.wallet.kudos, 100)
  assert.equal(s.t.posts, 1)
  assert.match(s.last().text, /arrived/)
  // it never arrives: a day later the kudos are returned, still without a second request
  s = await server()
  s.t.reward = 'throw'
  await s.buy()
  s.t.reward = 'ok'
  s.t.now += 23 * HOUR
  await s.minute()
  assert.equal(s.wallet.kudos, 100)
  s.t.now += 2 * HOUR
  s.t.ownershipFails = true
  await s.minute()
  assert.equal(s.wallet.kudos, 100, 'no refund while the backpack cannot be read')
  s.t.ownershipFails = false
  await s.minute()
  assert.equal(s.wallet.kudos, 600, 'refunded after a day without the wearable')
  assert.equal(s.stored().kudos, 600)
  assert.equal(s.state(), 'open')
  assert.equal(s.t.posts, 1)
  await s.minute()
  assert.equal(s.wallet.kudos, 600, 'and refunded only once')
  // a pending claim is picked up again after the player (or the server) comes back
  s = await server()
  s.wallet.kudos = 100
  s.wallet.claimPending = { id: 'helmet', cost: 500, at: s.t.now - HOUR }
  s.t.owned = true
  await s.get()
  assert.equal(s.state(), 'claimed', 'settled on arrival from the backpack')
  assert.equal(s.t.posts, 0)
  // the wearable was taken off the shelf while a claim was pending
  s = await server({ config: [shelf[1]] })
  s.wallet.kudos = 100
  s.wallet.claimPending = { id: 'helmet', cost: 500, at: s.t.now - HOUR }
  await s.get()
  assert.equal(s.wallet.kudos, 600, 'nothing can confirm it any more, so the kudos go back')
  assert.equal(s.t.posts, 0)
  console.log('PASS: refused claims refund at once; uncertain ones are never re-sent and settle by ownership or a refund after a day')
})().catch((error) => { console.error(error); process.exitCode = 1 })
