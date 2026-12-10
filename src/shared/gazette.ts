import { CHAPTERS, openChapter, progressText, StoryState } from './story'

/**
 * The Antrom Valley Gazette: the valley's side of the story.
 *
 * The story (agreed 2026-12-08, docs/V1-DIRECTION.md): a ship is stranded over the valley. Its
 * drive is a black hole that will open the way home when it has been fed enough organic matter,
 * so the crew has been quietly taking cows for as long as anyone can remember. The player is a
 * local who went out to look at the light, was beamed up by mistake, and would rather stay: they
 * help with the cows, and earn the crew's respect (kudos) and, in the end, a suit.
 *
 * The paper is how the player learns how long it has been going on. The first front page is this
 * morning's: cattle are vanishing, and the county office says it was a weather balloon. After
 * that the crew hands over its own clippings, one for each chapter the player files
 * (src/shared/story.ts), and each is older than the last: 1974, 1957, 1947, 1897, and the
 * paper's first number in 1851, whose oldest readers say it was the same in their grandfathers'
 * day. The story on the page never changes and neither does the answer: every year has its
 * official, and every official has an explanation. The seventh page is this morning's again,
 * and it is about the reader.
 *
 * What is really going on up there is the other half, told from inside by the tapes on the
 * ship's radio (tools/radio-script.json): six recordings left by the couple the ship took before
 * the reader, which run forward while the paper runs back, and end by saying who is in the suits.
 *
 * Everything here is fiction. No real person, place, paper or case is named, the pictures
 * were made for this World, and the joke is on the official explanation, never on witnesses.
 */
export const GAZETTE = {
  name: 'THE ANTROM VALLEY GAZETTE',
  motto: 'All the news that fell out of the sky',
  price: 'PRICE: ONE TURNIP',
  /** The small print at the foot of the page, the same in every edition and every year. One line each. */
  briefs: ['WEATHER: Clear, with one exception.', 'MARKETS: Milk up. Cows also up.', 'LOST: One herd. Last seen going up.', 'NOTICE: Do not ask us about the hum.'],
  /** before the date of this morning's paper, and of a clipping the crew has kept */
  today: 'LATE EDITION',
  kept: 'FROM THE SHIP\'S FILES',
  /** the heading of the count box: the paper's own, or the crew's, pencilled on a clipping */
  count: 'BY THE NUMBERS',
  crewCount: 'THE CREW\'S COUNT'
}

export interface Edition {
  /** when it was printed: 'THIS MORNING', or the month and year of a clipping */
  when: string
  headline: string
  deck: string
  body: string
  /** images/gazette/<photo>.jpg */
  photo: string
  caption: string
  /** what the official of the day says it was */
  office: { headline: string; body: string }
}

