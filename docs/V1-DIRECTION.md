# Abducted! — agreed direction

Saved 2026-11-23 for continuing development.

## Immediate priority
Remove the exhibit content, including the ring and Dungeons of Antrom. Make the ship modestly smaller and bring core activities closer together to reduce empty space. Preserve the cow gameplay, radio/story, Earth zoom and reward system. Do not deploy unless requested.

Confirmed project: C:/Users/matth/GitHub/Abducted-Dome. User explicitly selected this project for the dome cleanup. Do not confuse it with Desktop/Arcade/Abducted or the OneDrive backup.

## Approved future creative direction
Integrate specific, clippable UFO-community references into existing gameplay, rather than adding unrelated exhibits or minigames:

1. Weather balloon / swamp gas: cow-launch classification comedy; visibly absurd official explanations.
2. Disclosure in two weeks: fictional reveal countdown that postpones itself; never confuse this with real gameplay timers or remove progress.
3. Missing time / screen memory: recovered radio recordings with timecode jumps and contradictory details; grounded performances, not storybook narration.
4. Tic Tac / FLIR: original monochrome tracking sequence in the Earth zoom; reliable skip and return to the dome.
5. Roswell 1947 / crash retrieval: a classified cargo crate and contradictory archive audio, integrated with the cow loop.
6. ayy lmao: brief original Grey reaction with deadpan humour and a cooldown.

Keep moments short, readable and clippable (approximately 8–20 seconds), using original assets and fictional framing. Shared moments should be synchronized. Prioritize weather-balloon and missing-time treatments. These are future direction, not authorization to implement all six in the current cleanup.

## Product focus
Compact cooperative cow-abduction loop, clear onboarding, readable UI, reliable rewards and avatar visibility. Preserve atmosphere and sound. Avoid scope expansion through additional currencies, minigames or a bigger ship.

## Approved first pass
Cow classification: 20% chance per successful launch, shared 120-second cooldown, no consecutive repeated variant. Three lines: Weather balloon. Continue loading. / Atmospheric interference. Continue loading. / Swamp gas. Continue loading. No em dashes in new announcements or subtitles.
Missing time: optional local 15-second cargo recording, repeated fragment and an eleven-minute recording-timecode jump. Since 2026-12-08 it is the unmarked cassette on the bench by the door: the player plays and stops it there, with the other tapes.

2026-11-24 visual pass: original repeating ground, wood, metal and energy textures. Capture saucer follows the target and beam origin instead of player feet. Pasture avatar area uses world-space coordinates and hides nametags; removed decorative farmer avatars. Multiplayer visibility still needs live verification.

Onboarding: yellow Start Here marker on the greeter (a crew guide in the invader suit; it was a cow until 2026-12-08), click for guided pod/catch/carry/launch cycle, F for optional ship tour. Contextual practice instructions, floor-light directions, one training cow per new wallet, completion persisted on successful launch. Needs end-to-end live playtest.

Onboarding edge-case pass: abort restores pod direction; persisted training grant resumes cargo guidance; training request retries until acknowledged; late saved completion preserves explicit help; help respects carried cows; server waits for all saved state and deduplicates concurrent wallet loads. Automated regression tests pass; multiplayer/rendering still require live testing.

First-launch cinematic: actual tutorial cow follows a ten-second space/black-hole sequence. Owner-only camera, E skip, persisted kudos before event, dedicated cow excluded from shared sweeps, completion and pod handoff after finish/skip. Build and automated edge checks; visual multiplayer playtest pending.

## The round is the main game (the owner, 2026-12-08)
The owner's words: "the cow abduction should be the main game... lets work towards that and not make it very complicated, maybe adding ship upgrades you can buy with kudos, ect".

What was done with it, kept small on purpose:
- A round pays kudos by itself: 1 a cow abducted. Carrying and firing still pays 10 a cow on top. (Until 2026-12-09 it was also the only thing that fed the hole, the story and the daily target: see the next section.)
- Kudos buy ship upgrades: four parts (Beam Lens, Capacitors, Tractor Grip, Fuel Cells), three levels each at 100, 250 and 600 kudos, kept for good, changing only the round. Bought on the dock's SHIP tab or from the results screen.
- The results screen is where the loop closes: the score, the kudos paid, the place on the week's board with the gap to the next pilot, and the part those kudos will buy.
- Kudos are still the only currency. No new minigame and no new room. Numbers and limits are in `design/gdd.md` sections 3 and 11.6.

## The round feeds the hole (the owner, 2026-12-09)
The owner's words: "when we get cows i want it to say it, like the halo announcer, double, triple, quad, full herd! and i think the ship might be to much, they get stuck there and it confuses them, how can we make the game more like the abduction game? should the cow launch be automatic? something you can select from the screen?" Asked to choose, the owner picked: "One button on the results screen fires them all and you watch the hole eat them; carrying by hand stays optional", and for a new player "Straight into their first round; the ship is somewhere they go by choice afterwards".

