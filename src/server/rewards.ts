/**
 * The two calls the kudos claims make to Decentraland: "does this wallet own this wearable"
 * and "send this wallet a reward". Both time out, and sending reports honestly when it does
 * not know what happened, because a reward POST must never be repeated on a guess.
 */

/** A stalled HTTP call must not hold a claim open forever. */
export function request(url: string, init?: Parameters<typeof fetch>[1]): Promise<Response> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Request timed out')), 20000)
    fetch(url, init).then(
      (response) => {
        clearTimeout(timer)
        resolve(response)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

export const WEARABLE_URN = /^urn:decentraland:matic:collections-v2:0x[\da-f]{40}:\d+$/
export const WALLET = /^0x[\da-f]{40}$/

/** True when `address` holds at least one of `urn`. Throws when the catalyst cannot say. */
export async function owns(address: string, urn: string) {
  for (let page = 1; page <= 100; page++) {
    const response = await request(`https://peer.decentraland.org/lambdas/users/${address}/wearables?pageSize=1000&pageNum=${page}`)
    if (!response.ok) throw new Error('Ownership unavailable')
    const body = (await response.json()) as { elements: { urn: string; amount: number }[]; totalAmount: number }
    if (!Array.isArray(body.elements) || !Number.isFinite(body.totalAmount)) throw new Error('Invalid ownership response')
    if (body.elements.some((item) => item.urn.toLowerCase() === urn && item.amount > 0)) return true
    if (page * 1000 >= body.totalAmount) return false
  }
  throw new Error('Ownership pagination incomplete')
}

/**
 * sent     the rewards service accepted it and returned a reward id
 * refused  the service answered and said no: nothing was or will be delivered
 * unknown  timeout, network error, server error or an answer that cannot be read: it may have gone through
 */
export type RewardOutcome = 'sent' | 'refused' | 'unknown'

export async function sendReward(key: string, beneficiary: string): Promise<RewardOutcome> {
  let response: Response
  try {
    response = await request('https://rewards.decentraland.org/api/rewards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaign_key: key, beneficiary })
    })
  } catch {
    return 'unknown'
  }
  let body: { ok?: boolean; data?: { id?: string; status?: string } | { id?: string; status?: string }[] }
  try {
    body = (await response.json()) as typeof body
  } catch {
    return 'unknown'
  }
  if (!body || typeof body !== 'object') return 'unknown'
  const reward = Array.isArray(body.data) ? body.data[0] : body.data
  if (response.ok && body.ok === true && reward?.status === 'rejected') return 'refused'
  if (response.ok && body.ok === true && reward?.id) return 'sent'
  // a clear "no" from the service itself; rate limits and timeouts are not a clear no
  if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429 && body.ok === false) return 'refused'
  return 'unknown'
}
