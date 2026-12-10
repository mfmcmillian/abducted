// Writes an HTML mock of the paper for every point of the story, so the pages can be looked at
// (and screenshotted for posts) without launching the client:
//
//   node tools/gazette-preview.cjs                 -> promo/gazette/preview.html, a 1280x720 screen per page
//   node tools/gazette-preview.cjs 844 390         -> the same at another screen size
//   node tools/gazette-preview.cjs 1920 1080 ending -> only the page with that id, for a screenshot
//
// The pages: edition-0 .. edition-6 (arriving with that many chapters filed), back-issue (leafing
// back from the dock), ending (the last edition, opened by the last chapter), the opening (opener-start,
// the start screen; opener-1 to opener-3, the reel's three exhibits just after the stamp has come down;
// (on the morning news, beside its anchor); opener-menu and opener-menu-again, the menu (the same broadcast,
// the exhibits now over his shoulder) for a new and a returning player;
// opener-paper, the paper opened from it; opener-taken, going outside from in front of the TV. The
// walk up to the house is the scene itself and cannot be drawn here, and the TV's snow behind the
// menu is a stand-in), taken-1 to taken-4 (the
// paper answered: the ship's light on the kitchen table, the table falling away, the white-out),
// how-to-play (the sheet a new player gets when the beam has set them down), and the HUD behind it: coach (a new player's current
// step), filed (a chapter has just been filed), dock, crew, board, ship, suits and suits-new (the dock's
// tabs, with the tracker at the top of the screen), folded (the dock folded away), toast (with
// the pick up prompt), round, practice and the results (the cow game: results with cows to feed, results-firing
// while the server answers, results-fed with both payments and a chapter filed, results-low for a pilot
// further down the board), and the tapes by the door: tape-offer (a new
// tape, offered), tape-card (one playing, with a toast and the pick up prompt over it), tape-blank (the
// one with nothing written on it), tapes (the bench, a new tape picked) and tapes-missing (one that is
// not there yet). The HUD pages are drawn over a picture standing in for the scene (promo/ui/bg-briefing-original.jpg).
//
// It runs the real src/client/startScreen.tsx against stubs (tests/lib/gazette-scene.cjs) and turns
// the UI tree into flexbox divs. A browser's serif font is not the client's, so this shows the
// layout and the copy, not the exact line breaks.
const fs = require('fs'), path = require('path')
const { scene, busy, week, find, labels, button } = require('../tests/lib/gazette-scene.cjs')
const { sandbox } = require('../tests/lib/load.cjs')
const { CHAPTERS } = sandbox().load('src/shared/story.ts')

const w = Number(process.argv[2]) || 1280, h = Number(process.argv[3]) || 720, only = process.argv[4]
const out = only ? `promo/gazette/preview-${only}.html` : 'promo/gazette/preview.html'

const css = (c) => (!c ? '' : c.hex ? '#' + c.hex.replace('#', '').slice(0, 6) : `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${c.a ?? 1})`)
const px = (v) => (typeof v === 'number' ? v + 'px' : v)
const sides = (name, v) => (v === undefined ? [] : typeof v === 'object' ? Object.entries(v).map(([side, n]) => `${name}-${side}:${px(n)}`) : [`${name}:${px(v)}`])
const escape = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')
const ALIGN = { top: 'flex-start', middle: 'center', bottom: 'flex-end', left: 'left', center: 'center', right: 'right' }

/** Where a stretched picture sits in its box: all of it, or the part its `uvs` (bottom left, top left, top right, bottom right) name. */
function place(uvs) {
  if (!uvs) return 'center/100% 100%'
  const wide = uvs[4] - uvs[0], high = uvs[3] - uvs[1]
  const x = wide < 1 ? uvs[0] / (1 - wide) : 0.5, y = high < 1 ? (1 - uvs[3]) / (1 - high) : 0.5
  return `${(x * 100).toFixed(3)}% ${(y * 100).toFixed(3)}%/${(100 / wide).toFixed(3)}% ${(100 / high).toFixed(3)}%`
}

