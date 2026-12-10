/**
 * The crew in the suits, on the deck: who they are, where they walk and what they say. No SDK
 * imports: the client (src/client/crewCast.ts) and the tests load this file.
 *
 * What the player is told is that they are the aliens. What they are is on the tapes
 * (tools/radio-script.json, docs/V1-DIRECTION.md): people, taken before the player. The green one
 * is Dale Pruitt and the blue one is Tammy; the red one is "the short one" of their tapes, who was
 * up here before them and is still waiting to go home (the tall one went down in the pod, tape 6).
 * Nobody here is named and nobody says so. Each of them has one line for each chapter of the
 * player's story, said in character, with one thing in it that an alien would not say; most of
 * those are things the tape that chapter unlocks also mentions (the thirty-one cows, the torn
 * ear, the sneeze, the tape measure, the collar, the card). The last tape is still the answer.
 *
 * The green one is the crew guide at his post by the arrival pad: he has no beat, and no line
 * until the player has fired a cow, because until then he opens HOW TO PLAY.
 */

export type CastId = 'blue' | 'green' | 'red'

/** A place a crew member stops, in metres from the middle of the deck (x east, z north), and for how many seconds. */
export interface Stop { x: number; z: number; wait: number }

export interface CastMember {
  id: CastId
  /** what the line is headed with: the player is not given a name */
  label: string
  /** which of the three suits the server names (blue, green, red: src/shared/suits.ts SUIT_IDS) */
  suit: number
  /** height against a player's */
  scale: number
  /** the beat, walked round and round; empty for someone who stays at a post */
  beat: Stop[]
  /** what they say, by how many chapters the player has filed (0 to 6); '' is nothing to say */
  lines: string[]
}

/** Metres a second: a stroll, slower than a player walks. */
export const WALK_SPEED = 1.1

export const CAST: CastMember[] = [
  {
    id: 'blue',
    label: 'THE BLUE ONE',
    suit: 0,
    scale: 1,
    // the west of the deck, round the tape bench at a distance
    beat: [{ x: -13, z: -5, wait: 7 }, { x: -19, z: 6, wait: 5 }, { x: -11, z: 13, wait: 8 }],
    lines: [
      'Welcome aboard, human. That is what it says to say. Go up in the pod. And lift with your knees, not your back.',
      'One cow fed. I did thirty-one on my second day. Watched. I watched thirty-one.',
      'There is a cow with a torn ear that has been up here five times. If she knows the way home, she has not told us.',
      'A gold one pays five times over. Keep your beam on it. And if you hear a sneeze behind you, no you did not.',
      "A part is 100 kudos. Later they measure you for a suit. The tape measure has a feed store's phone number on it. Our planet's feed store.",
      'You are nearly crew. When your suit comes, read the inside of the collar before you put it on.',
      'You will get a card with the suit. Read it flat. Flatter than feels right. Then watch the fence. Somebody always comes to look.'
    ]
  },
  {
    id: 'green',
    label: 'THE GUIDE',
    suit: 1,
    scale: 1,
    beat: [],
    lines: [
      '',
      'That was a good cow to start on. Two years old, going by her teeth. That is a thing my people know.',
      'Now feed it what you catch. You will feel the deck lean when it comes round. First time, I grabbed for my hat. We do not wear hats.',
      'Watch for one going gold. I got one once. Fifty kudos. I am told I showed off.',
      'Fit the lens first. A wider beam pays for itself. I kept a tractor running thirty years on less. A star tractor.',
      'Three hundred kudos and you are crew. I called the hole twice in one day to get mine. My wife calls that cheating. The blue one. My colleague.',
      'That is not a cow. No. Flatter. That is not a cow. I nearly have it. You will be reading it yourself soon.'
    ]
  },
  {
    id: 'red',
    label: 'THE SHORT ONE',
    suit: 2,
    scale: 0.86,
    // the east and north of the deck, clear of the guide and the launcher
    beat: [{ x: 11, z: 7, wait: 6 }, { x: 18, z: -3, wait: 8 }, { x: 15, z: 12, wait: 5 }, { x: 5, z: 15, wait: 7 }],
    lines: [
      'Greetings, human. I would show you how to carry a cow, but we cannot bend in these. In these bodies.',
      'You fed it. Good. Hh-tchoo. Excuse me. Where I am from, that means well done.',
      'I was asked once what a kudo buys. It buys a suit like this one. The zipper sticks. The seal. The seal sticks.',
      'The tall one clapped at a gold cow like a man in oven mitts. He has gone home now. To the home world. Obviously.',
      'I have not carried a cow in years and my back still knows about it. Oh, shoot. Bzzzz.',
      'Three hundred kudos, then they measure you. Then I can go. Stay. Then I can stay. As crew. With you.',
      'You are crew now. My bag has been packed since your first cow. We do not have bags. Bzzzz.'
    ]
  }
]

export const castOf = (id: CastId) => CAST.find((m) => m.id === id) as CastMember

/** What `id` says to a player who has filed `chapter` chapters; '' when they have nothing to say. */
export function lineFor(id: CastId, chapter: number): string {
  const lines = castOf(id).lines
  const at = Math.max(0, Math.min(lines.length - 1, Math.floor(Number(chapter)) || 0))
  return lines[at]
}

/** How long a line stays up: time to read it, between 4 and 11 seconds. */
export const readSeconds = (text: string) => Math.max(4, Math.min(11, 1.5 + text.length * 0.055))

/** Seconds one round of a beat takes at `speed`, waits included. */
export function beatSeconds(beat: Stop[], speed: number) {
  let total = 0
  for (let i = 0; i < beat.length; i++) {
    const to = beat[(i + 1) % beat.length]
    total += beat[i].wait + Math.hypot(to.x - beat[i].x, to.z - beat[i].z) / speed
  }
  return total
}

/**
 * Where someone on a beat is `clock` seconds after setting out from its first stop: standing at
 * stop `leg` (`walking` false) or on the way from it to the next, `left` seconds from the end of
 * whichever it is. `x, z` is where they are and `toX, toZ` the stop they are walking to (or
 * standing on).
 */
export interface BeatPose { leg: number; walking: boolean; left: number; x: number; z: number; toX: number; toZ: number }
export function beatPose(beat: Stop[], speed: number, clock: number): BeatPose {
  const round = beatSeconds(beat, speed)
  let t = round > 0 ? ((clock % round) + round) % round : 0
  for (let i = 0; i < beat.length; i++) {
    const from = beat[i], to = beat[(i + 1) % beat.length]
    if (t < from.wait) return { leg: i, walking: false, left: from.wait - t, x: from.x, z: from.z, toX: from.x, toZ: from.z }
    t -= from.wait
    const walk = Math.hypot(to.x - from.x, to.z - from.z) / speed
    if (t < walk) {
      const k = t / walk
      return { leg: i, walking: true, left: walk - t, x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k, toX: to.x, toZ: to.z }
    }
    t -= walk
  }
  const first = beat[0] ?? { x: 0, z: 0, wait: 0 }
  return { leg: 0, walking: false, left: first.wait, x: first.x, z: first.z, toX: first.x, toZ: first.z }
}
