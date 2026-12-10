import { engine } from '@dcl/sdk/ecs'
import { EnvVar } from '@dcl/sdk/server'
import { room } from '../shared/messages'
import { SUIT_IDS } from '../shared/suits'
import { persistWallet, tellWallet, Wallet, walletOf } from './kudosServer'
import { isGuest } from './names'
import { owns, sendReward, WALLET, WEARABLE_URN } from './rewards'

/**
 * Kudos claims: up to two wearables that crew can claim by spending kudos.
 *
 * Nothing about the wearables lives in the repository. The server reads one environment
 * variable, KUDOS_CLAIMS, a JSON array of at most two items:
 *
 *   [{ "id": "helmet", "name": "Abductee Helmet", "cost": 500, "key": "<campaign key>", "urn": "urn:decentraland:matic:collections-v2:0x...:0" }]
 *
 * An item may also list wearables the wallet must already hold before it can be claimed
 * ("requires", up to three URNs), with a short line saying so for the dock ("needs"). That is
 * how the suits make a ladder: each colour is claimed by someone who owns the ones below it.
 *
 * Without it (local preview, or before the campaigns exist) the shelf is empty and the dock
 * shows no claim section at all.
 *
 * The order of a claim is what keeps it safe:
 *   1. the wallet must not already hold the wearable, and must hold everything it requires
 *      (asked of the catalyst, not the client; if the catalyst cannot say, nothing is spent)
 *   2. the kudos are taken and the claim is marked pending in ONE stored write; if that write
 *      fails nothing was spent and nothing is sent
 *   3. the reward is requested exactly once
 *   4. sent: marked claimed. refused: the kudos come back. unknown: it stays pending, the
 *      request is never repeated, and the wallet's own inventory settles it: the wearable
 *      turning up confirms the claim, and if it has not turned up after PENDING_REFUND_MS the
 *      kudos are returned.
 */
interface ClaimItem {
  id: string
  name: string
  cost: number
  key: string
  urn: string
  /** wearables the wallet must already hold */
  requires: string[]
  /** what the dock says about them, e.g. "Needs the blue suit" */
  needs: string
}

const MAX_ITEMS = 2
const MAX_REQUIRES = 3
const PENDING_CHECK_SECONDS = 60
const PENDING_REFUND_MS = 24 * 60 * 60 * 1000

let items: ClaimItem[] = []
/** wallets with a claim in flight right now: one at a time each */
const claiming = new Set<string>()
/** connected wallets whose pending claim is being watched */
const watching = new Set<string>()

export function parseClaims(raw: string | undefined): ClaimItem[] {
  if (!raw) return []
  const parsed = JSON.parse(raw) as Partial<ClaimItem>[]
  if (!Array.isArray(parsed)) throw new Error('KUDOS_CLAIMS must be an array')
  const out: ClaimItem[] = []
  for (const item of parsed.slice(0, MAX_ITEMS)) {
    const urn = String(item.urn || '').toLowerCase()
    const cost = Number(item.cost)
    if (!item.id || !/^[\w-]{1,24}$/.test(item.id)) throw new Error('claim id')
    if (!item.key || typeof item.key !== 'string') throw new Error('claim key')
    if (!WEARABLE_URN.test(urn)) throw new Error('claim urn')
    if (!Number.isInteger(cost) || cost < 1 || cost > 1000000) throw new Error('claim cost')
    if (out.some((o) => o.id === item.id || o.urn === urn)) throw new Error('claim listed twice')
    const requires = item.requires === undefined ? [] : item.requires
    if (!Array.isArray(requires) || requires.length > MAX_REQUIRES) throw new Error('claim requires')
    const required = requires.map((r) => String(r || '').toLowerCase())
    if (required.some((r) => !WEARABLE_URN.test(r) || r === urn) || new Set(required).size !== required.length) throw new Error('claim requires')
    const needs = String(item.needs || (required.length ? 'Needs another wearable first' : '')).replace(/[^\x20-\x7e]/g, '').slice(0, 40)
    out.push({ id: item.id, name: String(item.name || item.id).replace(/[^\x20-\x7e]/g, '').slice(0, 28), cost, key: item.key, urn, requires: required, needs })
  }
  return out
}

function stateOf(w: Wallet, item: ClaimItem) {
  if (w.claimed?.includes(item.id)) return 'claimed'
  if (w.claimPending?.id === item.id) return 'pending'
  return 'open'
}

/**
 * Which wearables the three crew suits are, blue, green and red, as far as the claims say: green
 * and red are the two claimed by those ids (src/shared/suits.ts), and blue is the one green needs
 * first. '' for any that cannot be told. Clients dress the crew on the deck in them
 * (src/client/crewCast.ts). These are item addresses anyone can read on the marketplace; the
 * campaign keys stay here.
 */
export function crewSuits(list: ClaimItem[]): string[] {
  const [, greenId, redId] = SUIT_IDS
  const green = list.find((item) => item.id === greenId)
  const red = list.find((item) => item.id === redId)
  const blue = green?.requires.find((urn) => urn !== red?.urn) ?? red?.requires.find((urn) => urn !== green?.urn) ?? ''
  return [blue, green?.urn ?? '', red?.urn ?? '']
}

function sendShelf(address: string, w: Wallet, text = '') {
  room.send('claims', { items: items.map((item) => ({ id: item.id, name: item.name, cost: item.cost, state: stateOf(w, item), needs: item.needs })), text, suits: crewSuits(items) }, { to: [address] })
}

