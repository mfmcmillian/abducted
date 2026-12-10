// Draws the pictures the tape screens are made of (src/client/tapeDeck.tsx) into images/tapes/, from
// the SVG below, with a headless browser:
//
//   node tools/tape-art.cjs              every picture
//   node tools/tape-art.cjs tape-3 bench  only the ones named
//
//   tape-1.png .. tape-6.png  480 x 304   a cassette with what is written on its strip of masking tape: the
//                                          number and name of the tape, read from src/client/radioScript.ts,
//                                          so run this again after tools/build-radio.mjs changes a title
//   tape-blank.png            480 x 304   the one with nothing written on it (the cargo check, client/missingTime.ts)
//   gap-2.png .. gap-6.png    480 x 304   where a tape the player does not have yet would lie: its outline and number
//   reel-1.png .. reel-3.png  64 px       a turning reel, three frames
//   bench.jpg                 1280 x 720  the top of the workbench, from above: behind the tapes
//
// The box the tape screens say things in is images/ui/plate-tape.png (tools/ui-chrome.cjs).
// The handwriting is Ink Free, which comes with Windows. Needs Microsoft Edge or Chrome (set BROWSER to its
// path if it is not where this looks) and, for bench.jpg, ffmpeg on PATH.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')

const browser = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => p && fs.existsSync(p))
if (!browser) throw new Error('no browser found: set BROWSER to the path of Edge or Chrome')
const out = path.resolve('images/tapes')
fs.mkdirSync(out, { recursive: true })

const titles = [...fs.readFileSync('src/client/radioScript.ts', 'utf8').matchAll(/"title": "([^"]+)"/g)].map((m) => m[1])
if (titles.length !== 6) throw new Error(`expected six tapes in src/client/radioScript.ts, found ${titles.length}`)
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

const W = 480, H = 304
const TAPE = '#e9d9a8'

/** A number from 0 to 1 that is always the same for the same `n`: each cassette is a little different, and the same every time it is drawn. */
const chance = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

/** A strip of masking tape torn off by hand: straight sides, ragged ends. */
function strip(x, y, w, h, seed) {
  const teeth = 7, left = [], right = []
  for (let i = 0; i <= teeth; i++) {
    left.push(`${(x + chance(seed + i) * 7).toFixed(1)} ${(y + h - (h * i) / teeth).toFixed(1)}`)
    right.push(`${(x + w - chance(seed + 40 + i) * 7).toFixed(1)} ${(y + (h * i) / teeth).toFixed(1)}`)
  }
  return `M${right.join(' L')} L${left.join(' L')} Z`
}

/** One reel hole: the hub with its six teeth, and behind it as much tape as is wound on that side. */
const hub = (x, y, wound, turn) => `
  <circle cx="${x}" cy="${y}" r="${wound}" fill="#3a271c"/>
  <circle cx="${x}" cy="${y}" r="${wound}" fill="none" stroke="#5a4030" stroke-width="1" stroke-dasharray="2 5" opacity=".5"/>
  <circle cx="${x}" cy="${y}" r="25" fill="#f4efe2" stroke="#8f8672" stroke-width="1.5"/>
  <circle cx="${x}" cy="${y}" r="15" fill="#191715"/>
  <g transform="rotate(${turn} ${x} ${y})" fill="#f4efe2">${[0, 60, 120, 180, 240, 300].map((a) => `<rect x="${x - 2.5}" y="${y - 16}" width="5" height="7" rx="1" transform="rotate(${a} ${x} ${y})"/>`).join('')}</g>`

const screw = (x, y, turn) => `<circle cx="${x}" cy="${y}" r="6" fill="#aaa18b" stroke="#6f6857" stroke-width="1"/><path d="M${x - 4} ${y} H${x + 4} M${x} ${y - 4} V${y + 4}" stroke="#575142" stroke-width="1.4" transform="rotate(${turn} ${x} ${y})"/>`

