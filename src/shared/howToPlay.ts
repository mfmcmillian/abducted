import { GOLDEN } from './crew'
import { GAME, KUDOS } from './gameConfig'

/**
 * How to play, said once and in plain words: what the crew tells a local who was beamed up by
 * mistake and wants to stay. This is the one place the loop is explained:
 * the HOW TO PLAY screen (client/startScreen.tsx) prints all of it.
 *
 * The loop is the round: catch cows, feed them to the black hole from the results screen, spend
 * the kudos on the saucer, fly again. The ship is where a player goes between rounds, by choice.
 * A cow can still be carried from the cargo bay to the launcher by hand; nothing asks for it, and
 * the coach line (client/ui.tsx `Coach`, COACH below) talks a player through it if they do.
 *
 * The words for places are the ones the scene already uses on its signs and messages:
 * the pod, the cargo bay, the launcher, the black hole.
 */

export interface HowStep {
  /** two words at most: the name of the step */
  verb: string
  /** images/howto/<picture>.jpg */
  picture: string
  /** what to do and what happens, for the screen */
  what: string
  /** the control for it */
  keys: string
}

const minutes = (seconds: number) => {
  const n = Math.round(seconds / 60)
  return n === 1 ? '1 minute' : n + ' minutes'
}

export const HOW_TO_PLAY = {
  title: 'HOW TO PLAY',
  goal: 'Catch cows. Feed them to the black hole. Earn the crew\'s kudos.',
  steps: [
    {
      verb: 'CATCH',
      picture: 'catch',
      what: `Fly the saucer, aim the ring and drop the beam: every cow in it goes up. Hold to widen the ring. A round is ${minutes(GAME.roundSeconds)}.`,
      keys: 'Click, tap or E. Hold for a herd'
    },
    {
      verb: 'FEED',
      picture: 'fire',
      what: 'When the round ends, press FEED THE BLACK HOLE. Every cow you caught is fired at it, and it pays kudos for each.',
      keys: 'Press E when the round ends'
    },
    {
      verb: 'UPGRADE',
      picture: 'upgrade',
      what: 'Spend kudos on parts for your saucer: a wider beam, a faster beam, a longer round. Each part is yours for good.',
      keys: 'Keys 1 to 4 after a round'
    },
    {
      verb: 'THE SHIP',
      picture: 'go-up',
      what: 'BACK TO THE DOME lands you on the ship: the tapes, the week\'s board and the crew. PLAY takes the pod up again.',
      keys: 'Press PLAY, or walk into the pod'
    }
  ] as HowStep[],
  notes: [
    { head: 'GOLDEN COWS', text: `Twice a round one cow turns gold. It pays ${GOLDEN.multiplier} times the kudos.` },
    { head: 'KUDOS', text: 'The crew\'s respect. They buy ship upgrades and can earn you a suit.' },
    { head: 'THE TAPES', text: 'TAPES on the ship\'s menu. The last couple the ship took left them.' }
  ],
  /**
   * With the TV as the game's menu (client/ui.tsx hubUi) nobody is landed on the ship: the last
   * step and the note about the tapes are these instead.
   */
  tv: {
    step: {
      verb: 'THE TV',
      picture: 'go-up',
      what: 'BACK TO THE TV takes you home: ship parts, suits, tapes and the week\'s board are on its menu. PLAY flies again.',
      keys: 'W and S choose. E selects.'
    } as HowStep,
    tapes: 'TAPES on the TV menu. The last couple the ship took left them.'
  },
  /** the button on arrival, and when the screen was opened from the dock */
  start: 'START PLAYING',
  done: 'GOT IT',
  hint: 'Press E or click',
  /** the dock button that opens it again */
  open: 'HOW TO PLAY'
}

/**
 * The coach: one line for a player who is being walked through something on the ship, 1 to 4 in the
 * order client/onboarding.ts counts its stages. The first is for a new player who came back down
 * before finishing their first trip. The last two are the cow carried by hand: the black hole comes
 * round for it every few minutes and pays more for the walk.
 */
export const COACH: { verb: string; now: string }[] = [
  { verb: 'GO UP', now: 'Walk into the pod. The yellow lights on the floor lead to it.' },
  { verb: 'CATCH', now: 'Aim the ring at a cow and drop the beam. Keep the cow in it until it lifts.' },
  { verb: 'CARRY', now: 'Walk up to a cow in the cargo bay and press E to pick it up.' },
  { verb: 'FIRE', now: `Carry your cow to the launcher and press E to fire it. It pays ${KUDOS.perCow} kudos.` }
]

/** The coach line's heading for step 1..4. */
export const stepHeading = (step: number) => `NEXT  /  ${COACH[step - 1].verb}`