function markClaimed(w: Wallet, id: string) {
  w.claimed = [...new Set([...(w.claimed ?? []), id])]
  if (w.claimPending?.id === id) w.claimPending = undefined
}

async function buy(address: string, id: string) {
  const item = items.find((i) => i.id === id)
  if (!item || claiming.has(address)) return
  claiming.add(address)
  try {
    const w = await walletOf(address)
    if (w.claimed?.includes(item.id)) return sendShelf(address, w, 'You have already claimed this.')
    if (w.claimPending) return sendShelf(address, w, 'An earlier claim is still being confirmed. It will not be sent twice.')
    if (!WALLET.test(address) || isGuest(address)) return sendShelf(address, w, 'Connect a wallet to claim wearables.')
    if (w.kudos < item.cost) return sendShelf(address, w, `${item.name} costs ${item.cost} KUDOS. You have ${w.kudos}.`)

    let owned: boolean
    let missing = false
    try {
      owned = await owns(address, item.urn)
      if (!owned) for (const required of item.requires) if (!(await owns(address, required))) missing = true
    } catch {
      return sendShelf(address, w, 'Your wearables could not be checked. Nothing was spent. Please try again.')
    }
    if (owned) {
      markClaimed(w, item.id)
      await persistWallet(address, w)
      return sendShelf(address, w, `You already own ${item.name}. No kudos spent.`)
    }
    if (missing) return sendShelf(address, w, `${item.needs}. Nothing was spent.`)
    // the balance may have moved while the catalyst answered
    if (w.kudos < item.cost || w.claimPending) return sendShelf(address, w, `${item.name} costs ${item.cost} KUDOS. You have ${w.kudos}.`)

    w.kudos -= item.cost
    w.claimPending = { id: item.id, cost: item.cost, at: Date.now() }
    if (!(await persistWallet(address, w))) {
      w.kudos += item.cost
      w.claimPending = undefined
      return sendShelf(address, w, 'The claim could not be saved. Nothing was spent. Please try again.')
    }
    await tellWallet(address)
    sendShelf(address, w)

    const outcome = await sendReward(item.key, address)
    console.log(`[Claims] ${address} ${item.id}: ${outcome}`)
    if (outcome === 'sent') {
      markClaimed(w, item.id)
      await persistWallet(address, w)
      return sendShelf(address, w, `${item.name} is on its way to your backpack. -${item.cost} KUDOS`)
    }
    if (outcome === 'refused') {
      w.kudos += item.cost
      w.claimPending = undefined
      await persistWallet(address, w)
      await tellWallet(address)
      return sendShelf(address, w, `${item.name} could not be sent. Your ${item.cost} KUDOS are back.`)
    }
    watching.add(address)
    sendShelf(address, w, 'Delivery is not confirmed yet. It will not be sent twice, and your kudos return if it never arrives.')
  } finally {
    claiming.delete(address)
  }
}

/** A pending claim is settled only by what the wallet actually holds, never by asking again. */
async function settle(address: string) {
  if (claiming.has(address)) return
  const w = await walletOf(address)
  const pending = w.claimPending
  if (!pending) {
    watching.delete(address)
    return
  }
  const item = items.find((i) => i.id === pending.id)
  // the item left the shelf: nothing can confirm it any more, so the kudos go back
  if (!item) {
    w.kudos += pending.cost
    w.claimPending = undefined
    await persistWallet(address, w)
    watching.delete(address)
    await tellWallet(address)
    return sendShelf(address, w, `Your claim could not be confirmed. Your ${pending.cost} KUDOS are back.`)
  }
  claiming.add(address)
  try {
    let owned: boolean
    try {
      owned = await owns(address, item.urn)
    } catch {
      return
    }
    if (w.claimPending !== pending) return
    if (owned) {
      markClaimed(w, item.id)
      await persistWallet(address, w)
      watching.delete(address)
      return sendShelf(address, w, `${item.name} arrived in your backpack.`)
    }
    if (Date.now() - pending.at < PENDING_REFUND_MS) return
    w.kudos += pending.cost
    w.claimPending = undefined
    await persistWallet(address, w)
    watching.delete(address)
    console.log(`[Claims] ${address} ${item.id}: not delivered after a day, kudos returned`)
    await tellWallet(address)
    sendShelf(address, w, `${item.name} never arrived. Your ${pending.cost} KUDOS are back.`)
  } finally {
    claiming.delete(address)
  }
}

export function initClaimServer() {
  void (async () => {
    items = parseClaims(await EnvVar.get('KUDOS_CLAIMS'))
    console.log(`[Claims] ${items.length} claimable item${items.length === 1 ? '' : 's'}`)
  })().catch(() => {
    items = []
    console.log('[Claims] KUDOS_CLAIMS is not valid; claims disabled.')
  })

  room.onMessage('claimGet', (_data, context) => {
    if (!context) return
    const address = context.from.toLowerCase()
    void walletOf(address).then((w) => {
      sendShelf(address, w)
      if (w.claimPending) {
        watching.add(address)
        void settle(address)
      }
    })
  })

  room.onMessage('claimBuy', (data, context) => {
    if (!context || typeof data.id !== 'string') return
    void buy(context.from.toLowerCase(), data.id)
  })

  let elapsed = 0
  engine.addSystem((dt) => {
    elapsed += dt
    if (elapsed < PENDING_CHECK_SECONDS) return
    elapsed = 0
    watching.forEach((address) => void settle(address))
  })
}
