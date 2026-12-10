# Abducted! promotional kit

Made 2026-12-07 for the V1 Week 2 sign-off. All images are original, generated for this World, with the
titles set in Bangers (`tools/fonts/Bangers-Regular.ttf`, Open Font License). Nothing here ships with the
scene: `promo` is in `.dclignore`.

| File | Size | Use |
|---|---|---|
| `thumbnail-1280x720.jpg` | 1280 x 720 | World thumbnail. Also copied to `images/scene-thumbnail.jpg`, which `scene.json` points at. |
| `poster-720x1280.jpg` | 720 x 1280 | Vertical: stories, shorts, phone wallpapers. |
| `promo-cannon-1280x720.jpg` | 1280 x 720 | Feature post: golden cows and calling the black hole. |
| `promo-grey-1280x720.jpg` | 1280 x 720 | Community post: the Grey at the window. The caption is lower case on purpose. |
| `keyart-no-text.jpg`, `vertical-no-text.jpg`, `cannon-no-text.jpg`, `grey-no-text.jpg` | as above | The same art without titles, for other languages or layouts. |
| `scene-thumbnail-previous.jpg` | | The thumbnail used before this revision, kept in case it is wanted back. |
| `gazette/front-page-0.png` to `front-page-6.png` | 1920 x 1080 | The seven front pages as a player meets them on arrival, one per chapter of the story, each with that chapter's assignment in the corner. They run back in time: this morning, 1974, 1957, 1947, 1897, 1851, then this morning again. Drawn in a browser from the scene's own code (`tools/gazette-preview.cjs`), so the type differs slightly from the client. Good as a seven-post serial. |
| `gazette/back-issue.png`, `gazette/ending.png` | 1920 x 1080 | The paper opened from the dock on an earlier edition, and the last edition with its MISSING notice. The ending is a spoiler: post it last, if at all. |
| `gazette/phone-wide-2.png`, `gazette/phone-tall-4.png`, `gazette/phone-wide-back-issue.png`, `gazette/phone-tall-ending.png` | | The short page on a phone, both ways up. |
| `gazette/*-original.jpg` | 1280 x 720 | The newspaper pictures before they were cut down for the scene: five photographs and two engravings (`airship`, 1897; `pasture`, 1851). `phone-original.jpg` and `house-original.jpg` are from the story before 2026-12-08 and are no longer used. |
| `opening/start-screen.png`, `opener-1.png` to `opener-3.png`, `menu.png`, `menu-returning.png`, `menu-paper.png`, `menu-taken.png` | 1920 x 1080 | Mock-ups of the opening: the start screen, the reel's three exhibits with their stamps, on the morning news beside its anchor, the menu (the same broadcast, with the exhibits over his shoulder) for a new and a returning player, the paper opened from the menu, and going outside from in front of the TV ("That is not a cow."). `start-screen-phone.png`, `menu-phone.png` and `opener-2-phone.png` (390 x 844) and `start-screen-phone-wide.png`, `menu-phone-wide.png` and `opener-3-phone-wide.png` (844 x 390) are the same on a phone. Drawn in a browser from the scene's own code; the TV's snow behind the ship's light is a stand-in, the ticker under the anchor (LATEST: the front page, a line at a time) moves in the game and is still here, and the walk up to the house, which is the scene itself, is not among them. The client has not been seen doing any of it yet. `exhibit-c-original.jpg` is the third exhibit's photograph as it was generated (`tools/build-opener.mjs` cuts it to `images/opening/feeding.jpg`, in grey). `anchor-original.jpg` is the anchor's picture as it was generated; `tools/build-opener.mjs` crops it to `images/opening/anchor.jpg`. |
| `opening/taken-1.png` to `taken-4.png` | 1920 x 1080 | Mock-ups of the moment the paper is answered: the ship's light on the kitchen table, the table falling away, the white-out. Drawn in a browser from the scene's own code; the client has not been seen doing it yet. |
| `howto/how-to-play.png`, `howto/how-to-play-phone.png`, `howto/how-to-play-phone-wide.png` | 1920 x 1080, 390 x 844, 844 x 390 | The HOW TO PLAY screen, drawn in a browser from the scene's own code. Usable as an explainer post. |
| `howto/*-original.jpg` | | The four step pictures (go up, catch, carry, fire) as generated, before they were cut down for the scene. |
| `space/black-hole-feeding.png`, `space/black-hole-close.png`, `space/black-hole-deck.png`, `space/black-hole-grown.png` | 1280 x 720 | Mock-ups of the black hole: the feeding view, close up, from the deck, and once it has grown. Rendered by `tools/black-hole-art.py --preview` from the scene's own pictures and measurements. They are not screenshots of the game. |
| `ui/hud-dock.png`, `ui/hud-round.png`, `ui/hud-results.png`, `ui/hud-toast.png`, `ui/hud-phone.png` | 1920 x 1080, 390 x 844 | Mock-ups of the HUD (the dock with the tracker at the top of the screen, a round, its results, a toast and the pick up prompt, and a phone with the dock folded), drawn in a browser from the scene's own code over the deck art below. They are not screenshots of the game: use them to judge the look, not as posts. |
| `ui/bg-desk-original.jpg`, `ui/bg-briefing-original.jpg` | | The full-screen art behind the paper (a farmhouse table at night) and behind HOW TO PLAY (the ship's deck, the black hole through the windows) as generated, before they were darkened and cut down. Text-free, usable as post backgrounds. |

## Listing text

**Title.** Abducted! - They appear to be enjoying it

**Description (in `scene.json`).** Board the mothership, beam up cows and fire them into a black hole the
whole crew feeds: you went out to look at the light, the ship took you for a cow, and you would rather
stay. Follow a six-chapter story through 175 years of the valley paper and the tapes the last couple left by the ship's door, catch
golden cows, hit the daily target together, and climb the crew ranks and the weekly board.

**One line.** Beam cows. Feed the black hole. They appear to be enjoying it.

## Post copy

1. Launch. "The ship needs cows. The black hole needs feeding. Board at abducted.dcl.eth."
2. Golden cows. "Twice a round one cow turns gold. Catch it in time and it pays five times over."
3. Crew. "Thirty cows a day, fed by everyone aboard. Hit the target and every feeder is paid."
4. Call it in. "Ring full of cows? Spend 50 kudos, call the black hole early, and the whole crew gets double."
5. The Grey. "ayy lmao"
6. The Gazette, one front page per post. "CATTLE VANISH FROM SOUTH FIELD. County office: weather balloon. Read the late edition at abducted.dcl.eth."
7. Story mode. "The county office says to stay indoors. Go outside. Six chapters, six tapes from the couple who went before you, and one newspaper that has been printing the same story since 1851. abducted.dcl.eth"
8. The Gazette through the years, one front page per post. "APRIL 1897. AIRSHIP TAKES HEIFER FROM PASTURE. County clerk: the planet Venus."