function html(node) {
  const tr = node.props.uiTransform || {}, bg = node.props.uiBackground
  const style = ['box-sizing:border-box', 'display:flex', `flex-direction:${tr.flexDirection || 'row'}`, `flex-shrink:${tr.flexShrink ?? 1}`]
  if (tr.width !== undefined) style.push(`width:${px(tr.width)}`)
  if (tr.height !== undefined) style.push(`height:${px(tr.height)}`)
  if (tr.flexGrow) style.push(`flex-grow:${tr.flexGrow}`)
  if (tr.justifyContent) style.push(`justify-content:${tr.justifyContent}`)
  if (tr.alignItems) style.push(`align-items:${tr.alignItems}`)
  if (tr.opacity !== undefined) style.push(`opacity:${tr.opacity}`)
  if (tr.overflow === 'hidden') style.push('overflow:hidden')
  if (node.props.textWrap === 'nowrap') style.push('white-space:pre')
  if (tr.positionType === 'absolute') style.push('position:absolute', ...sides('', tr.position).map((s) => s.replace(/^-/, '')))
  style.push(...sides('padding', tr.padding), ...sides('margin', tr.margin))
  if (tr.borderWidth) style.push(`border:${px(tr.borderWidth)} solid ${css(tr.borderColor)}`)
  if (tr.borderRadius !== undefined) style.push(`border-radius:${px(tr.borderRadius)}`)
  const url = bg?.texture && path.relative(path.dirname(out), bg.texture.src).replace(/\\/g, '/')
  // nine slices: the corners are drawn at the texture's own size, as the client does
  if (url && bg.textureMode === 'nine-slices') style.push(`border-image:url(${url}) ${(bg.textureSlices.top * 100).toFixed(2)}% fill / ${Math.round(fs.readFileSync(bg.texture.src).readUInt32BE(16) * bg.textureSlices.left)}px stretch`)
  // the beam's light is a white sprite the scene tints: a browser cannot tint a picture, so it is drawn as the same gradient
  else if (url && url.endsWith('beam-glow.png')) { const c = bg.color, a = (n) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${(c.a * n).toFixed(3)})`; style.push(`background:radial-gradient(closest-side,${a(1)} 0,${a(0.9)} 18%,${a(0.42)} 45%,${a(0.12)} 75%,${a(0)} 100%)`) }
  // a picture drawn in a grey is that much darker, and stays see-through where it was
  else if (url && bg.color && bg.color.r !== undefined && bg.color.r < 0.999 && bg.color.r === bg.color.g && bg.color.g === bg.color.b && /\.png$/.test(url)) style.push(`background:url(${url}) ${place(bg.uvs)}`, `filter:brightness(${bg.color.r})`, ...(bg.color.a < 1 ? [`opacity:${bg.color.a}`] : []))
  // a picture drawn in a colour is multiplied by it
  else if (url) style.push(`background:url(${url}) ${place(bg.uvs)}${bg.color && bg.color.r !== undefined && bg.color.r + bg.color.g + bg.color.b < 2.999 ? `,${css({ ...bg.color, a: 1 })};background-blend-mode:multiply` : ''}`, ...(bg.color && bg.color.a < 1 ? [`opacity:${bg.color.a}`] : []))
  else if (bg?.color) style.push(`background:${css(bg.color)}`)
  if (node.type === 'Label') {
    const [v, hz] = (node.props.textAlign || 'middle-center').split('-')
    style.push(`font-size:${node.props.fontSize}px`, `font-family:${node.props.font === 'serif' ? 'Georgia, serif' : 'Arial, sans-serif'}`, `color:${css(node.props.color)}`, `align-items:${ALIGN[v]}`, `justify-content:${hz === 'left' ? 'flex-start' : hz === 'right' ? 'flex-end' : 'center'}`, `text-align:${ALIGN[hz]}`)
    return `<div style="${style.join(';')}"><span>${escape(node.props.value).replace(/&lt;(\/?[bi])>/g, '<$1>')}</span></div>`
  }
  return `<div style="${style.join(';')}">${node.children.filter((c) => c && c.type).map(html).join('')}</div>`
}

/** A player part of the way through chapter `chapter + 1`, in a World that has fed the hole for a while. */
function player(chapter) {
  const s = scene({ w, h })
  s.player.name = 'Night Shift Ned'
  s.ui.kudosHud.mass = [0, 14, 61, 148, 412, 1260, 3875][chapter]
  s.story(chapter, chapter < CHAPTERS.length ? Math.floor(CHAPTERS[chapter].need * 0.4) : 0)
  return s
}
const PAGES = {}
for (let chapter = 0; chapter <= CHAPTERS.length; chapter++) {
  PAGES['edition-' + chapter] = () => {
    const s = player(chapter)
    s.tick(1)
    return s.page()
  }
}
PAGES['back-issue'] = () => {
  const s = player(3)
  s.arrive()
  s.open()
  s.tick(1)
  const earlier = find(s.page(), (n) => 'onMouseDown' in n.props && labels(n).includes('EARLIER'))[0]
  earlier.props.onMouseDown()
  return s.page()
}
PAGES.ending = () => {
  const s = player(5)
  s.arrive()
  s.story(6, 0)
  s.tick(11); s.tick(0.1); s.tick(1)
  return s.page()
}
// the opening: PLAY has been pressed and the house (a stand-in: the walk is the scene itself) has the camera
const { OPENER } = sandbox().load('src/shared/opener.ts')
const run = (s, seconds) => { for (let t = 0; t < seconds - 1e-6; t += 0.05) s.tick(0.05) }
function opening(chapter = 0) {
  const s = scene({ w, h }, { opener: true })
  s.player.name = 'Night Shift Ned'
  s.ui.kudosHud.mass = [0, 14, 61, 148, 412, 1260, 3875][chapter]
  s.ui.houseUi.start = (onTv) => { s.onTv = onTv; return true }
  s.story(chapter, chapter < CHAPTERS.length ? Math.floor(CHAPTERS[chapter].need * 0.4) : 0)
  s.tick(0.6)
  return s
}
/** ...and the walk skipped, so the menu is up */
function atMenu(chapter) {
  const s = opening(chapter)
  s.press('E'); s.tick(1); s.tick(0.6); s.press('F'); s.tick(0.6)
  return s
}
PAGES['opener-start'] = () => opening().page()
// each exhibit a moment after its stamp
OPENER.shots.forEach((shot, i) => {
  PAGES['opener-' + (i + 1)] = () => {
    const s = opening()
    s.press('E'); s.tick(1); s.onTv()
    run(s, OPENER.shots.slice(0, i).reduce((sum, before) => sum + before.seconds, 0) + shot.stampAt + 0.4)
    return s.page()
  }
})
PAGES['opener-menu'] = () => atMenu(0).page()
PAGES['opener-menu-again'] = () => atMenu(3).page()
PAGES['opener-paper'] = () => {
  const s = atMenu(0)
  button(s.page(), OPENER.menu.paper).props.onMouseDown(); s.tick(1)
  return s.page()
}
PAGES['opener-taken'] = () => {
  const s = atMenu(0)
  s.press('E'); s.tick(1.1)
  return s.page()
}
// what stands in for the TV's snow behind the menu
const SNOW = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='480' height='270'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\") center/cover"
const BEHIND = { 'opener-menu': SNOW, 'opener-menu-again': SNOW, 'opener-taken': SNOW }
// the paper answered: four moments of being taken, from the light finding the table to the white-out
;[0.45, 1.1, 1.6, 2.05].forEach((at, i) => {
  PAGES['taken-' + (i + 1)] = () => {
    const s = player(0)
    s.tick(1); s.press('E'); s.tick(at)
    return s.page()
  }
})
// what a new player is shown when the beam has set them down, and the line that then stays with them
PAGES['how-to-play'] = () => {
  const s = player(0)
  s.answer()
  s.until(() => s.ui.startUi.open, 8, 'HOW TO PLAY')
  s.tick(1)
  return s.page()
}
PAGES.coach = () => {
  const s = player(0)
  s.arrive()
  s.ui.guideHud.step = 1
  s.tick(1)
  return s.everything()
}
// the rest of the screen when a chapter has just been filed: the note at the top, the story strip on the dock
PAGES.filed = () => {
  const s = player(1)
  s.arrive()
  s.story(2, 0)
  s.tick(1)
  return s.everything()
}
/** On the deck, the note from arriving gone, the dock full of a busy evening's numbers. */
function aboard(chapter = 2) {
  const s = player(chapter)
  s.arrive()
  s.tick(12)
  busy(s)
  return s
}
PAGES.dock = () => aboard().everything()
// the dock folded away, as on a phone: the tracker sits under it
PAGES.folded = () => {
  const s = aboard()
  button(s.everything(), '−').props.onMouseDown()
  return s.everything()
}
PAGES.crew = () => {
  const s = aboard()
  button(s.everything(), 'CREW').props.onMouseDown()
  return s.everything()
}
// the week's board on the dock, for a pilot below the ten
PAGES.board = () => {
  const s = aboard()
  week(s, 14)
  button(s.everything(), 'BOARD').props.onMouseDown()
  return s.everything()
}
PAGES.ship = () => {
  const s = aboard()
  s.ui.kudosHud.ship = [1, 3, 0, 2]
  button(s.everything(), 'SHIP').props.onMouseDown()
  return s.everything()
}
// the crew suits: a pilot who can claim the green one, in the draw for the blue
PAGES.suits = () => {
  const s = aboard()
  s.ui.upgradeHud.entered = true
  button(s.everything(), 'SUITS').props.onMouseDown()
  return s.everything()
}
// and a new pilot, at the prices the suits go for, with the draw not running
PAGES['suits-new'] = () => {
  const s = aboard()
  Object.assign(s.ui.kudosHud, { kudos: 66, earned: 66 })
  s.ui.kudosHud.claims.forEach((c) => { c.cost *= 10 })
  Object.assign(s.ui.upgradeHud, { active: false, roster: [], lastWinner: '', lastWinnerName: '' })
  button(s.everything(), 'SUITS').props.onMouseDown()
  return s.everything()
}
PAGES.toast = () => {
  const s = aboard()
  s.ui.pickupHud.text = 'E'
  s.ui.pickupHud.rare = true
  s.ui.toast('Golden cow in the cargo bay. It pays five times over.', 7)
  return s.everything()
}
PAGES.round = () => {
  const s = aboard()
  Object.assign(s.ui.hud, { mode: 'playing', score: 1840, cows: 14, golden: 1, goldenLeft: 12, combo: 1.5, secondsLeft: 96 })
  return s.everything()
}
PAGES.herd = () => {
  const s = aboard()
  Object.assign(s.ui.hud, { mode: 'playing', score: 5200, cows: 31, golden: 1, combo: 2, secondsLeft: 19, stampede: 19, beam: 'widening', beamBar: 0.7 })
  Object.assign(s.ui.hud.callout, { title: 'QUAD', points: 2000, gold: false, lost: false, left: 1.5 })
  return s.everything()
}
PAGES.practice = () => {
  const s = aboard()
  Object.assign(s.ui.hud, { mode: 'practice', practiceHint: 'Look at the cow and drop the beam on it.' })
  return s.everything()
}
/** The results of a round: the feeding in `state`, the story at `from` when the round ended and at `chapter` now. */
function finished(state, from, chapter, n, more = {}) {
  const s = aboard()
  s.story(from, 0); s.tick(12)
  s.ui.kudosHud.ship = [1, 3, 0, 2]
  s.ui.kudosHud.kudos = 340
  week(s, 4)
  s.ui.hud.storyFrom = from
  const line = state === 'sending' ? 'Firing them at the black hole...' : state === 'done' ? 'The black hole ate 104 cows.' : '104 cows aboard. Feed them to the black hole for more kudos.\n2 golden: each pays 5x kudos.'
  Object.assign(s.ui.hud, { mode: 'results', results: { score: 47850, cows: 104, golden: 2, attempts: 38, successes: 36, bestDrop: 6, best: 47850, isBest: true, paid: 104, saved: line, ...more } })
  Object.assign(s.ui.hud.feed, { state, cows: state === 'done' ? 104 : 0, golden: state === 'done' ? 2 : 0, kudos: state === 'done' ? 112 : 0 })
  s.story(chapter, n)
  return s
}
// a round just over, its cows waiting for the button
PAGES.results = () => finished('ready', 2, 2, 3).everything()
PAGES['results-firing'] = () => finished('sending', 2, 2, 3).everything()
// fed: both payments, the chapter it filed, and PLAY AGAIN
PAGES['results-fed'] = () => finished('done', 2, 3, 0).everything()
// the same screen for a pilot further down than tenth, with nothing to spend and nothing caught worth a chapter
PAGES['results-low'] = () => {
  const s = finished('done', 5, 5, 122)
  s.ui.kudosHud.kudos = 61
  week(s, 14)
  Object.assign(s.ui.hud.results, { score: 9800, cows: 61, golden: 0, attempts: 44, successes: 39, bestDrop: 4, best: 12200, isBest: false, paid: 61, saved: 'The black hole ate 61 cows.' })
  Object.assign(s.ui.hud.feed, { cows: 61, golden: 0, kudos: 61 })
  return s.everything()
}
// the tapes by the door (src/client/radio.ts, src/client/tapeDeck.tsx)
PAGES['tape-offer'] = () => {
  const s = aboard()
  s.story(3, 0); s.tick(11); s.tick(0.2)
  return s.everything()
}
/** ...and 1 pressed: the tape runs until somebody is `into` seconds into their `line`th line */
function listening(line, into = 0.4) {
  const s = aboard()
  s.story(3, 0); s.tick(11); s.tick(0.2)
  s.press('1')
  const tape = s.deck.tapeUi.tapes[s.deck.tapeUi.playing]
  run(s, tape.cues[line].at + 0.6 + into)
  return s
}
PAGES['tape-card'] = () => {
  const s = listening(1)
  s.ui.pickupHud.text = 'E'
  s.ui.toast('+10 kudos. The black hole took your cow.', 7)
  return s.everything()
}
PAGES['tape-blank'] = () => {
  const s = aboard()
  s.deck.tapeUi.onUse(6)
  run(s, 0.6 + 6.2)
  return s.everything()
}
/** the bench: three chapters filed, the second tape in the recorder, the fourth just turned up, two still to come */
function bench(pick) {
  const s = aboard()
  s.ui.kudosHud.mass = 118
  s.story(3, 0); s.tick(11); s.tick(0.2)
  s.deck.tapeUi.onUse(1)
  run(s, 3)
  s.press('click'); s.tick(0.4)
  s.deck.tapeUi.pick = pick
  return s
}
PAGES.tapes = () => bench(3).everything()
PAGES['tapes-missing'] = () => bench(4).everything()
if (only && !PAGES[only]) throw new Error(`no page "${only}": ${Object.keys(PAGES).join(', ')}`)
const screens = Object.keys(PAGES).filter((id) => !only || id === only).map((id) => `<div class="screen" id="${id}">${html(PAGES[id]())}</div>`)
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>The Antrom Valley Gazette: preview</title>
<style>body{margin:0;background:#000}${Object.entries(BEHIND).map(([id, back]) => `#${id}{background:${back} !important}`).join('')}.screen{background:url(../ui/bg-briefing-original.jpg) center/cover;position:relative;width:${w}px;height:${h}px;overflow:hidden;margin:0 0 24px}.screen *{position:relative}</style>
${screens.join('\n')}
`)
console.log(`wrote ${out}: ${screens.length} page${screens.length === 1 ? '' : 's'} at ${w}x${h}`)