export const EDITIONS: Edition[] = [
  {
    when: 'THIS MORNING',
    headline: 'CATTLE VANISH FROM SOUTH FIELD',
    deck: 'Fence standing. Gate shut. No tracks.',
    body: 'A whole herd went missing overnight from a field south of town. The owner found the fence up, the gate closed and nothing on the ground to follow. Witnesses describe a pale light and a low hum. The county office asks residents to stay indoors after dark and not to go out and look. Several say they intend to look.',
    photo: 'field',
    caption: 'From a witness. "They appear to be enjoying it."',
    office: {
      headline: 'COUNTY OFFICE: WEATHER BALLOON',
      body: 'The county office says the light was a weather balloon. Asked what a balloon would want with cattle, a spokesman said the matter was closed.'
    }
  },
  {
    when: 'OCTOBER 1974',
    headline: 'STATION TAPES HUM OVER DAIRY',
    deck: 'Forty minutes of one note. Nine head gone.',
    body: 'The valley radio station left a recorder running on its roof on Tuesday night after listeners rang in about a hum. The tape holds forty minutes of one low note and, near the end, what the engineer will only call contented mooing, going up. Nine head were gone from the dairy at first light. The fence was standing.',
    photo: 'tape',
    caption: 'The recorder. The engineer would like his tape back.',
    office: {
      headline: 'COUNTY OFFICE: SWAMP GAS',
      body: 'The county office says the hum was swamp gas. The nearest swamp is two hundred miles away. The office says gas travels.'
    }
  },
  {
    when: 'JUNE 1957',
    headline: 'WOMAN STOPS TRAFFIC: THEY WENT UP',
    deck: 'Stood an hour in the rain to tell somebody',
    body: 'A woman flagged down three cars on the south road on Friday night to say that her neighbour\'s herd had left its field by the top. They went one at a time, she says, slowly, and did not seem to mind. Two drivers went on. The third stopped, looked where she was pointing, and now tells it the same way.',
    photo: 'roadside',
    caption: 'Through a windscreen. This driver kept going.',
    office: {
      headline: 'COUNTY OFFICE: ATMOSPHERIC INTERFERENCE',
      body: 'The county office says atmospheric interference can make cattle appear higher than they are. It did not say how high they were.'
    }
  },
  {
    when: 'JULY 1947',
    headline: 'TRUCK FOUND RUNNING BY EMPTY FIELD',
    deck: 'Doors open. Headlights on. Herd gone.',
    body: 'A farm truck was found at the roadside by the south field on Tuesday with its engine running and both doors open. Its owner had walked home across country and will not say why he left it. The herd he drove out to count was gone. He says he counted them anyway, on their way up, and made it fourteen.',
    photo: 'truck',
    caption: 'The truck as deputies found it. It was still warm.',
    office: {
      headline: 'COUNTY OFFICE: IT WAS A BALLOON',
      body: 'In the morning the county office said a flying disc had come down in the field. By the afternoon it was a weather balloon. Asked which, a spokesman said it was the afternoon.'
    }
  },
  {
    when: 'APRIL 1897',
    headline: 'AIRSHIP TAKES HEIFER FROM PASTURE',
    deck: 'Drawn up on a line, and went quietly',
    body: 'A farmer south of town swears that an airship stood over his pasture on Monday night, let down a line and drew up a two year old heifer, which went quietly. He, his son and the hired man watched it go. The rails were not touched. He wishes it known that none of the three had taken anything to drink.',
    photo: 'airship',
    caption: 'Drawn for this paper by the farmer\'s son.',
    office: {
      headline: 'COUNTY CLERK: THE PLANET VENUS',
      body: 'The county clerk says the airship was the planet Venus, which is bright this month. Asked what Venus would want with a heifer, he said the matter was closed.'
    }
  },
  {
    when: 'MAY 1851',
    headline: 'SIX HEAD LOST FROM SOUTH PASTURE',
    deck: 'As in our grandfathers\' day, old settlers say',
    body: 'We begin this paper with the only news there is. Six head went from the south pasture in the night, the rails standing and the gate tied. The oldest settlers say it was so in their grandfathers\' time, and that the first families were told of it by those here before them. No man has yet lost a cow he could not spare.',
    photo: 'pasture',
    caption: 'The south pasture, from our first number. The tracks stop.',
    office: {
      headline: 'MAGISTRATE: MARSH LIGHTS',
      body: 'The magistrate holds that the light was a marsh light and that the cattle strayed. He has not said in which direction.'
    }
  },
  {
    when: 'THIS MORNING',
    headline: 'HOLE IN SKY NOW SEEN BY DAY',
    deck: 'Valley advised not to look straight at it',
    body: 'The dark patch over the valley could be seen at noon on Thursday for the first time. It has grown each time cattle went missing, which is every night. Farmers have stopped counting. A resident who went out to look has not come home, though neighbours say the same figure is seen after dark, carrying a cow and whistling.',
    photo: 'sky',
    caption: 'Noon. They would not turn round for the camera.',
    office: {
      headline: 'COUNTY OFFICE CLOSED',
      body: 'A sign on the door reads BACK IN TWO WEEKS. The lights were on inside and nobody answered. A weather balloon was tied to the railing.'
    }
  }
]

/**
 * Which edition a reader is on: one more than the chapters of the story they have filed
 * (src/shared/story.ts), so edition 1 is everybody's first page and edition 7 is the ending.
 */
export const editionFor = (chapter: number) => Math.max(0, Math.min(EDITIONS.length - 1, Math.floor(chapter) || 0))

