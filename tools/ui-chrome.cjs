// Draws the UI chrome for the HUD and the full-screen menus (images/ui/*.png) from the SVG below, with a
// headless browser, so the frames stay crisp and can be redrawn:
//
//   node tools/ui-chrome.cjs              every picture
//   node tools/ui-chrome.cjs beam-glow    only the ones named
//
// Every frame is a small square the client stretches as nine slices, a third each side, so its cut
// corners keep their shape at any size. A box has to be at least two corners wide and high.
//
//   panel.png         96 px (32 px corners)  the big frames: the dock, the round's results, HOW TO PLAY's cards
//   plate.png         48 px (16 px corners)  what is said on screen: toasts, the coach, the round's readouts
//   plate-gold.png    48 px                  the same edged in gold: a chapter filed, a golden cow on the field
//   plate-tape.png    48 px                  what the tapes say (client/tapeDeck.tsx): round cornered and edged the colour of masking
//                                            tape, so it reads as the recorder's and not the ship's; plate-tape-gold.png for a new tape
//   tile.png          36 px (12 px corners)  a box inside a panel, and a plain button; tile-hover.png under the pointer
//   button.png        36 px                  the main button; button-hover.png under the pointer
//   button-gold.png   36 px                  the dock's story strip when there is a new edition to read
//   logo.png          512 x 128              the ABDUCTED! wordmark, set in Bangers (tools/fonts, Open Font License)
//   beam-glow.png     256 px                 a soft round light, white: the ship's beam finding the kitchen table (startScreen.tsx tints it)
//   crt.png           640 x 360              the TV's glass over the morning news (startScreen.tsx, the menu): faint scan lines and dark corners, stretched over the picture
//
// The pictures and backgrounds beside them in images/ui and images/howto are generated art, not drawn here.
// Needs Microsoft Edge or Chrome; set BROWSER to its path if it is not where this looks.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')

const browser = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => p && fs.existsSync(p))
if (!browser) throw new Error('no browser found: set BROWSER to the path of Edge or Chrome')
const out = path.resolve('images/ui')
fs.mkdirSync(out, { recursive: true })
const font = 'file:///' + path.resolve('tools/fonts/Bangers-Regular.ttf').replace(/\\/g, '/')

/** A box with the top left and bottom right corners cut off by `cut`, inset by `inset`. */
const cutBox = (w, h, cut, inset) => `M${cut + inset} ${inset} H${w - inset} V${h - cut - inset} L${w - cut - inset} ${h - inset} H${inset} V${cut + inset} Z`

const fade = (top, bottom, opacity = 1) => `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${bottom}" stop-opacity="${opacity}"/></linearGradient></defs>`

// Whatever is not a straight edge stays inside the corner third, so stretching the middle never smears it.
const button = (top, bottom) => `
  ${fade(top, bottom)}
  <path d="${cutBox(36, 36, 8, 0.5)}" fill="url(#g)"/>
  <path d="M1.5 11.5 V9 L9 1.5 H34.5" fill="none" stroke="#ffffff" stroke-opacity=".7" stroke-width="1.5"/>
  <path d="M34.5 24.5 V27 L27 34.5 H1.5" fill="none" stroke="#0b141d" stroke-opacity=".35" stroke-width="1.5"/>`

const tile = (top, bottom, edge) => `
  ${fade(top, bottom)}
  <path d="${cutBox(36, 36, 6, 0.5)}" fill="url(#g)" stroke="#88ffd0" stroke-opacity="${edge}" stroke-width="1"/>`

const plate = (edge) => `
  ${fade('#18243f', '#080d1b', 0.94)}
  <path d="${cutBox(48, 48, 8, 1)}" fill="url(#g)" stroke="${edge}" stroke-opacity=".5" stroke-width="1.5"/>
  <path d="M1 14.5 V9 L9 1 H14.5" fill="none" stroke="${edge}" stroke-width="2"/>
  <path d="M47 33.5 V39 L39 47 H33.5" fill="none" stroke="${edge}" stroke-width="2"/>`

// The recorder's own box: nothing of it is straight outside the corner third either.
const tapePlate = (edge, strength) => `
  <rect x="1.5" y="1.5" width="45" height="45" rx="8" fill="#15110d" fill-opacity=".94" stroke="${edge}" stroke-opacity="${strength}" stroke-width="2"/>`