What was done with it:
- An announcer calls a drop of two or more: DOUBLE, TRIPLE, QUAD, FULL HERD.
- FEED THE BLACK HOLE is the lit button on the results screen. One press feeds the whole round to the hole, pays 1 more kudos a cow (5 for a golden one), and shows the cows going in, in a few seconds that can be skipped. Then PLAY AGAIN.
- A new player is put in the pod by the ship when HOW TO PLAY is put down, and the practice cow leads straight into the first round. Returning players still land on the ship.
- The ship is the lobby: the tapes, the two boards, the crew, the draw, the Earth trip. BACK TO THE DOME goes there. Nothing a player needs to progress is on it; every chapter of the story can be filed from the round and its results.
- Carrying a cow to the launcher by hand still works and still pays 10 kudos, as the tapes say. Nothing asks for it.
- Later the same day, of the dock on the ship, the owner said: "this needs to be dratically improved and it should read like a normal game ui, aslo i want to be able to start the game from this UI and I want a button to do auto launching of cows from this UI, with a cimamatic", and then "large text". The dock is now the game's menu: a PLAY button that starts a round from anywhere on the ship, a LAUNCH ALL COWS button that feeds the whole cargo bay to the black hole with the same shot a round gets (1 kudos a cow, 5 for a golden one), and numbers in label and number rows where there were sentences. It is drawn 15% larger than before, and the tracker's type is larger too.
- And of what the camera showed: "when i look down i see the ship, when im in the ship and press play the cinmatic plays but it just shows the back of the pod... should it teleport the avatar then play the cimatic so we can see it or what?" Yes: PLAY still puts the avatar in the pod, and the pod is now filmed from the deck, in through its doorway, from the seal to the flash. In a round the pilot's own saucer is no longer drawn when it is underneath them.
- And of the menu: "what does read the paper do? and does it still fit the game? also when we are in the ship are there ui buttons for leaderboards/playing the tapes, auto launching cows, ect?" The paper stays: it is the story and the chapter tracker. Its WITNESSES SAY box now describes the loop as it is played (a saucer, its beam, the black hole), and HOW TO PLAY sends players to PLAY. The dock gained a BOARD tab (the week's board and the pilot's place) and a TAPES button (the tapes from anywhere on the ship).
- Chapter 5 is now "Kitted Out" (fit a part to your saucer). It was "Dinner Bell" (be paid by a called pass of the hole).
- The daily target is 300 cows (it was 30), because one press now feeds a round. That number is the owner's to set.
- The tapes and the paper were not changed. No new currency, minigame or room. Numbers and limits are in `design/gdd.md` sections 3 and 11.6.

## Story (agreed 2026-12-08)
The owner's words: you are a human; you got beamed up by accident; the aliens are trying to sneak around and take cows to feed the black hole and collect the organic matter to get home; you do it so you can earn the respect of the aliens (kudos). You are a guy that was abducted and does not want to go back, so you help out taking cows. Kudos get you an alien suit; you can also get the suit by volunteering and getting picked. The owner supplies the wearables; they are configured on the server by environment variable and never named in the repo. While you play you learn how long the aliens have been doing it and why, so the newspaper has to make sense.

How it is told (both chosen by the owner the same day):
- The paper: each chapter unlocks an older front page from the ship's own clippings, going back in time (this morning, 1974, 1957, 1947, 1897, 1851), each with that era's official excuse. The last page is this morning's paper, about the player going missing.
- The radio: the ship's own log, translated. Six short, deadpan entries that explain why they need the cows and how long they have been stuck. These replace the six Dale and Tammy tapes. The approved 15 second missing-time cargo check stays as the first thing on the radio.

## Story, turned (the owner, later on 2026-12-08)
The owner's words, on hearing the ship's log: "the ship radio ... needs to tell the story of what's happening, it's the recordings of the couple before him, then at the end we realize that THEY are the aliens, the whole point is the aliens in the suits are just humans and this is an elaborate scam".

So the story above is what the player is told, and this is what it is:
- There are no aliens. The ship and the black hole are real, and the hole does want cows. The crew in the suits are the people who were taken last, reading the story off a card that is handed down with the suits. Carrying cows is the work, the suit is how you stop doing it, and nobody goes home until the next ones are carrying. The player was not taken by mistake.
- The radio tells it: six tapes left in the set by Dale and Tammy Pruitt, the couple taken before the player (they were the radio's voices before the ship's log, and are the two on the cargo check). Each tape is their version of the chapter the player is on, with one thing in it that does not fit. The last one says it, and ends with the two of them, in the suits, seeing the player at the fence. This replaces the ship's log. Later the same day the radio became a tape recorder on a bench by the door and the six tapes were written again and recorded with the owner's approval (the owner on the first draft: "no ai slop"): each is the player's chapter in the couple's words, with the game's real numbers, and the cargo check is the seventh, unmarked cassette, not the first.
- Nothing else says so. The paper, the opening, the ship's lines, the guide and the tour stay inside the story, and the paper still runs back in time. The suit a player earns is the handover.
- Grounded performances, not storybook narration (item 3 above). No real names or places. No new currency, minigame or room.