/** Edition `index` is a clipping from the crew's files, not this morning's paper (the first page and the last are this morning's). */
export const clipping = (index: number) => index > 0 && index < EDITIONS.length - 1

/** The line in the corner of the page that says when it was printed. */
export const dateline = (index: number) => `${clipping(index) ? GAZETTE.kept : GAZETTE.today}, ${EDITIONS[editionFor(index)].when}`

/**
 * The corner box of the first page. It is the instructions, as the valley would know them: what
 * people at the fence have seen the ship do, which is the loop the reader is about to be part
 * of. Its button is the way into the game: the reader goes out to look.
 */
export const WITNESSES = {
  title: 'WITNESSES SAY',
  lead: 'Three accounts from the fence. They agree.',
  steps: ['A saucer comes over the field.', 'Its beam takes the herd up.', 'They are fed to the black hole.'],
  tip: 'Nobody can say who is flying it.',
  button: 'GO OUTSIDE',
  hint: 'Press E or click'
}

/**
 * What the ship says as its light takes the reader: the first time, the beam was meant for a
 * cow; after that they have come out to be taken.
 */
export const COLLECTED = {
  first: 'That is not a cow. Hold still.',
  again: 'You again. Hold still.'
}

/** How the story ends: the last edition carries a notice about the reader. */
export const MISSING = {
  title: 'MISSING',
  goal: 'Went out to look. Not seen since.',
  tip: 'Postcard reads: "Do not send help. I appear to be enjoying it."',
  button: 'BACK TO WORK',
  footer: 'THE END. The night shift goes on.'
}

/** The box in the corner of the page. Edition 1 is what witnesses saw; after that it is the reader's own chapter. */
export interface Notice {
  title: string
  /** the title on a small screen, where the line under it is dropped */
  short: string
  /** one line under the title */
  lead: string
  /** numbered steps (what witnesses saw), or empty when the box has a goal and a tip instead */
  steps: string[]
  goal: string
  tip: string
}

/**
 * The corner box of edition `index` for a reader whose story stands at `story`: what witnesses
 * say on the first page, the crew's note with the open chapter's assignment on the current one,
 * a FILED slip on a back issue, and on the last edition the notice that the reader, `name`, has
 * not been seen since.
 */
export function notice(index: number, story: StoryState, name: string): Notice {
  const total = CHAPTERS.length
  if (index >= total) return { title: MISSING.title, short: MISSING.title, lead: name, steps: [], goal: MISSING.goal, tip: MISSING.tip }
  const chapter = CHAPTERS[index]
  if (index < story.chapter) return { title: `CHAPTER ${index + 1} FILED`, short: `CHAPTER ${index + 1} FILED`, lead: chapter.title, steps: [], goal: chapter.goal, tip: index + 1 < total ? 'Done. The crew found you an older clipping.' : 'Done. The last page is this morning\'s.' }
  if (index === 0) return { title: WITNESSES.title, short: WITNESSES.title, lead: WITNESSES.lead, steps: WITNESSES.steps, goal: '', tip: WITNESSES.tip }
  return { title: 'FROM THE CREW', short: `CHAPTER ${index + 1} OF ${total}`, lead: `Chapter ${index + 1} of ${total}: ${chapter.title}`, steps: [], goal: chapter.goal, tip: chapter.tip }
}

/** The running count box: `mass` is cows fed by everyone, the other two lines are the reader's own story. */
export function tally(mass: number, story: StoryState) {
  // grouped by hand: the scene runtime has no Intl, so toLocaleString would print 12345
  const count = String(Math.max(0, Math.floor(mass))).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const cattle = mass < 1 ? 'Missing cattle: still being counted' : `${count} head of cattle unaccounted for`
  const open = openChapter(story)
  if (!open) return [cattle, `Case closed: all ${CHAPTERS.length} chapters filed`, 'Sky: do not look straight at it']
  const done = progressText(story)
  return [cattle, `Chapter ${story.chapter + 1} of ${CHAPTERS.length}: ${open.title}`, done ? `Assignment: ${done}${open.kind === 'kudos' ? ' kudos' : ''}` : 'Assignment: not done yet']
}