/** A cassette seen from above. `written` is what somebody wrote on its tape with a marker; `n` tells them apart. */
function cassette(written, n) {
  const lean = (chance(n) - 0.5) * 3.2, hand = (chance(n + 9) - 0.5) * 3, wound = 31 + chance(n + 3) * 22
  const size = written.length > 16 ? 33 : written.length > 12 ? 37 : 42
  return `
  <defs>
    <linearGradient id="shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e2cf"/><stop offset="1" stop-color="#cdc4ab"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="7"/></filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="${n + 3}"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .17  0 0 0 0 .12  0 0 0 -1.3 .78"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <filter id="worn" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".035 .06" numOctaves="3" seed="${n * 5 + 1}"/><feColorMatrix values="0 0 0 0 .25  0 0 0 0 .2  0 0 0 0 .13  0 0 0 -2.2 1.05"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <clipPath id="body"><rect x="12" y="10" width="456" height="278" rx="15"/></clipPath>
    <clipPath id="window"><rect x="118" y="108" width="244" height="78" rx="10"/></clipPath>
  </defs>
  <rect x="18" y="20" width="450" height="276" rx="16" fill="#000" opacity=".6" filter="url(#soft)"/>
  <rect x="12" y="10" width="456" height="278" rx="15" fill="url(#shell)" stroke="#857c68" stroke-width="1.5"/>
  <rect x="14.5" y="12.5" width="451" height="273" rx="13" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>
  <!-- the printed label: plain, two rules, nothing on it -->
  <rect x="36" y="30" width="408" height="176" rx="9" fill="#f6f1e3" stroke="#b9b09a" stroke-width="1"/>
  <path d="M36 88 H444 M36 96 H444" stroke="#c0492f" stroke-width="3" opacity=".8"/>
  <!-- the window, and the two reels in it -->
  <rect x="118" y="108" width="244" height="78" rx="10" fill="#191715" stroke="#857c68" stroke-width="1.5"/>
  <g clip-path="url(#window)">${hub(160, 147, wound, n * 23)}${hub(320, 147, 84 - wound, n * 41 + 17)}
    <rect x="118" y="108" width="244" height="78" fill="url(#glass)"/>
  </g>
  <!-- the foot, with the openings the heads reach in through -->
  <path d="M86 222 H394 L412 288 H68 Z" fill="#c1b89f" stroke="#857c68" stroke-width="1.5"/>
  <circle cx="150" cy="262" r="7" fill="#191715"/><circle cx="330" cy="262" r="7" fill="#191715"/>
  <rect x="200" y="255" width="16" height="14" rx="2" fill="#191715"/><rect x="264" y="255" width="16" height="14" rx="2" fill="#191715"/>
  ${screw(30, 28, n * 31)}${screw(450, 28, n * 53 + 20)}${screw(30, 270, n * 17 + 40)}${screw(450, 270, n * 71)}${screw(240, 240, n * 13 + 60)}
  <g clip-path="url(#body)"><rect x="12" y="10" width="456" height="278" filter="url(#worn)" opacity=".26"/><rect x="12" y="10" width="456" height="278" filter="url(#grain)" opacity=".14"/></g>
  <!-- the strip of masking tape, and what is written on it -->
  <g transform="rotate(${lean.toFixed(2)} 240 58)">
    <path d="${strip(30, 30, 420, 54, n * 11)}" fill="#000" opacity=".28" transform="translate(1.5 3)"/>
    <path d="${strip(30, 30, 420, 54, n * 11)}" fill="${TAPE}"/>
    <path d="M40 42 H440 M40 71 H440" stroke="#fff" stroke-opacity=".28" stroke-width="2"/>
    <path d="M40 56 H440" stroke="#b79f63" stroke-opacity=".25" stroke-width="1"/>
    ${written ? `<text x="240" y="${58 + size * 0.34}" text-anchor="middle" font-family="'Ink Free'" font-weight="bold" font-size="${size}" fill="#1c1e2b" transform="rotate(${hand.toFixed(2)} 240 58)">${escape(written)}</text>` : ''}
  </g>`
}

/** Where a tape that has not turned up yet would lie: its outline in chalk, and its number. */
const gap = (number) => `
  <rect x="14" y="12" width="452" height="274" rx="15" fill="#000" fill-opacity=".22" stroke="${TAPE}" stroke-opacity=".5" stroke-width="3" stroke-dasharray="16 12" stroke-linecap="round"/>
  <text x="240" y="178" text-anchor="middle" font-family="'Ink Free'" font-weight="bold" font-size="92" fill="${TAPE}" fill-opacity=".45">${number}</text>`

