import { AvatarBase, engine, PlayerIdentityData } from '@dcl/sdk/ecs'

/**
 * Display names for wallets, for anything the server announces to the whole crew. The name on
 * a connected avatar wins; otherwise the last name that wallet was seen with; otherwise a
 * shortened address. Names are scrubbed: they end up in other players' toasts and boards.
 */
const known = new Map<string, string>()

export function cleanName(name: string) {
  return name.replace(/[^\x20-\x7e]/g, '').replace(/[<>]/g, '').trim().slice(0, 20)
}

export function rememberName(address: string, name: string) {
  const clean = cleanName(name)
  if (clean && clean !== 'Visitor') known.set(address.toLowerCase(), clean)
}

export function nameOf(address: string) {
  const wallet = address.toLowerCase()
  for (const [entity, identity] of engine.getEntitiesWith(PlayerIdentityData)) {
    if (identity.address.toLowerCase() !== wallet) continue
    const name = cleanName(AvatarBase.getOrNull(entity)?.name || '')
    if (name) {
      known.set(wallet, name)
      return name
    }
  }
  return known.get(wallet) ?? `${wallet.slice(0, 6)}..${wallet.slice(-4)}`
}

/** True when this wallet is connected as a guest (no real wallet to send a wearable to). */
export function isGuest(address: string) {
  const wallet = address.toLowerCase()
  for (const [, identity] of engine.getEntitiesWith(PlayerIdentityData)) if (identity.address.toLowerCase() === wallet) return identity.isGuest
  return false
}
