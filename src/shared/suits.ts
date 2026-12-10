/**
 * The crew suits, as the dock's SUITS tab shows them (client/ui.tsx `SuitsDetails`).
 *
 * There are three, earned in order. The blue one is not bought: it goes to a volunteer picked by
 * the five-minute draw (server/upgradeServer.ts). The green and the red are claimed with kudos
 * (server/claimServer.ts), and each needs the ones before it. Which wearables they are, what they
 * cost and what they need is the server's configuration and is not in the repository: the server
 * sends the claims with their names and prices. What is here is only how a suit looks on the tab,
 * by the id its claim is configured with: its picture (cut from the wearable's own thumbnail by
 * tools/suit-art.py) and its rarity. A claim with an id that is not here is shown without a picture.
 */
export interface SuitLook {
  /** one wide by two tall, the figure standing on its foot */
  picture: string
  rarity: 'EPIC' | 'LEGENDARY' | 'MYTHIC'
}

const LOOKS: Record<string, SuitLook> = {
  'suit-blue': { picture: 'images/suits/blue.png', rarity: 'EPIC' },
  'suit-green': { picture: 'images/suits/green.png', rarity: 'LEGENDARY' },
  'suit-red': { picture: 'images/suits/red.png', rarity: 'MYTHIC' }
}

/** How the suit with this id looks, or undefined when it is not one of the three. */
export const suitLook = (id: string): SuitLook | undefined => (Object.prototype.hasOwnProperty.call(LOOKS, id) ? LOOKS[id] : undefined)

/** The ids that have a picture. */
export const SUIT_IDS = Object.keys(LOOKS)

/** The suit the draw gives: the first of the three, and the one the others need. */
export const DRAW_SUIT = { id: 'suit-blue', name: 'Blue Alien Suit' }

/** Seconds between two picks of the draw (server/upgradeServer.ts PERIOD). */
export const DRAW_PERIOD = 300
