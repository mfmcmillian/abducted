import { AvatarBase, engine, PlayerIdentityData } from '@dcl/sdk/ecs'
import { EnvVar, Storage } from '@dcl/sdk/server'
import { upgradeRoom } from '../shared/upgrade'
import { drawTickets, pickWeighted } from '../shared/crew'
import { crewRank } from './kudosServer'

// Stop a stalled HTTP call from keeping the draw/recovery locks forever.
// A timed-out reward POST stays unresolved and is never sent again.
function request(url: string, init?: Parameters<typeof fetch>[1]): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Reward service request timed out')), 20000)
    fetch(url, init).then(response => { clearTimeout(timer); resolve(response) }, error => { clearTimeout(timer); reject(error) })
  })
}
const PERIOD = 300000
const STORE = 'upgrade-event-v1'
type PendingDelivery = { address: string; urn: string; name: string }
type Ledger = { unresolved?: PendingDelivery[]; start: number; lastSlot: number; blocked: boolean; awarded: string[]; awardedItems?: Record<string, string[]>; pendingUrn?: string; pending?: string; pendingName?: string; lastWinner?: string; lastWinnerName?: string }
let ledger: Ledger | undefined
let secret = '', urn = '', eventId = ''
type RewardOption = { key: string; urn: string }
let rewards: RewardOption[] = []
let busy = false, enabled = false
const entrants = new Set<string>()
const knownOwners = new Set<string>()
const checking = new Set<string>()