const reel = (turn) => `
  <circle cx="32" cy="32" r="27" fill="none" stroke="${TAPE}" stroke-width="6"/>
  <circle cx="32" cy="32" r="7" fill="${TAPE}"/>
  <g transform="rotate(${turn} 32 32)" stroke="${TAPE}" stroke-width="6" stroke-linecap="round">${[0, 120, 240].map((a) => `<path d="M32 21 V9" transform="rotate(${a} 32 32)"/>`).join('')}</g>`

// the workbench from above: three weathered boards, the light of the recorder's lamp at the top left
const bench = `
  <defs>
    <filter id="boards" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0028 .11" numOctaves="5" seed="11"/><feColorMatrix values="0 0 0 0 .07  0 0 0 0 .05  0 0 0 0 .03  0 0 0 -2.6 1.75"/></filter>
    <filter id="streaks" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".002 .34" numOctaves="3" seed="29"/><feColorMatrix values="0 0 0 0 .86  0 0 0 0 .7  0 0 0 0 .5  0 0 0 -3.2 1.5"/></filter>
    <filter id="specks" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.5 .8"/></filter>
    <radialGradient id="lamp" cx="22%" cy="12%" r="85%"><stop offset="0" stop-color="#ffc98a" stop-opacity=".34"/><stop offset=".45" stop-color="#ffb060" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <radialGradient id="edges" cx="50%" cy="48%" r="75%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".78"/></radialGradient>
    <linearGradient id="seam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset=".5" stop-color="#000" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
  </defs>
  <rect width="1280" height="720" fill="#5e4c3b"/>
  <rect width="1280" height="720" filter="url(#boards)"/>
  <rect width="1280" height="720" filter="url(#streaks)" opacity=".16"/>
  <rect width="1280" height="720" filter="url(#specks)" opacity=".3"/>
  <rect y="232" width="1280" height="9" fill="url(#seam)"/><rect y="478" width="1280" height="9" fill="url(#seam)"/>
  <g fill="#1d1a17">${[[38, 30], [1242, 34], [36, 268], [1240, 262], [40, 512], [1244, 508], [38, 204], [1240, 452], [42, 690], [1238, 694]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join('')}</g>
  <g fill="none" stroke="#000" stroke-opacity=".3" stroke-width="5"><circle cx="1090" cy="128" r="44"/><path d="M930 598 a40 40 0 1 1 3 6" stroke-opacity=".2"/></g>
  <g stroke="#d8cdb8" stroke-opacity=".1" stroke-width="1.5" fill="none"><path d="M220 420 L420 396"/><path d="M700 150 L905 172"/><path d="M560 610 L640 566"/><path d="M1010 330 L1150 352"/></g>
  <rect width="1280" height="720" fill="url(#lamp)"/>
  <rect width="1280" height="720" fill="url(#edges)"/>`

const ART = { 'tape-blank': { w: W, h: H, svg: cassette('', 7) }, bench: { w: 1280, h: 720, svg: bench, jpg: true } }
titles.forEach((title, i) => {
  const [number, name] = title.split(' / ')
  ART['tape-' + (i + 1)] = { w: W, h: H, svg: cassette(`${number}  ${name}`, i + 1) }
  if (i > 0) ART['gap-' + (i + 1)] = { w: W, h: H, svg: gap(number) }
})
;[0, 40, 80].forEach((turn, i) => { ART['reel-' + (i + 1)] = { w: 64, h: 64, svg: reel(turn) } })

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tape-art-'))
const wanted = process.argv.slice(2)
for (const name of wanted) if (!ART[name]) throw new Error(`no picture "${name}": ${Object.keys(ART).join(', ')}`)
for (const [name, art] of Object.entries(ART)) {
  if (wanted.length && !wanted.includes(name)) continue
  const html = path.join(work, name + '.html'), png = art.jpg ? path.join(work, name + '.png') : path.join(out, name + '.png')
  fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${art.w}" height="${art.h}" viewBox="0 0 ${art.w} ${art.h}">${art.svg}</svg>`)
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--default-background-color=00000000', '--virtual-time-budget=2000', `--window-size=${art.w},${art.h}`, `--screenshot=${png}`, 'file:///' + html.replace(/\\/g, '/')], { stdio: 'ignore' })
  const file = art.jpg ? path.join(out, name + '.jpg') : png
  if (art.jpg) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-q:v', '5', file])
  console.log(`${path.basename(file)}  ${art.w}x${art.h}  ${fs.statSync(file).size} bytes`)
}
fs.rmSync(work, { recursive: true, force: true })