## The suits and the crew on the deck (the owner, 2026-12-09)
- The dock's DRAW tab became SUITS: the three suits in the order they are earned (blue from the five-minute draw, green and red with kudos), each with its picture, its price, how far along the player is and one button. The owner chose this over a tidied draw tab, and said the blue suit comes from the draw.
- The owner's words: "i also want these guys walking around the ship as npcs, maybe giving clues? i think this should also be a msytery game, who are the invasders type". Asked how far that should go, the owner chose clues only: the crew walk the deck and, clicked, say a line in character with a human slip that changes each chapter; the last tape is still the answer and there is no new screen. Asked who is in which suit: green is Dale, blue is Tammy, red is the one who was aboard before them. The tapes have the tall one going home, so the red one is the short one of the tapes.
- This relaxes "Nothing else says so" above by one step: the crew let things slip. They still never say it and are never named. Details in `design/gdd.md` section 7.
- Which wearables the suits are is still configured only on the server. Their pictures (`images/suits/`) and the name "Blue Alien Suit" are in the repository, and the server now tells clients the three item addresses so the crew can wear them.

What follows from it (written before the turn; it is how the story is told to the player): the way into the game is GO OUTSIDE, not a job advert; the ship says "That is not a cow." as it takes a new player; rank is how far the crew trusts you; nobody works for the aliens, and nobody is kept. The three classification lines (weather balloon, atmospheric interference, swamp gas) are unchanged and are three of the paper's excuses. No new currency, minigame or room.

## The TV is the menu (the owner, later on 2026-12-09)
After the owner was taken back to the start screen on the live World on launching cows from the dock (not explained; the scene appears to restart in place), the owner's words: "ok so i think we will just have to do something drastic?, lets not put ther player on the ship, only use it for cinmatic shots, like getting beamed for the cow catching gamr and launching cows? ... basically everything will be done tru the tv menu".

Asked five things, the owner chose:
- Between rounds: "The TV menu fills the screen the whole time; the player never walks anywhere".
- What the ship's dock held (ship upgrades, the suits, the weekly board and daily target, the six tapes, the crew's clues, the music setting): "All of them become TV pages".
- Carrying a cow to the launcher by hand: "Cut it: LAUNCH ALL COWS from the TV is the only way to feed the hole, paid at once". With it go the cows waiting outside, the passing black hole, calling the hole early and the raiders.
- Other players: "Yes, shared boards and the daily target are enough". Players do not see each other.
- The walk into the house and the news reel: "Every visit, skippable as it is now".

What was done with it:
- The menu on the TV at the end of the opening is the game's menu: PLAY, LAUNCH ALL COWS, then SHIP, SUITS, BOARD, CREW, TAPES, PAPER, HOW TO PLAY and MUSIC. Keys or clicks. What there is to say (a tape, what a round came to, a chapter filed, the open chapter) is the line under the anchor.
- On seeing it, the owner: "go outside should be called PLAY and remove coming up". The first button is PLAY (on the menu and on the paper read from it) and nothing is printed over the buttons but the player's kudos. The opening's own menu and paper, with the switch off, still say GO OUTSIDE.
- PLAY is the ship's light, then the pod's shot, then the round. Every way out of a round ends in front of the TV.
- LAUNCH ALL COWS plays the shot of the cows going to the black hole and returns to the TV.
- The crew are no longer met on the deck. Their clues are the CREW page: what each of the three says, for each chapter filed so far. They still never say it and are never named.
- This sets aside, for now, two things agreed above: "The ship is the lobby" and "Carrying a cow to the launcher by hand still works". The tapes mention carrying; they were not changed.
- The deck as it was walked is still in the repository behind one switch (`TV_MENU` in `src/index.ts`), so it can be brought back or deleted later. That was the builder's choice, said to the owner at the time.
- No new currency, minigame or room. The tapes and the paper were not changed.
- That restart was not explained or fixed by this. If it happens again it costs a player the opening, which can be skipped, and nothing else.
- What only the deck showed is not seen while the switch is on: the crew walking, the bat signals, the battles outside the glass, the trip to Earth, the tour, the board on the wall and the draw's ceremony (the winner is told on the TV). Whether any of them becomes a shot or a page is the owner's to say.
