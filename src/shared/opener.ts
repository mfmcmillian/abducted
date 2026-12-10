/**
 * The opening: what every player goes through on arrival, before they are on the ship
 * (client/startScreen.tsx plays it; client/earthZoom.ts owns the street and the house).
 *
 *   1. The start screen: the key art, the wordmark and ENTER. Nothing moves or sounds until it
 *      is pressed, and the music stays off until the player is on the ship.
 *   2. The house: the player walks up from the road to their house and we follow them in, across
 *      the living room, to the TV. It is the same street, house and TV the Earth zoom ends on.
 *   3. The reel, on the TV, which is showing the morning news: beside the anchor at his desk,
 *      three exhibits that answer, in about twenty seconds, the three
 *      things the rest of the game takes for granted: what is going on in the valley (cattle
 *      are being taken), what the people in charge say about it (anything else), and where the
 *      cattle go (a ship feeds them to a black hole, and they appear to be enjoying it). Each
 *      exhibit is one picture, one line from a narrator and the county office's official
 *      explanation stamped across it. All three are photographs, in black and white, of the
 *      same field on the same film: the first two are the paper's own, and the third is the one
 *      the paper did not print. (It was the game's key art, in colour, until 2026-12-08: a
 *      painted poster among photographs read as a picture from somewhere else. The key art is
 *      the start screen's.)
 *   4. The menu, which is the same broadcast. The reel was its report; now the exhibits draw
 *      back over the anchor's shoulder, where they go on taking turns, the reel's last line is
 *      under him (the county office says to stay indoors; for a player who has fired a cow
 *      before, a local resident has been returned again), the county office's explanations
 *      crawl along the bottom, and COMING UP is the three things to do about it: go outside, which is what gets them taken, by a beam
 *      that was meant for a cow; read how to play; or read the paper.
 * E, F or a click skips the house and the reel to the menu.
 *
 * The three explanations are the ones the ship itself uses when it classifies a launch
 * (docs/V1-DIRECTION.md): weather balloon, atmospheric interference, swamp gas.
 *
 * Everything here is fiction. No real person, place, station or case is named, the pictures
 * (the anchor among them) were made for this World, and the joke is on the official
 * explanation, never on witnesses.
 *
 * The lines are spoken (tools/opener-audio.json, built by tools/build-opener.mjs into
 * sounds/opener/) and always printed as well. `stampAt` and `seconds` are timed to the spoken
 * line: tests/opener.cjs checks them against the files.
 */
export interface OpenerShot {
  /** images/opening/<picture>.jpg, 1280 x 720 */
  picture: string
  /** the label in the corner of the picture; what is before the stroke ("EXHIBIT A") is its short name */
  exhibit: string
  /** the narrator's line, printed under the picture */
  says: string
  /** sounds/opener/<voice>.mp3 */
  voice: string
  /** what the county office says it was */
  stamp: string
  /** seconds into the shot the stamp comes down: just after the line */
  stampAt: number
  /** how long the shot is held */
  seconds: number
  /** the slow push in: how far the picture is enlarged at the start and the end of the shot */
  zoom: [number, number]
  /** and the point of the picture it pushes toward, 0 to 1 across and down */
  toward: [number, number]
}

