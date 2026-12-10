# Abducted! - They appear to be enjoying it

Live World: [abducted.dcl.eth](https://decentraland.org/jump/?realm=abducted.dcl.eth)

A Decentraland SDK7 World by the Knights of Antrom. You board a small ship, take a pod up to a night
pasture, beam cows, and when the round ends feed them, with one button, to a black hole the
whole World is feeding. (A cow can still be carried from the cargo bay to the launcher by hand, for anyone who likes the walk.) The hole only grows, there is another tape on the bench from the couple who were taken before you each time it has eaten enough,
and the crew shares one daily target.

Since 2026-12-09 the player is never set down on the ship. The TV in their house is the game's menu
(`TV_MENU` in `src/index.ts`), and the ship is only seen in two shots: the pod taking them up, and the cows
being fired. The first row of the table below is how the scene runs. The rows about the deck (the dock,
carrying by hand, the crew on the deck, the arrival on the ship) describe the game as it was walked: that code
is still here, is what runs with `TV_MENU` off, and cannot be reached while it is on. The TV menu passes its
tests and has not yet been seen running in a client.

- Design document, including the V1 Week 2 sign-off table: [design/gdd.md](design/gdd.md)
- Agreed creative direction: [docs/V1-DIRECTION.md](docs/V1-DIRECTION.md)

## Commands

```bash
npm install
npm test             # every script in tests/ plus the wearable draw test
npm run build        # type-check and bundle bin/index.js
npm run start        # preview + local authoritative server. Use the desktop Explorer: the legacy web
                     # preview cannot render GltfNodeModifiers (dome stays grey) and does not talk to
                     # the authoritative server.
npm run build:models # regenerate the generated models from tools/
npm run deploy -- --target-content https://worlds-content-server.decentraland.org   # publish the World
npm run server-logs  # tail the World server logs (wallet in scene.json logsPermissions)
```

## The game in one page

| Piece | Rule | Where |
|---|---|---|
| The TV menu | How the scene runs. The opening is as it was (the start screen, the walk to the house, the news and its reel, all skippable, every visit), and the menu on the TV at the end of it is the whole game's menu; the player is held in front of it and never walks. Its panel has the player's kudos, then PLAY (the opening's GO OUTSIDE, renamed here on 2026-12-09, with COMING UP taken off, at the owner's word; the ship's light takes them, then the pod's shot, then a round), LAUNCH ALL COWS (what is in the cargo bay is under its name; one press feeds it all, the TV gives the screen to the shot and has it back with what was paid), and eight small buttons: SHIP, SUITS, BOARD and CREW (a page each over the broadcast: the parts, the suits and the draw, the week's board and the daily target, and what each of the three crew says for every chapter filed so far, with the pilot's rank), TAPES (the bench, over the whole screen; a tape that plays is named on the red slip and printed under the anchor, and 1 stops it), PAPER (every edition filed, A and D to leaf, F to put it down), HOW TO PLAY (its last step is THE TV) and MUSIC. W, S, A and D move between the buttons, E presses the one they are on, F goes back, and the pointer is asked for so they can be clicked. A small button is gold while there is something behind it: a tape not played, an edition not read, a part or a suit the kudos reach. Under the anchor is whatever there is to say: the tape, what just happened (every toast at the TV is this line), a chapter filed (the headline is its front page's until PAPER is read), or the open chapter and its count. Every way out of a round (BACK TO THE TV on the results, leaving, falling out, a failed transfer) ends at the menu with its line. Nothing is carried by hand, nothing on the deck is offered, the dock, the tracker and the coach are not drawn, and every avatar on the ship but the player's own is hidden, so the pod's shot has one person in it | `TV_MENU` in `src/index.ts`, `hubUi`, `HubPage`, `CrewPage` in `src/client/ui.tsx`, the hub's functions and `News` in `src/client/startScreen.tsx`, `OPENER.hub` in `src/shared/opener.ts`, `HOW_TO_PLAY.tv` in `src/shared/howToPlay.ts`, `returnToDome`, `onBayFed` and the ship's avatar area in `src/client/game.ts`, `nowPlaying` in `src/client/tapeDeck.tsx`, the hub branches of `src/client/radio.ts`, `story.ts`, `cargo.ts` and `onboarding.ts` |
| Pasture round | 180 seconds, simulated on the client; the server refuses rounds that are impossible under the ruleset. Ruleset 2, the herd game: 16 cows in four herds. A tap drops the narrow beam; holding the button widens the ring to twice the width, and the beam takes every cow that stays in it, up to 8. The nth cow of a drop pays n times, a drop of two or more is named on the HUD and called by an announcer (DOUBLE, TRIPLE, QUAD, FULL HERD; `sounds/announcer/`, built by `node tools/build-announcer.mjs` from `tools/announcer-audio.json`), the combo counts drops, a herd that loses a cow moves off, and the last 25 seconds are a stampede. The rules are one module with nothing of the engine in it, which the client steps and the tests play whole rounds of | `src/shared/pasture.ts`, `src/client/game.ts`, `src/client/pastureVisuals.ts`, `src/shared/gameConfig.ts`, `src/server/leaderboardServer.ts` |
| The pasture as a place | The round is flown over the south field of the valley's paper, at night. The field is one painted picture (grazed grass, the paths the herd has worn, clover, old beam rings) laid on a 144 m picture of the farm round it: the road and the track to the gate south, the yard north, the hay meadow east, the wheat with a formation pressed into it west. Outside the fence stand eleven built models in 38 places, one landmark a side so a pilot who has turned round knows which way they face: the farmhouse with its lamps lit and the barn and silo (north), the truck left on the verge with its headlights on the fence (south), the wind pump and trough (east), the old oak and the scarecrow (west), with bales, a tractor, poles along the road and a windbreak of poplars. Past them the hills are one strip of picture on a ring of 16 flat panels. Six lamps (the moon, four warm ones, the headlights), each pool also painted on the ground. A post-and-rail fence with a gate and one faintly glowing wire marks the edge; each cow has a soft shadow that stays on the grass when the cow goes up; the beam lays a pool of light on the grass as wide as its ring. All of it is scenery: nothing stands inside the fence, nothing has a collider, and the rules, the walls and the field's size are as they were | `src/client/pastureLayout.ts` (where everything is, as numbers), `src/client/pasturePlace.ts`, `src/client/pastureVisuals.ts`, `images/pasture/`, `models/pasture/`, `models/pasture-detail.glb` |
| Paid rounds | The round is the main game and pays by itself: 1 kudos a cow abducted, credited by the server when the round is handed in (never faster than 2 cows a second since the wallet's last round) | `KUDOS.perCatch`, `roundPay` in `src/shared/gameConfig.ts`, `submit` in `src/server/leaderboardServer.ts`, `addCargo` in `src/server/kudosServer.ts` |
| Feeding the hole | FEED THE BLACK HOLE is the lit button on the results screen of any round with cows in it (E or a click). The server takes that round's cows out of the cargo bay, pays 1 kudos each (5 for a golden one) and counts them as fired and fed for the story, the wallet's day and the crew's target; the client then shows them leaving the launcher for a black hole in one volley (5 to 8 seconds, E or F skips it, nothing depends on it). A round can be fed once, by the wallet that flew it, within five minutes; the button is dead until the server has the round. Cows left unfed stay in the cargo bay. PLAY AGAIN follows | `feedVolley` and `credit` in `src/server/kudosServer.ts`, `KUDOS.perFed` in `src/shared/gameConfig.ts`, `setFeed`, `onFed` in `src/client/game.ts`, `Results` in `src/client/ui.tsx`, `src/client/volley.ts`, the `VOLLEY` timings in `src/client/spaceShot.ts` |
| The first flight | A player the server knows has not played yet is put in the pod by the ship the moment HOW TO PLAY is put down; the practice cow leads straight into their first round. Returning players land on the ship. In a round the leave button reads END ROUND and ends it into the results, with the cows so far | `startUi.onFly` in `src/client/startScreen.tsx` and `src/client/game.ts` |
| The dock | The game's menu while the player is on the ship, drawn larger than a round's readouts. PLAY puts the player in the pod from anywhere on the deck (walking into the pod still works). On its CARGO tab, LAUNCH ALL COWS feeds every cow in the cargo bay to the black hole in one press: the server pays 1 kudos a cow (5 for a golden one), counts them for the story, the day and the crew's target, and the client plays the same shot a round's cows get, with the player held where they stand. Cows another pilot's results screen is still waiting to feed are left for that pilot. Under it the numbers are label and number rows; calling the hole is offered only while cows fired by hand are outside. Its tabs are CARGO, SHIP, CREW, BOARD (this week's top ten, five on a short screen, with the pilot's own row lit and their place under it; opening the tab asks the server for the place again) and SUITS (next row). Along the foot are HOW TO PLAY, STORY (the paper), TAPES (the tapes' screen from anywhere on the ship, gold while a tape has not been played) and MUSIC. Folded, the dock is its header and PLAY | `SceneDock`, `CargoDetails`, `BoardDetails`, `DockRow`, `tapesHud` in `src/client/ui.tsx`, `hud.onPlay`, `hud.onBoard`, `kudosHud.onLaunch`, `onBayFed` in `src/client/game.ts`, `feedBay` in `src/server/kudosServer.ts` |
| The crew suits | The dock's SUITS tab: the three alien suits there are to earn, in the order they are earned, each a card with the wearable's own picture, its rarity, what it costs, a bar for how far along the player is, the one line that is in the way and one button. Blue is free and goes to a volunteer picked by the draw (VOLUNTEER, LEAVE THE DRAW, the time to the next pick, the pilot's tickets); green and red are claimed with kudos (CLAIM when the pilot has the price, otherwise how many kudos short), and each needs the ones before it. A suit the pilot has says IN YOUR BACKPACK and has no button. Under the cards: how many volunteers are aboard and who was picked last, or what the server last said about a claim or an entry. The claims used to sit at the foot of the CREW tab, and the draw had a tab of event status to itself | `SuitsDetails`, `SuitCard` in `src/client/ui.tsx`, `src/shared/suits.ts`, `images/suits/` |
| What the pilot sees | Two places a player's own camera showed them the wrong thing. Boarding: the pod's doorway faces the dome centre, so the camera sat behind the back of the pod; from the seal to the flash the pod is now filmed from the deck, in through the doorway, with the pilot stood in the middle facing out (walking in, PLAY on the dock and a first flight alike). Flying: looking down, the pilot's own saucer filled the picture; it is drawn smaller the nearer it is to the pilot and not at all within 4 m, so nothing is between the eye and the ring on the grass | `boardingShot`, `saucerShown` in `src/client/pilotView.ts`, the shot in `src/client/pod.ts`, `standInPod` and `drawBeam` in `src/client/game.ts` |
| Carrying by hand (optional) | A cow in the cargo bay can be picked up (E), carried to the launcher and fired (E). It waits in the star ring for the hole and pays 10 kudos. Nothing in the story, the tracker or HOW TO PLAY asks for it | `src/client/cargo.ts`, `launch` in `src/server/kudosServer.ts` |
| Ship upgrades | Four parts for the saucer, three levels each at 100, 250 and 600 kudos (3,800 for all of them), kept with the wallet for good. Beam Lens: the beam 8% wider a level. Capacitors: cooldown 15% shorter. Tractor Grip: locks on 10% sooner. Fuel Cells: 10 more seconds a round. They change the round and nothing else. Bought on the dock's SHIP tab or straight from the results screen (keys 1 to 4). The server judges every round by the ship that wallet has paid for | `src/shared/ship.ts`, `fitPart` in `src/server/kudosServer.ts`, `ShipStrip` and `ShipDetails` in `src/client/ui.tsx` |
| Shared herd | Caught cows join one pen for everyone; a carried cow is visible on its carrier | `src/client/cargo.ts`, `src/server/kudosServer.ts` |
| Black hole | Passes every 120 seconds and pays 10 kudos per floating cow (one carried to the launcher by hand) to whoever launched it | `src/server/kudosServer.ts` |
| Golden cows | Two short windows per round; a golden cow pays 5 times; at most 2 per round | `GOLDEN` in `src/shared/crew.ts` |
| Calling the hole | 50 kudos, needs 5 cows floating; that pass pays every owner double | `HOLE_CALL` in `src/shared/crew.ts` |
| Daily target | 300 cows by the whole crew per UTC day, fed from the results screen or the launcher; 100 kudos to every feeder; streak of days | `DAILY` in `src/shared/crew.ts`, board in `src/client/crew.ts` |
| Crew ranks | Lifetime kudos earned; shown on both boards; one extra draw ticket per rank | `CREW_RANKS` in `src/shared/crew.ts` |
| Weekly board | Best round per wallet, reset Monday 00:00 UTC, last week's champion kept. The results screen says where the round leaves the player (place, pilots this week, the gap to the pilot one place up) and, on a desk screen, shows the week's ten beside it with their row lit (`src/shared/standing.ts`, `WeekBoard` in `src/client/ui.tsx`). On the dome wall it is three window panes wide (16.8 x 7.6 m) with capitals about 29 cm tall; its picture is drawn by `node tools/scoreboard-art.cjs` from the same layout the scene sets the names at | `src/server/leaderboardServer.ts`, `createLeaderboard` in `src/client/game.ts`, `src/client/scoreboardLayout.ts`, `images/cow-catchers-board.jpg` |
| The crew on the deck | The three in the suits. The blue one and the short red one each walk a beat round their side of the deck, a leg at a time, and stop and turn when a player comes up to them; the green one is the crew guide at his post by the arrival pad. A click on any of them (Talk) and they say one line, at the foot of the screen under what they are called (THE BLUE ONE, THE GUIDE, THE SHORT ONE): a line for each chapter of the player's own story, in character, with one thing in it an alien would not say, most of them things the tape that chapter unlocks mentions too. Nobody is named and nobody says what the last tape says. The guide still opens HOW TO PLAY for a player who has not fired a cow. They are clicked through, not walked into, and have no name over their heads. They wear the three crew suits, which the server names to clients (`suits` in the `claims` message); without `KUDOS_CLAIMS` the walkers are not there and the guide keeps a costume | `src/shared/crewCast.ts` (who, where, what they say), `src/client/crewCast.ts`, `createGreeter` in `src/client/dome.ts`, `subtitle` and `Toast` in `src/client/ui.tsx`, `crewSuits` in `src/server/claimServer.ts` |
| Wearable draw | Every 5 minutes among volunteers aboard, weighted by rank. Entered from the first card of the SUITS tab | `src/server/upgradeServer.ts`, `src/client/upgradeClient.ts` |
| Kudos claims | Up to two wearables claimable with kudos, from the SUITS tab | `src/server/claimServer.ts` |
| The opening | What every player sees first, every visit. The start screen (key art, with the wordmark over the ship's beam and one button, ENTER, on the grass, clear of the two cows' faces; nothing plays until ENTER is pressed, and the music is off until the player is on the ship; PLAY is the dock's button and starts a round). Then the street: the player's character walks up to their house and the camera follows in through the window to the TV, on the infinite zoom's own set. On the TV, the morning news (ANTROM 6): the anchor at his desk, this morning's headline under him, the front page going by a line at a time along the bottom (LATEST), and in the picture beside him three narrated exhibits (the field, the truck, the ship and the black hole), each stamped with the county office's explanation, about 18 seconds. Then the menu, on the same broadcast: the exhibits draw back over his shoulder and go on taking turns there, the reel's last line is printed under the headline, and COMING UP has three buttons: GO OUTSIDE, HOW TO PLAY, READ THE PAPER. E, F or a click skips the walk and the reel to the menu; a returning player's headline (COUNTY OFFICE: NOBODY WAS TAKEN) and last line are their own | `src/shared/opener.ts`, `Start`, `House` and `News` in `src/client/startScreen.tsx`, `houseUi` in `src/client/ui.tsx` and `startHouse` in `src/client/earthZoom.ts`, `narrate` in `src/client/sfx.ts`, `images/opening/` (the anchor is `anchor.jpg`, made by `tools/build-opener.mjs` from `promo/opening/anchor-original.jpg`), `images/ui/crt.png` (the TV's glass, `tools/ui-chrome.cjs`), `sounds/opener/` |
| The paper | The front page of The Antrom Valley Gazette: seven pages, picked by the chapter of the player's own story. They run back in time: this morning's, then five clippings from the crew's files (1974, 1957, 1947, 1897, 1851), each with that year's official explanation, then this morning's again, about the reader. Read from the opening's menu (READ THE PAPER; BACK or F puts it down) and reopened from the dock to read back issues. Full screen, lying on a farmhouse table. Its GO OUTSIDE (E or the button) does what the menu's does, and is what gets the player taken, by a beam meant for a cow: the ship's light on the table, a white-out, then the arrival on the ship: the white clears over the hatch in the middle of the deck, open and full of light, with the beam from the saucer overhead running down through it; the hatch irises shut under the player with a hiss, and the beam sets them down on it and draws back up | `src/shared/gazette.ts`, `src/client/startScreen.tsx`, `src/client/arrival.ts`, `images/gazette/`, `images/ui/bg-desk.jpg`, `images/ui/beam-glow.png` |
| Story mode | Six chapters per player, one assignment each, counted by the server with the wallet: fire a cow (the first round fed does it), catch 8, feed 8, feed a golden one, fit a ship part, earn 300 kudos. None needs the launcher. Filing one gets that player the next front page and the next tape on the radio. The player is a local who was beamed up by mistake and would rather stay, and kudos are the crew's respect: that is what they are told. The tapes say what it is (`docs/V1-DIRECTION.md`). No kudos reward | `src/shared/story.ts`, `tellStory` in `src/server/kudosServer.ts`, `src/client/story.ts`, the story strip in `src/client/ui.tsx` |
| What to do next | A tracker at the top of the screen, for every player whenever they are on the ship: what they are working towards (the open chapter; after the story the crew's daily target, then the next rank) and the next step, which is the pod unless a cow is in their hands (nobody is sent to the cargo bay). The sign in the scene stands where that step is done, and the floor lights lead there while the story is open | `src/shared/objective.ts`, `Tracker` in `src/client/ui.tsx`, the guide system in `src/client/onboarding.ts` |
| How to play | A full-screen menu with the loop in four framed steps (CATCH, FEED, UPGRADE, THE SHIP), shown to a player who has not fired a cow yet once the beam has set them down, and opened again from the dock; a coach line talks a player on the ship through the pod and, if they pick one up, a cow carried by hand | `src/shared/howToPlay.ts`, `Guide` in `src/client/startScreen.tsx`, `Coach` in `src/client/ui.tsx`, `images/howto/`, `images/ui/` |
| Tapes | A tape recorder on a bench by the door, and the tapes somebody left there: six recordings by Dale and Tammy Pruitt, the couple the ship took before the player, who were told the same story (stranded ship, a black hole to feed, kudos, a suit). The last one says what it is: there are no aliens, the crew in the suits are whoever was taken last, nobody goes home until the next ones are carrying, and the two of them are in the suits now. Built from `tools/radio-script.json` by `tools/build-radio.mjs` (two ElevenLabs voices). A tape unlocks by the player's own chapter or by cows fed by everyone, whichever comes first. A click opens the bench full screen (the cassettes, and outlines of the ones to come with what each needs); a tape that is playing has a card at the foot of the screen and one key to stop it; a new tape is offered with one key when a chapter is filed | `src/client/radio.ts`, `src/client/tapeDeck.tsx`, `src/shared/tapes.ts`, `models/tapes/`, `images/tapes/`, `src/client/radioScript.ts`, `sounds/radio/`, `src/shared/cosmos.ts` |
| Bat signals | Six UFO-community references inside the loop (GDD section 10) | `src/client/batSignals.ts`, `src/client/classification.ts`, `src/client/missingTime.ts` |

All tuning numbers for the economy are in `src/shared/crew.ts`.

## Server configuration

The World's authoritative server reads its secrets from the World env store. Nothing secret is in the
repository or in the scene bundle. Set each variable once from this folder (wallet signature required).
For local testing put the same variables in a `.env` file, which is git-ignored.

### Kudos claims: `KUDOS_CLAIMS`

A JSON array of at most two items. Without it the dock's SUITS tab shows the draw's suit alone.

```bash
npx sdk-commands storage env set KUDOS_CLAIMS --value '[{"id":"helmet","name":"Abductee Helmet","cost":500,"key":"<rewards campaign key>","urn":"urn:decentraland:matic:collections-v2:0x<collection>:<item>"}]'
```

- `id`: up to 24 letters, digits, `-` or `_`. It is what a wallet's claim is recorded under, so do not
  rename it after launch. `suit-green` and `suit-red` are drawn with their pictures (`src/shared/suits.ts`);
  any other id is a card without one.
- `name`: what the dock shows (plain ASCII, up to 28 characters).
- `cost`: kudos, a whole number from 1 to 1,000,000.
- `key`: the Rewards campaign (dispenser) key for that wearable.
- `urn`: the wearable's item URN, used to check the wallet does not already own it and to confirm delivery.
- `requires` (optional): up to three item URNs the wallet must already hold, checked with the catalyst
  before anything is spent. `needs` is the line the dock shows for it (up to 40 characters). The alien
  suits use this as a ladder: green needs blue, red needs blue and green.

The items with the ids `suit-green` and `suit-red` are also what the crew on the deck wear, and the one
`suit-green` requires is the blue one: clients are told those three item addresses (never a key) so the
crew can be dressed in them. Any other ids, and nobody walks the deck.

How a claim stays safe is described at the top of `src/server/claimServer.ts` and tested in
`tests/claims.cjs`: the kudos and the pending mark are saved in one write before the reward is requested,
the request is sent once, and an unconfirmed claim is settled by the wallet's inventory or refunded after
24 hours.

### Wearable draw: `UPGRADE_CONFIG`, `UPGRADE_REWARD_2`

```bash
npx sdk-commands storage env set UPGRADE_CONFIG --value '{"key":"<campaign key>","urn":"urn:decentraland:matic:collections-v2:0x<collection>:<item>","eventId":"<event-id>"}'
# optional second wearable in the same draw
npx sdk-commands storage env set UPGRADE_REWARD_2 --value '{"key":"<campaign key>","urn":"urn:decentraland:matic:collections-v2:0x<collection>:<item>"}'
```

## Tests

`npm test` runs every `tests/*.cjs` and `tools/test-upgrade.cjs` with plain Node; no client is needed.
`tests/lib/load.cjs` loads the real TypeScript sources with stubbed SDK modules.

| Script | What it covers |
|---|---|
| `crew.cjs` | UTC days and Monday weeks, ranks, draw tickets, the day record and streak |
| `economy.cjs` | Golden cows, calling the hole, the daily target, restart and midnight reset, and FEED THE BLACK HOLE (a round fed whole, once, within five minutes, never more than the cargo bay holds, a double press, a restart) and LAUNCH ALL COWS from the dock (the whole cargo bay, once, never another pilot's waiting round, never a cow in somebody's hands), on the real kudos server |
| `feed.cjs` | The client's side of feeding a round: the results screen in each state of it and with the story line, 120 results screens laid out on 12 screen sizes, the state functions of `game.ts` run against stubs (the shot, no camera, nothing fed, a pilot who left), the keys, the first flight for new, returning and unknown players, and the dock on 12 screen sizes: PLAY open and folded, LAUNCH ALL COWS lit, waiting and dead, its shot from the deck, the BOARD tab (the top ten or five, the pilot's row lit, unranked and below the list), the buttons along the foot inside their shares, and every label and number row inside its half |
| `claims.cjs` | Kudos claims: one spend, one send, refunds, uncertain deliveries; which three wearables the crew suits are, told to clients without a key |
| `weekly-board.cjs`, `round-timing.cjs` | Weekly reset, champion, impossible rounds refused, the standing sent to the pilot alone, a round's pay clipped by time, a fitted ship's round taken only from the wallet that fitted it |
| `standing.cjs` | The place on the results screen: its words, the week's ten with the pilot's row lit, 96 results screens laid out on 12 screen sizes |
| `ship.cjs` | Ship upgrades: the parts and prices, seeded rounds flown with each part and with all of them, the real kudos server paying rounds and selling parts (double click, failed save, full part, restart), the SHIP tab and the results strip |
| `scoreboard.cjs` | The leaderboard on the wall: three panes inside the glass, letters several times their old size, room in every column for the longest name, rank, score and count, the pod in front of the title column only, the picture the board's shape |
| `pasture.cjs` | The cow game's rules: each rule on a field set up by hand (tap, held beam, the cap, the loose grip, the combo, buffered presses, time running out, practice), then 30 seeded rounds flown by five kinds of pilot: cows stay in the field, the wide beam outscores tapping, a beginner still catches cows, the server takes every round and refuses impossible ones; the stampede; the client steps these rules and the HUD names what happened |
| `pasture-map.cjs` | The pasture as a place: nothing stands in the field or within 1.8 m of the fence, everything is on the land, this side of the hills and inside the scene; the layout's sizes are the built models' sizes; the lamps are at the things that carry them and the headlights reach the fence; the hills close into a ring that faces the field with the picture upright and running on across every join (on the client's own plane corners); the fence is on the field's edge with its gate where the painted track comes in; the scene builds the lot from the layout with no colliders and four materials; a cow's shadow is under it, its size, and stays on the grass as the cow goes up; the beam's pool is as wide as the ring and repainted only when the beam comes down or stops |
| `boundaries.cjs` | Recovery after a scene reload, pasture and dome boundaries, draw ceremony placement; the pasture hides other pilots with an area of its own (an entity that carries both an avatar area and a camera area hides nobody in the Explorer) |
| `story.cjs` | Story mode: the chapter rules, and the real kudos server walking a wallet through all six chapters twice (from rounds fed on the results screen and a part fitted, never touching the launcher; and by carrying cows), a restart, failed saves and the end |
| `start-screen.cjs` | The paper and the opening, run against the real arrival beam (the table, being taken, the beam, the briefing, standing free): copy limits, arrival for new and returning players, the chapter note and the dock strip, back issues, the ending, every page laid out on 12 screen sizes |
| `opener.cjs` | The opening: its words, that what is spoken is what is printed, stamps timed to the recordings, the start screen waiting for ENTER in silence (one button, no tagline, no second PLAY), the street, the TV, the reel and the menu in order (against a stand-in for the house), new and returning players, the skips, the narrator stopping, the menu's three buttons, the music off until the player is set down, every screen of it laid out on 12 screen sizes |
| `tv-menu.cjs` | The TV as the game's menu, with the scene set up as `src/index.ts` sets it up: the menu's words and order, W, S, A and D between its buttons and E on the one they are on, LAUNCH ALL COWS lit, waiting and dead, each page and the way back from it, the crew's clues stopping at the chapter filed last, PLAY handing over to the pod and the round handing back with its line, a toast becoming the anchor's line, the TV stepping aside for the cows' shot (`onBayFed` run against stubs), the tapes over the TV and a tape under the anchor, a chapter filed as the news, the paper and HOW TO PLAY put down onto the menu, the ending, no dock drawn at any moment, 108 screens of it laid out on 12 screen sizes, and the wiring in `game.ts`, `cargo.ts`, `radio.ts` and `index.ts`. Nothing a client does is checked: the pointer, the keys while held, the scrolling, the cuts, the hidden avatars |
| `how-to-play.cjs` | HOW TO PLAY: its four steps and the coach's four lines against the rules and controls they describe, when it is shown and how it is left, every layout on 12 screen sizes |
| `tapes.cjs` | The tapes: which are on the bench for a given story and World, the offer, 1 to play and stop, the card, the bench's screen with its keys and clicks, everything that stops a tape, TAPES on the dock (opens the same screen from anywhere on the ship, never over what the bench cannot be opened over, gold while a tape has not been played), and every drawing on 12 screen sizes |
| `objective.cjs` | The tracker: a true next step and a place for it (the pod, unless a cow is in hand) in 5,040 states across the story and after it, shown to new and returning players, giving way to rounds, cinematics and the chapter note, laid out on 12 screen sizes; the sign and lights wired to it |
| `carry-into-pod.cjs` | A cow carried into the pod: on the real server its carry clock stops for the round and restarts on landing, lapses by itself, and cannot be used to keep a cow; the cow is hidden in a round, above the dome and during the Earth zoom |
| `launcher-e.cjs` | E beside the launcher fires the cow in hand without aiming: once per press, only on the deck, within reach of the basket; picking up is unchanged |
| `hud-chrome.cjs` | The HUD's frames: the files ship, every framed box in 20 states of the HUD on 12 screen sizes has room for its corners, the round and results buttons still work |
| `crew-cast.cjs` | The crew on the deck: a line for each of the three at each point of the story (short, nobody named, nothing given away, 17 of the slips checked against the tapes), two beats that stay inside the walk barrier and clear of everything that stands on the deck, and the client run against stubs: nobody there until the server names the suits, one Tween a leg, stopping and turning for a player, the line for the chapter under the speaker's name, the guide's line or HOW TO PLAY, nothing said over a round, a cinematic or the paper |
| `suits.cjs` | The SUITS tab: the three pictures ship (160 x 320, see-through), blue, green and red in order, VOLUNTEER and LEAVE THE DRAW, the draw closed, paused or not heard from, CLAIM only for a suit in reach and never twice, a suit already owned, what the server said shown in the room of the two rows under the cards, no claims on the CREW tab, every card's words beside its picture on 12 screen sizes and the open dock on the screen down to 1024 x 600 |
| `onboarding.cjs`, `first-launch.cjs`, `tutorial-ending.cjs` | The guided first loop and its reward |
| `feeding-cinematic.cjs` | The black hole view: never mid-round, skippable, camera handed back |
| `black-hole.cjs` | The black hole's look: its three pictures fit the planes they are drawn on, the two halves of the disc always meet and, laid on the client's own plane (whose corners are not in the order the SDK's documentation gives), each is the right way round with no square ends, and at every size it stays in front of the star wall and clear of the ship's glass for everyone on the deck |
| `space-shots.cjs` | The three black hole cameras (a pass, a first delivery, a round's volley) stay on the star set (rays traced to the star wall), cows reach the hole round the ring, and every cow of a volley leaves the launcher and ends in an open hole |
| `pilot-view.cjs` | What the pilot is shown: the boarding shot stands on the deck in front of the doorway, sees the pilot through it head to foot for the whole charge and closes in without a jump, and never takes a camera something else has; looking down in a round, the saucer never hides any part of the ring on the grass (tapped or held), and is whole over the rest of the beam's reach |
| `bat-signals.cjs`, `incidents.cjs` | The six bat signals, their words, sounds and models |
| `client-room-contract.cjs` | Client message handlers match the SDK's authenticated message contract |
| `tools/test-upgrade.cjs` | The wearable draw |

These prove the rules, not the look. Sizes, placement and sound levels are only confirmed by playing the
scene in the Explorer.

## Layout

- `src/index.ts`: entry; asks the runtime whether it is the server and branches.
- `src/layout.ts`: plot constants, positions of the pod, pen, cannon, radio and boards.
- `src/shared/`: rules and message schemas used by both sides (`messages.ts`, `crew.ts`, `gameConfig.ts`,
  `cosmos.ts`, `story.ts` (the six chapters), `gazette.ts` (the paper's words), `howToPlay.ts` (the four steps, and the coach's lines), `batSignals.ts`,
  `classification.ts`, `upgrade.ts`, `suits.ts` (the three suits' pictures and rarities), `crewCast.ts` (the crew on the deck: their beats and their lines).
- `src/server/`: `kudosServer.ts` (herd, launches, black hole, day), `leaderboardServer.ts`,
  `claimServer.ts`, `upgradeServer.ts`, `rewards.ts` (ownership checks and reward requests), `names.ts`.
- `src/client/`: `game.ts` (pasture round), `cargo.ts` (pen, carrying, cannon, ring), `crew.ts` (crew
  board, claims), `crewCast.ts` (the crew in the suits, walking and talking), `radio.ts`, `onboarding.ts`, `firstLaunch.ts`, `volley.ts` (a round's cows going to the hole), `spaceShot.ts` (where a camera may stand among the stars), `feedingCinematic.ts`, `earthZoom.ts`,
  `batSignals.ts`, `plaza.ts` (ground, sky, walk barrier), `dome.ts`, `ui.tsx` (HUD and the dock),
  `startScreen.tsx` (the opening: start screen, walk, reel and menu; the paper, its back issues and ending; and HOW TO PLAY), `story.ts` (story mode: the
  chapter note and the ending),
  `music.ts` (music level and ducking), `sfx.ts`, `i18n.ts`.
- `design/gdd.md`: the game design document. `docs/V1-DIRECTION.md`: the agreed direction.
- `promo/`: thumbnail, poster and promotional images, with text-free originals. Not deployed.
- `images/scene-thumbnail.jpg`: the World's thumbnail (same as `promo/thumbnail-1280x720.jpg`).
- `images/gazette/`: the seven newspaper pictures (640 x 360; five photographs and two engravings for 1897 and 1851) and the paper texture. Deployed.
- `images/howto/`: the four HOW TO PLAY pictures (512 x 288). Deployed.
- `images/space/`: the black hole's three pictures, painted by `tools/black-hole-art.py`: the accretion
  disc, its fast inner band and the halo (the photon ring and the far side of the disc bent over the top).
  `src/client/blackHoleShape.ts` says how they are put together round the black ball.
- `images/pasture/`: the pasture's five pictures, painted by `tools/pasture-art.py`: `field.jpg` (the 44 m
  field) and `land.jpg` (the 144 m of farm round it), both 2048 square with north at the top; `horizon.png`
  (the hills, 2048 x 512, clear above the skyline, drawn twice round the ring); `shadow.png` (under a cow)
  and `pool.png` (the beam's light on the grass). Deployed.
- `models/pasture/`: the farm's eleven models (3.1 MB, about 92,000 triangles as placed), built by
  `tools/signal-models.py` from Meshy's raw ones, each with its origin on the ground and a little of its
  own colour given off so it reads at night; the house's windows, the truck's headlights and the poles'
  bulbs are lit. `models/pasture-detail.glb` is the fence (`tools/build-pasture.mjs`). Deployed.
- `images/suits/`: the three crew suits (`blue.png`, `green.png`, `red.png`: 160 x 320, see-through), cut by
  `tools/suit-art.py` from the wearables' own marketplace thumbnails. Deployed.
- `images/ui/`: the full-screen art behind the paper and HOW TO PLAY (`bg-desk.jpg`, `bg-briefing.jpg`,
  1280 x 720) and the chrome drawn by `tools/ui-chrome.cjs` that the whole HUD and both menus are framed
  with: `panel.png`, `plate.png`, `plate-gold.png`, `tile.png`, `tile-hover.png`, `button.png`,
  `button-hover.png`, `button-gold.png` and the wordmark `logo.png`. `framed()` in `src/client/ui.tsx`
  is the one place they are used from. Deployed.
- `images/opening/`: the reel's three exhibits (`field`, `truck`, `feeding`: 1280 x 720 photographs in black and white), the start screen's key art (`ship`) and the anchor, cut by `tools/build-opener.mjs` from
  `promo/gazette/field-original.jpg`, `truck-original.jpg`, `promo/opening/exhibit-c-original.jpg`, `promo/keyart-no-text.jpg` and `promo/opening/anchor-original.jpg`.
  `sounds/opener/`: the reel's five narrated lines and four effects (projector, stamp, paper, the street in the morning). Deployed.

## Tools

API keys for the paid tools are read from `koa-bots/bots/.env` outside this repository, never from here.

- `tools/glb.mjs`: tiny binary glTF writer shared by the generators. `tools/build-*.mjs`: the generated
  models (dome, plaza, pasture, radio, golden cow and others); `npm run build:models` runs the main set.
- `tools/elevenlabs.mjs`: records voice lines and sound effects from a script file. Scripts:
  `tools/signal-audio.json` (bat signals), `tools/radio-script.json`, `tools/tour-script.json`,
  `tools/incident-lines.json`, `tools/upgrade-voice.json`, `tools/opener-audio.json`.
- `tools/build-opener.mjs`: the opening's sound and pictures. Records `tools/opener-audio.json` into
  `sounds/auditions/opener-raw/` (lines already there are not recorded again), trims and levels them into
  `sounds/opener/`, and cuts `images/opening/`. Needs ffmpeg: `node tools/build-opener.mjs`
- `tools/meshy.mjs`: requests models from a job file (`tools/bat-signal-models.json`,
  `tools/pasture-models.json`). Raw results go to `tools/raw-models/`.
- `tools/signal-models.py`: headless Blender. Decimates, scales and re-exports the raw models into
  `models/signals/` and `models/pasture/`, and renders previews:
  `blender -b --python tools/signal-models.py -- build`
- `tools/pasture-layout.cjs`: prints `src/client/pastureLayout.ts` as JSON, so the three tools below work
  from the numbers the scene does.
- `tools/pasture-art.py`: paints `images/pasture/` (needs numpy and Pillow) over the grass, earth and
  crop photographs in `tools/art/ground/`, which are CC0 textures from Poly Haven. With `--preview` it
  also writes `promo/pasture/map.jpg`, the plan with every landmark's footprint: `python tools/pasture-art.py --preview`.
  Run it again after moving anything in the layout: the shadows and lamp pools are painted where things stand.
- `tools/build-pasture.mjs`: the fence and its gate, and the beam's ring.
- `tools/pasture-preview.py`: headless Blender. Stands the place up as the scene does and renders it from
  the pilot's eye in each direction (`promo/pasture/view-*.jpg`). A check of what is where, not of
  brightness: `blender -b --python tools/pasture-preview.py [-- north east ...]`
- `tools/suit-art.py`: cuts `images/suits/` (needs Pillow). It reads `KUDOS_CLAIMS` from the local `.env`,
  asks the marketplace for the thumbnail of each wearable claimed or required, and names each picture by
  the first word of the wearable's name. It prints and writes nothing from `.env`: `python tools/suit-art.py`
- `tools/black-hole-art.py`: paints `images/space/` (needs numpy and Pillow). With `--preview` it also
  renders `promo/space/black-hole-*.png`, a software mock-up of the hole as the scene assembles it:
  `python tools/black-hole-art.py --preview`
- `tools/ui-chrome.cjs`: draws the chrome into `images/ui/` with headless Edge: the frames and buttons
  (small squares the client stretches as nine slices, so the cut corners keep their shape) and the
  wordmark, set in `tools/fonts/Bangers-Regular.ttf`, and the round light of the opening: `node tools/ui-chrome.cjs [name ...]`
- `tools/gazette-preview.cjs`: writes `promo/gazette/preview.html`, the paper at every point of the story
  (each edition on arrival, a back issue, the ending), the opening (the start screen, three exhibits, the menu for a new and a returning player, the paper opened from it, being taken from in front of the TV; not the walk, which is the scene itself), four moments of being taken from the table, HOW TO PLAY, and the HUD (the dock's tabs, with the suits for a pilot in the draw and for a new one, the results with the week's board and the ship parts, a toast, the coach
  line, a round, and its results with cows to feed, firing, and fed), drawn by the real `startScreen.tsx` and `ui.tsx` as plain HTML, to read them without
  launching the client: `node tools/gazette-preview.cjs [width height [page]]`. A browser's type is not
  the client's.
- `tools/run-tests.cjs`: what `npm test` runs.

`.dclignore` keeps `tools`, `tests`, `promo`, `src`, the audition recordings and the documents out of the
deployed scene.

## Video

The dome's music video is `https://storage.googleapis.com/koa-db-media/alien-dome/enjoying-720p.mp4`
(720p30, about 90 MB, public, CORS enabled). To re-encode:

```bash
ffmpeg -i "They appear to be enjoying it - music video.mp4" -vf "scale=1280:720,fps=30" \
  -c:v libx264 -preset medium -crf 24 -g 60 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart \
  enjoying-720p.mp4
```