// Scene-room sender identity is supplied by the transport, never by message payload.
const connected = new Map<string, number>()
const PRESENCE_TTL = 30000
function touch(address: string) {
  if (!/^0x[\da-f]{40}$/.test(address)) return false
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address.toLowerCase() === address && identity.isGuest) return false
  }
  connected.set(address, Date.now())
  return true
}
function present() {
  for (const [address, seen] of connected) {
    if (Date.now() - seen >= PRESENCE_TTL) connected.delete(address)
  }
  return connected
}
const profileNames = new Map<string, string>()
const profileRequests = new Set<string>()
const profileRetryAt = new Map<string, number>()
function requestName(address: string) {
  if (!/^0x[\da-f]{40}$/.test(address) || profileNames.has(address) || profileRequests.has(address) || Date.now() < (profileRetryAt.get(address) || 0)) return
  profileRequests.add(address)
  profileRetryAt.set(address, Date.now() + 30000)
  void (async () => {
    const response = await request(`https://peer.decentraland.org/lambdas/profiles/${address}`)
    if (!response.ok) return
    const data = await response.json() as { avatars?: { userId?: string; name?: string }[] }
    const name = data.avatars?.find(a => a.userId?.toLowerCase() === address)?.name
    if (typeof name === 'string' && name.trim()) profileNames.set(address, name.replace(/[<>\r\n]/g, '').trim().slice(0, 24))
  })().catch(() => {}).finally(() => profileRequests.delete(address))
}
function displayName(address: string) {
  if (profileNames.has(address)) return profileNames.get(address)!

  for (const [entity, id] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (id.address.toLowerCase() === address) {
      const name = AvatarBase.getOrNull(entity)?.name
      if (name) return name.replace(/[<>\r\n]/g, '').slice(0, 24)
    }
  }
  requestName(address)
  return address.slice(0, 6) + '…' + address.slice(-4)
}
async function save() { if (!await Storage.set(`${STORE}-${eventId}`, JSON.stringify(ledger))) throw new Error('Event storage write failed') }
async function owns(address: string, targetUrn = urn) {
  for (let page = 1; page <= 100; page++) {
    const response = await request(`https://peer.decentraland.org/lambdas/users/${address}/wearables?pageSize=1000&pageNum=${page}`)
    if (!response.ok) throw new Error('Ownership unavailable')
    const body = await response.json() as { elements: { urn: string; amount: number }[]; totalAmount: number }
    if (!Array.isArray(body.elements) || !Number.isFinite(body.totalAmount)) throw new Error('Invalid ownership response')
    if (body.elements.some(item => item.urn.toLowerCase() === targetUrn && item.amount > 0)) return true
    if (page * 1000 >= body.totalAmount) return false
  }
  throw new Error('Ownership pagination incomplete')
}
function awardedItem(address: string, item: string) { return !!ledger?.awardedItems?.[address]?.includes(item) }
async function availableRewards(address: string) {
  if (ledger?.unresolved?.some(p => p.address === address)) return []
  const available: RewardOption[] = []
  for (const reward of rewards) if (!awardedItem(address, reward.urn) && !await owns(address, reward.urn)) available.push(reward)
  if (available.length) knownOwners.delete(address)
  else knownOwners.add(address)
  return available
}
function recordAward(address: string, item: string) {
  if (!ledger) return
  ledger.awardedItems ||= {}
  ledger.awardedItems[address] = [...new Set([...(ledger.awardedItems[address] || []), item])]
}
function status(to?: string, message = '') {
  const now = Date.now()
  const remaining = -1 // Continuous event: no end deadline.
  const active = enabled && !!ledger && !ledger.blocked && now >= ledger.start
  const next = ledger ? Math.max(0, Math.ceil((ledger.start + (Math.floor((now - ledger.start) / PERIOD) + 1) * PERIOD - now) / 1000)) : 0
  const state = !enabled ? 'Connecting to event service' : ledger?.pending ? 'Submitting selected reward' : ledger?.blocked ? 'Event paused: verification failed' : ledger?.unresolved?.length ? 'Draws active. Earlier delivery awaiting verification.' : 'Ready'
  const data = { state, rewardCount: rewards.length, roster: [...entrants].filter(a => present().has(a)).map(address => ({ address, name: displayName(address) })), lastWinner: ledger?.lastWinner || '', lastWinnerName: ledger?.lastWinner ? (profileNames.get(ledger.lastWinner) || (ledger.lastWinnerName && !ledger.lastWinnerName.startsWith('0x') ? ledger.lastWinnerName : displayName(ledger.lastWinner))) : '', volunteers: entrants.size, owned: to ? knownOwners.has(to) : false, active, remaining, next, entered: to ? entrants.has(to) : false, text: message }
  if (to) upgradeRoom.send('status', data, { to: [to] })
  else for (const address of present().keys()) status(address, message)
}
// Quarantine uncertain deliveries without ever repeating their reward POST.
async function quarantinePending() {
  if (!ledger?.pending) return
  const entry = { address: ledger.pending, urn: ledger.pendingUrn || urn, name: ledger.pendingName || displayName(ledger.pending) }
  const next: Ledger = { ...ledger, unresolved: [...(ledger.unresolved || []).filter(p => p.address !== entry.address || p.urn !== entry.urn), entry], pending: undefined, pendingUrn: undefined, pendingName: undefined, blocked: false }
  if (!await Storage.set(`${STORE}-${eventId}`, JSON.stringify(next))) throw new Error('Pending delivery save failed')
  ledger = next
  entrants.delete(entry.address)
}
let recovering = false, recoveryElapsed = 15
async function recoverPending() {
  if (!enabled || busy || recovering || !ledger?.unresolved?.length) return
  recovering = true
  try {
    for (const pending of [...ledger.unresolved]) {
      if (!await owns(pending.address, pending.urn)) continue
      const address = pending.address, item = pending.urn
      const confirmed: Ledger = { ...ledger, awardedItems: { ...ledger.awardedItems, [address]: [...new Set([...(ledger.awardedItems?.[address] || []), item])] }, awarded: [...new Set([...ledger.awarded, address])], lastWinner: address, lastWinnerName: pending.name, unresolved: ledger.unresolved?.filter(p => p.address !== address || p.urn !== item) }
      if (!await Storage.set(`${STORE}-${eventId}`, JSON.stringify(confirmed))) throw new Error('Recovery save failed')
      ledger = confirmed
      knownOwners.delete(address)
      upgradeRoom.send('winner', { address, rewardId: 'ownership-confirmed' })
      status(undefined, 'Earlier wearable delivery confirmed.')
    }
  } catch { console.log('[Upgrade] Pending delivery check unavailable; will check again.') }
  finally { recovering = false }
}
async function draw() {
  if (busy || recovering || !enabled || !ledger || ledger.blocked) return
  const now = Date.now(), slot = Math.floor((now - ledger.start) / PERIOD)
  if (slot < 1 || slot <= ledger.lastSlot) return
  busy = true
  try {
    // Reserve the slot before any external side effect. Restart never catches up missed draws.
    ledger.lastSlot = slot
    await save()
    upgradeRoom.send('scan', { slot })
    await new Promise<void>(resolve => setTimeout(resolve, 8000))
    const candidates: string[] = []
    for (const address of present().keys()) {
      if (entrants.has(address) && (await availableRewards(address)).length > 0) candidates.push(address)
    }
    if (!candidates.length) { console.log('[Upgrade] Draw ' + slot + ': no eligible volunteers; entered=' + entrants.size); upgradeRoom.send('outcome', { text: 'No eligible volunteers this round. Use VOLUNTEER to enter the next scan.', empty: true }); status(undefined, 'No eligible volunteers this round.'); return }
    // Kudos count here: every volunteer holds one ticket, plus one per crew rank (src/shared/crew.ts).
    const tickets: number[] = []
    for (const address of candidates) tickets.push(drawTickets(await crewRank(address).catch(() => 0)))
    const winner = candidates[Math.max(0, pickWeighted(tickets, Math.random()))]
    const options = await availableRewards(winner)
    if (!present().has(winner) || !entrants.has(winner) || !options.length) { upgradeRoom.send('outcome', { text: 'Selected volunteer is no longer eligible. Next scan in five minutes.', empty: true }); return }
    // Uncertain delivery locks the event; never retry a potentially successful POST.
    const selectedReward = options[Math.floor(Math.random() * options.length)]
    ledger.pendingUrn = selectedReward.urn
    ledger.pending = winner
    ledger.pendingName = displayName(winner)
    ledger.blocked = true
    await save()
    const response = await request('https://rewards.decentraland.org/api/rewards', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign_key: selectedReward.key, beneficiary: winner })
    })
    const body = await response.json() as { ok?: boolean; data?: { id?: string; status?: string } | { id?: string; status?: string }[] }
    const reward = Array.isArray(body.data) ? body.data[0] : body.data
    if (!response.ok || body.ok !== true || !reward?.id || reward.status === 'rejected') {
      await quarantinePending()
      status(undefined, 'Delivery unconfirmed. Other volunteers can enter the next draw.')
      console.log('[Upgrade] Delivery quarantined; HTTP=' + response.status + '; serviceAccepted=' + (body.ok === true) + '; rewardIdPresent=' + !!reward?.id + '; rejected=' + (reward?.status === 'rejected'))
      return
    }
    recordAward(winner, selectedReward.urn)
    if (!ledger.awarded.includes(winner)) ledger.awarded.push(winner)
    ledger.lastWinner = winner
    ledger.lastWinnerName = displayName(winner)
    ledger.pendingUrn = undefined
    ledger.pending = undefined
    ledger.pendingName = undefined
    ledger.blocked = false
    await save()
    entrants.delete(winner)
    upgradeRoom.send('winner', { address: winner, rewardId: reward.id })
    status()
  } catch {
    if (ledger?.pending) {
      try { await quarantinePending() } catch { ledger.blocked = true }
    } else if (ledger) { ledger.blocked = false; try { await save() } catch { ledger.blocked = true } }
    status(undefined, ledger?.blocked ? 'Event paused: storage verification failed.' : 'This selection could not be confirmed. Future draws remain available.')
    upgradeRoom.send('outcome', { text: 'No delivery confirmed for this selection.', empty: false })
    console.log('[Upgrade] Verification or persistence failed; awards paused.')
  } finally { busy = false }
}
export function initUpgradeServer() {
  upgradeRoom.onMessage('enter', (data, ctx) => {
    if (!ctx) return
    const address = ctx.from.toLowerCase()
    if (!touch(address)) { status(address, 'Connect a wallet to volunteer.'); return }
    if (!enabled || !ledger || ledger.blocked) { status(address, 'Entry is unavailable while the event is paused.'); return }
    if (!data.entered) { entrants.delete(address); status(address, 'Not entered.'); return }
    if (ledger.unresolved?.some(p => p.address === address)) { status(address, 'Your earlier delivery is still being verified. It will not be sent twice.'); return }
    if (checking.has(address)) return
    checking.add(address)
    void (async () => {
      if (!(await availableRewards(address)).length) {
        knownOwners.add(address)
        entrants.delete(address)
        status(address, 'You have already collected all available rewards. You can still watch the selection.')
      } else if (present().has(address)) {
        entrants.add(address)
        status(address, 'Entered. Stay in the scene for the draw.')
      } else status(address, 'Player presence was lost. Stay inside the dome and retry.')
    })().catch(() => status(address, 'Ownership could not be checked. Please try again.')).finally(() => checking.delete(address))
  })
  upgradeRoom.onMessage('hello', (_, ctx) => { if (ctx) { touch(ctx.from.toLowerCase()); status(ctx.from.toLowerCase()); console.log('[Upgrade] status requested; eligible presence=' + present().has(ctx.from.toLowerCase()) + ', initialized=' + enabled) } })
  void (async () => {
    const config = JSON.parse((await EnvVar.get('UPGRADE_CONFIG')) || '{}') as { key?: string; urn?: string; eventId?: string }
    secret = config.key || ''
    urn = (config.urn || '').toLowerCase()
    eventId = config.eventId || ''
    if (!secret || !/^urn:decentraland:matic:collections-v2:0x[\da-f]{40}:\d+$/.test(urn) || !/^[\w-]+$/.test(eventId)) return
    rewards = [{ key: secret, urn }]
    const extraRaw = await EnvVar.get('UPGRADE_REWARD_2')
    if (extraRaw) {
      const extra = JSON.parse(extraRaw) as RewardOption
      if (!extra.key || typeof extra.urn !== 'string' || !/^urn:decentraland:matic:collections-v2:0x[\da-f]{40}:\d+$/.test(extra.urn.toLowerCase())) throw new Error('Invalid second reward')
      if (extra.urn.toLowerCase() !== urn) rewards.push({ key: extra.key, urn: extra.urn.toLowerCase() })
    }
    const saved = await Storage.get<string>(`${STORE}-${eventId}`)
    ledger = saved ? JSON.parse(saved) : { start: Date.now(), lastSlot: 0, blocked: false, awarded: [] }
    if (!ledger || !Number.isFinite(ledger.start) || !Array.isArray(ledger.awarded)) throw new Error('Invalid event ledger')
    // Legacy winners received only the original reward. Preserve eligibility for new items.
    if (!ledger.awardedItems) {
      ledger.awardedItems = {}
      for (const address of ledger.awarded) ledger.awardedItems[address] = [urn]
    }
    if (ledger.pending && !ledger.pendingUrn) ledger.pendingUrn = urn
    // Discard missed rounds after a restart. Preserve the existing draw history.
    ledger.lastSlot = Math.max(ledger.lastSlot, Math.floor((Date.now() - ledger.start) / PERIOD))
    if (ledger.pending) await quarantinePending()
    await save()
    enabled = true
    console.log('[Upgrade] Continuous event active; configured reward types=' + rewards.length + '; items=' + rewards.map(r => r.urn).join(', '))
  })().catch(() => console.log('[Upgrade] Initialization failed; disabled.'))
  let elapsed = 0
  engine.addSystem(dt => {
    elapsed += dt
    if (elapsed < 2) return
    elapsed = 0
    const online = present()
    for (const address of entrants) if (!online.has(address)) entrants.delete(address)
    status()
    recoveryElapsed += elapsed || 2
    if (recoveryElapsed >= 15) { recoveryElapsed = 0; void recoverPending() }
    void draw()
  })
}