export const OPENER = {
  /**
   * The start screen. Its picture is the key art, which is nowhere else in the opening. Its one
   * button is ENTER: PLAY is the dock's, where it starts a round, and there is one of it. It had
   * the game's line under the wordmark until 2026-12-09; the line is the reel's last now.
   */
  start: {
    picture: 'ship',
    button: 'ENTER',
    hint: 'Press E or click'
  },
  /** The caption over the street while the player walks up to the house, and how long it is up. */
  title: {
    place: 'ANTROM VALLEY',
    when: 'This morning',
    seconds: 4.5
  },
  /** seconds into a shot the narrator starts and the line is printed */
  speakAt: 0.4,
  /** seconds a shot takes to come up out of black, and to go back to it */
  cut: 0.4,
  /** the heading on every stamp */
  office: 'COUNTY OFFICE SAYS',
  shots: [
    {
      picture: 'field',
      exhibit: 'EXHIBIT A  /  THE SOUTH FIELD',
      says: 'Antrom Valley. Cattle are going missing at night.',
      voice: 'line-1',
      stamp: 'WEATHER BALLOON',
      stampAt: 3.6,
      seconds: 4.7,
      zoom: [1, 1.1],
      toward: [0.5, 0.25]
    },
    {
      picture: 'truck',
      exhibit: 'EXHIBIT B  /  THE COUNTY ROAD',
      says: 'Some people go out to look. Not all of them come back.',
      voice: 'line-2',
      stamp: 'ATMOSPHERIC INTERFERENCE',
      stampAt: 3.65,
      seconds: 4.8,
      zoom: [1.1, 1],
      toward: [0.42, 0.6]
    },
    {
      picture: 'feeding',
      exhibit: 'EXHIBIT C  /  NOT IN THE PAPER',
      says: 'A ship is taking the cows, and feeding them to a black hole. They appear to be enjoying it.',
      voice: 'line-3',
      stamp: 'SWAMP GAS',
      stampAt: 7.15,
      seconds: 8.3,
      zoom: [1, 1.18],
      toward: [0.8, 0.2]
    }
  ] as OpenerShot[],
  /**
   * The menu, on the TV. Its line is the reel's last, said as the menu comes up (not when the
   * reel was skipped) and printed under the anchor. The first button is the paper's own
   * (gazette.ts WITNESSES.button) and the second is HOW TO PLAY's title (howToPlay.ts).
   */
  menu: {
    says: 'The county office says to stay indoors.',
    voice: 'line-4',
    /** for a player who has fired a cow before: the crew puts them back each time, they go out again, and the news has noticed */
    again: {
      says: 'Local resident returned again. Says they are going back out.',
      voice: 'line-5'
    },
    paper: 'READ THE PAPER',
    hint: 'Press E to go outside',
    /** on the paper, when it was opened from the menu */
    back: 'BACK',
    paperHint: 'E or click. F goes back.'
  },
  /**
   * The menu when the TV is the whole game's menu (client/ui.tsx hubUi): PLAY (the opening's GO
   * OUTSIDE, and the paper's, under the name a game gives it) and LAUNCH ALL COWS, then what the
   * ship's dock had, a button each. Nothing is printed over them but the player's kudos. W and S move between them and E
   * presses the one they are on.
   */
  hub: {
    play: 'PLAY',
    launch: 'LAUNCH ALL COWS',
    firing: 'Firing...',
    wait: 'Connecting...',
    empty: 'No cows aboard yet',
    one: '1 cow aboard',
    many: '{0} cows aboard',
    golden: ', {0} golden',
    ship: 'SHIP',
    suits: 'SUITS',
    board: 'BOARD',
    crew: 'CREW',
    tapes: 'TAPES',
    paper: 'PAPER',
    music: 'MUSIC {0}',
    hint: 'W S choose  ·  E selects',
    stop: '1 stops the tape',
    /** under the anchor: a chapter filed and not read yet, the open chapter, and the story finished */
    filed: 'CHAPTER {0} FILED  /  NEW FRONT PAGE',
    chapter: 'CHAPTER {0} OF {1}:  {2}',
    closed: 'The case is closed. The night shift goes on.',
    /** said when the pod could not take the player up */
    busy: 'The pod is not ready. Press PLAY again in a moment.',
    nothing: 'The cargo bay is empty. Press PLAY and catch some cows.'
  },
  /**
   * What the reel and the menu are drawn as: the morning news. The station is as made up as
   * the valley. The headline is this morning's front page (gazette.ts, the first edition), the
   * picture beside the anchor is the exhibits (the reel plays there, and at the menu they take
   * turns over his shoulder), and the ticker runs the same front page, a line at a time, down
   * to the county office's last word on it. The county office's three explanations are not in
   * the ticker: each is the stamp on its own exhibit.
   */
  news: {
    /** images/opening/<picture>.jpg: the anchor at his desk, on the left, the right of it bare for what is drawn there */
    picture: 'anchor',
    station: 'ANTROM 6',
    desk: 'NEWS',
    live: 'LIVE',
    kicker: 'ANTROM VALLEY  /  THIS MORNING',
    headline: 'CATTLE VANISH FROM SOUTH FIELD',
    /** the headline for a player who has fired a cow before: the anchor's line under it (menu.again) says they are back again, so this is what the county office makes of that */
    again: 'COUNTY OFFICE: NOBODY WAS TAKEN',
    /** at the menu: seconds each exhibit is over the anchor's shoulder before the next takes its turn */
    turn: 5,
    /** the ticker: its heading, and what goes by, each line a headline by itself */
    latest: 'LATEST',
    crawl: [
      'FENCE STANDING, GATE SHUT, NO TRACKS',
      'WITNESSES DESCRIBE A PALE LIGHT AND A LOW HUM',
      'RESIDENTS ASKED NOT TO GO OUT AND LOOK',
      'SEVERAL SAY THEY INTEND TO LOOK',
      'COUNTY OFFICE: THE MATTER IS CLOSED'
    ],
    /** over the three buttons, and the line under each */
    next: 'COMING UP',
    notes: { outside: 'Against county advice', guide: 'Viewer\'s guide', paper: 'This morning\'s Gazette' }
  },
  skip: 'E to skip'
}

/** Where the opening's sounds and pictures are. */
export const openerVoice = (name: string) => `sounds/opener/${name}.mp3`
export const openerPicture = (name: string) => `images/opening/${name}.jpg`

/** How long the reel runs if it is not skipped. */
export const openerSeconds = () => OPENER.shots.reduce((sum, shot) => sum + shot.seconds, 0)