const ART = {
  panel: { w: 96, h: 96, svg: `
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18243f" stop-opacity=".93"/><stop offset="1" stop-color="#080d1b" stop-opacity=".95"/></linearGradient></defs>
  <path d="${cutBox(96, 96, 14, 1.5)}" fill="url(#g)" stroke="#88ffd0" stroke-opacity=".45" stroke-width="1.5"/>
  <path d="M1.5 30 V15.5 L15.5 1.5 H30" fill="none" stroke="#88ffd0" stroke-width="3"/>
  <path d="M94.5 66 V80.5 L80.5 94.5 H66" fill="none" stroke="#88ffd0" stroke-width="3"/>` },
  plate: { w: 48, h: 48, svg: plate('#88ffd0') },
  'plate-gold': { w: 48, h: 48, svg: plate('#f1cb82') },
  'plate-tape': { w: 48, h: 48, svg: tapePlate('#e9d9a8', 0.6) },
  'plate-tape-gold': { w: 48, h: 48, svg: tapePlate('#f1cb82', 1) },
  tile: { w: 36, h: 36, svg: tile('#22333e', '#1a2730', 0.2) },
  'tile-hover': { w: 36, h: 36, svg: tile('#34505c', '#2a414c', 0.6) },
  button: { w: 36, h: 36, svg: button('#b4ffe4', '#62e2b4') },
  'button-hover': { w: 36, h: 36, svg: button('#ffffff', '#c9ffec') },
  'button-gold': { w: 36, h: 36, svg: button('#ffe6b0', '#e6b658') },
  'beam-glow': { w: 256, h: 256, svg: `
  <defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="#fff" stop-opacity=".9"/><stop offset=".45" stop-color="#fff" stop-opacity=".42"/><stop offset=".75" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
  <rect width="256" height="256" fill="url(#g)"/>` },
  crt: { w: 640, h: 360, svg: `
  <defs>
    <radialGradient id="g" cx="50%" cy="50%" r="72%"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
    <pattern id="lines" width="640" height="2" patternUnits="userSpaceOnUse"><rect width="640" height="1" fill="#000" fill-opacity=".13"/></pattern>
  </defs>
  <rect width="640" height="360" fill="url(#lines)"/>
  <rect width="640" height="360" fill="url(#g)"/>` },
  logo: { w: 512, h: 128, svg: `
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#b4ffe4"/><stop offset="1" stop-color="#4fd9a6"/></linearGradient>
    <filter id="glow" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="5" result="b"/><feFlood flood-color="#5dffc0" flood-opacity=".55"/><feComposite in2="b" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <g transform="translate(256 91) rotate(-3) skewX(-8)" filter="url(#glow)" font-family="Bangers" font-size="84" text-anchor="middle" letter-spacing="3">
    <text x="3" y="5" fill="#12072b" stroke="#12072b" stroke-width="9" stroke-linejoin="round">ABDUCTED!</text>
    <text fill="url(#g)" stroke="#1d0c44" stroke-width="7" stroke-linejoin="round" paint-order="stroke fill">ABDUCTED!</text>
  </g>` }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-chrome-'))
const wanted = process.argv.slice(2)
for (const name of wanted) if (!ART[name]) throw new Error(`no picture "${name}": ${Object.keys(ART).join(', ')}`)
for (const [name, art] of Object.entries(ART)) {
  if (wanted.length && !wanted.includes(name)) continue
  const html = path.join(work, name + '.html'), png = path.join(out, name + '.png')
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:Bangers;src:url('${font}')}html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${art.w}" height="${art.h}" viewBox="0 0 ${art.w} ${art.h}">${art.svg}</svg>`)
  // --virtual-time-budget lets the font load before the picture is taken
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', '--virtual-time-budget=2000', `--window-size=${art.w},${art.h}`, `--screenshot=${png}`, 'file:///' + html.replace(/\\/g, '/')], { stdio: 'ignore' })
  console.log(`${name}.png  ${art.w}x${art.h}  ${fs.statSync(png).size} bytes`)
}
fs.rmSync(work, { recursive: true, force: true })
