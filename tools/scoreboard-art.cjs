// Draws the pasture leaderboard's picture, images/cow-catchers-board.jpg, with a headless browser:
//
//   node tools/scoreboard-art.cjs
//
// The board is three window panes wide (src/client/game.ts `createLeaderboard`). Everything on it that
// does not change is in this picture: the frame, the title column on the left and the strips behind the
// ten rows, placed from the same numbers the scene puts the names and scores at
// (src/client/scoreboardLayout.ts). The lettering and the saucer are cut from the one-pane board this
// replaced, tools/art/cow-catchers-scoreboard.jpg, which is kept there for that and no longer ships.
//
// Needs Microsoft Edge or Chrome (set BROWSER to its path if it is not where this looks) and ffmpeg on PATH.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process')
const { sandbox } = require('../tests/lib/load.cjs')

const browser = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find((p) => p && fs.existsSync(p))
if (!browser) throw new Error('no browser found: set BROWSER to the path of Edge or Chrome')

const math = { Vector3: { create: (x, y, z) => ({ x, y, z }) }, Quaternion: { fromEulerDegrees: () => ({}) } }
const pure = sandbox()
const pane = pure.load('src/client/pane.ts', { '@dcl/sdk/math': math, '../layout': 'src/layout.ts' })
const { SCORE_BOARD: B, scoreBoardLayout } = pure.load('src/client/scoreboardLayout.ts')
const L = scoreBoardLayout(pane.paneWidth(B.panes), pane.PANE_H)

const PX = 2048
const S = PX / L.w
const PY = Math.round(L.h * S)
const x = (m) => +((m + L.w / 2) * S).toFixed(1)
const y = (m) => +((L.h - m) * S).toFixed(1)
const len = (m) => +(m * S).toFixed(1)

const OLD = 'file:///' + path.resolve('tools/art/cow-catchers-scoreboard.jpg').replace(/\\/g, '/')
/** A piece of the old board (864 x 1152), `wide` metres across with its middle at (cx, top), faded out at its edges. */
function cut(id, sx, sy, sw, sh, cx, top, wide) {
  const w = len(wide), h = +(w * (sh / sw)).toFixed(1), px = +(x(cx) - w / 2).toFixed(1), py = y(top)
  return `
  <mask id="m-${id}"><rect x="${px + 10}" y="${py + 10}" width="${w - 20}" height="${h - 20}" fill="#fff" filter="url(#feather)"/></mask>
  <g mask="url(#m-${id})" style="mix-blend-mode:lighten">
    <svg x="${px}" y="${py}" width="${w}" height="${h}" viewBox="${sx} ${sy} ${sw} ${sh}" preserveAspectRatio="none"><image href="${OLD}" width="864" height="1152"/></svg>
  </g>`
}

const STRIP = ['#d39a1c', '#7fb0d6', '#c2622a']
const strips = Array.from({ length: B.rows }, (_, i) => {
  const top = y(L.rowY(i) + B.rowHigh / 2), left = x(L.stripLeft), w = len(L.stripRight - L.stripLeft), h = len(B.rowHigh)
  const colour = STRIP[i] ?? '#1b6f86'
  const fill = i < 3 ? 0.22 - i * 0.03 : i % 2 ? 0.1 : 0.17
  return `
  <rect x="${left}" y="${top}" width="${w}" height="${h}" rx="7" fill="${colour}" fill-opacity="${fill}"/>
  <rect x="${left}" y="${top}" width="${w}" height="1.5" rx="1" fill="#fff" fill-opacity="${i < 3 ? 0.16 : 0.06}"/>
  ${i < 3 ? `<rect x="${left}" y="${top}" width="7" height="${h}" rx="3" fill="${colour}"/>` : ''}`
}).join('')

// the frame: a steel rim with cut corners, and inside it a line of light, blue above and green at the foot
const rim = len(B.rim), cutCorner = 30
const cornered = (d, c) => `M${d + c} ${d} H${PX - d - c} L${PX - d} ${d + c} V${PY - d - c} L${PX - d - c} ${PY - d} H${d + c} L${d} ${PY - d - c} V${d + c} Z`
const glow = rim + 9, g = 20
const blue = [
  `M${glow + g + 150} ${glow} H${glow + g} L${glow} ${glow + g} V${PY * 0.62}`,
  `M${PX - glow - g - 150} ${glow} H${PX - glow - g} L${PX - glow} ${glow + g} V${PY * 0.62}`,
  `M${PX * 0.36} ${glow} H${PX * 0.64}`,
  `M${PX * 0.4} ${PY - glow} H${PX * 0.6}`
]
const green = [
  `M${glow} ${PY * 0.7} V${PY - glow - g} L${glow + g} ${PY - glow} H${glow + g + 220}`,
  `M${PX - glow} ${PY * 0.7} V${PY - glow - g} L${PX - glow - g} ${PY - glow} H${PX - glow - g - 220}`
]
const light = (paths, colour) => paths.map((d) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="9" stroke-linecap="round" filter="url(#glow)" opacity=".8"/><path d="${d}" fill="none" stroke="${colour}" stroke-width="3" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" opacity=".7"/>`).join('')
const bolts = [[14, 14], [PX - 14, 14], [14, PY - 14], [PX - 14, PY - 14], [PX / 2, 13], [PX / 2, PY - 13], [13, PY / 2], [PX - 13, PY / 2], [x(L.divider), 13], [x(L.divider), PY - 13]]
  .map(([bx, by]) => `<circle cx="${bx}" cy="${by}" r="5.5" fill="#0c1017" stroke="#4b5868" stroke-width="1.5"/><circle cx="${bx - 1}" cy="${by - 1}" r="1.6" fill="#8a97a8"/>`).join('')

const dx = x(L.divider), tx = x(L.titleX)
const ruleY = y(3.42), ruleHalf = len(L.titleWidth / 2)
const svg = `
  <defs>
    <linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1830"/><stop offset=".55" stop-color="#07111f"/><stop offset="1" stop-color="#050b16"/></linearGradient>
    <linearGradient id="column" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c2038" stop-opacity=".0"/><stop offset="1" stop-color="#0c2038" stop-opacity=".55"/></linearGradient>
    <radialGradient id="beam" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#3fd4ff" stop-opacity=".2"/><stop offset="1" stop-color="#3fd4ff" stop-opacity="0"/></radialGradient>
    <radialGradient id="edges" cx="50%" cy="50%" r="72%"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4553"/><stop offset=".5" stop-color="#1c232d"/><stop offset="1" stop-color="#2a333f"/></linearGradient>
    <linearGradient id="split" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fd4ff" stop-opacity="0"/><stop offset=".15" stop-color="#3fd4ff" stop-opacity=".75"/><stop offset=".85" stop-color="#7dff5a" stop-opacity=".6"/><stop offset="1" stop-color="#7dff5a" stop-opacity="0"/></linearGradient>
    <linearGradient id="rule" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7dff5a" stop-opacity="0"/><stop offset=".5" stop-color="#7dff5a" stop-opacity=".8"/><stop offset="1" stop-color="#7dff5a" stop-opacity="0"/></linearGradient>
    <filter id="weave" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .7  0 0 0 0 1  0 0 0 -1.6 .9"/></filter>
    <filter id="feather" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="glow" x="-10%" y="-400%" width="120%" height="900%" filterUnits="objectBoundingBox"><feGaussianBlur stdDeviation="7"/></filter>
    <clipPath id="inside"><path d="${cornered(rim - 1, cutCorner - 6)}"/></clipPath>
  </defs>
  <rect width="${PX}" height="${PY}" fill="url(#night)"/>
  <g clip-path="url(#inside)">
    <rect width="${dx}" height="${PY}" fill="url(#column)"/>
    <rect width="${PX}" height="${PY}" filter="url(#weave)" opacity=".1"/>
    <ellipse cx="${tx}" cy="${y(4.6)}" rx="${len(2.1)}" ry="${len(1.9)}" fill="url(#beam)"/>
    ${cut('title', 78, 64, 722, 130, L.titleX, L.h - B.rim - 0.24, 3.86)}
    ${cut('pilots', 70, 190, 724, 56, L.titleX, L.h - B.rim - 1.0, 3.6)}
    ${cut('saucer', 62, 250, 176, 200, L.titleX, 5.8, 2.2)}
    <rect x="${tx - ruleHalf}" y="${ruleY}" width="${ruleHalf * 2}" height="2" fill="url(#rule)"/>
    <rect x="${tx - 5}" y="${ruleY - 4}" width="10" height="10" fill="#7dff5a" transform="rotate(45 ${tx} ${ruleY + 1})"/>
    <rect x="${dx - 1.5}" y="${rim + 18}" width="3" height="${PY - 2 * rim - 36}" fill="url(#split)"/>
    <rect x="${x(L.stripLeft)}" y="${y(L.headY - 0.34)}" width="${len(L.stripRight - L.stripLeft)}" height="2" fill="#3fd4ff" opacity=".45"/>
    ${strips}
    <rect width="${PX}" height="${PY}" fill="url(#edges)"/>
  </g>
  <path d="${cornered(0, cutCorner)} ${cornered(rim, cutCorner - 8)}" fill="url(#steel)" fill-rule="evenodd"/>
  <path d="${cornered(1.5, cutCorner)}" fill="none" stroke="#5b6a7c" stroke-width="2"/>
  <path d="${cornered(rim, cutCorner - 8)}" fill="none" stroke="#05080d" stroke-width="3"/>
  ${bolts}
  <g clip-path="url(#inside)">${light(blue, '#3fd4ff')}${light(green, '#7dff5a')}</g>`

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'scoreboard-art-'))
const html = path.join(work, 'board.html'), png = path.join(work, 'board.png'), out = path.resolve('images/cow-catchers-board.jpg')
fs.writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#050b16;overflow:hidden}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${PX}" height="${PY}" viewBox="0 0 ${PX} ${PY}">${svg}</svg>`)
execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=3000', `--window-size=${PX},${PY}`, `--screenshot=${png}`, 'file:///' + html.replace(/\\/g, '/')], { stdio: 'ignore' })
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-q:v', '4', out])
if (process.argv.includes('--preview')) preview()
fs.rmSync(work, { recursive: true, force: true })

/**
 * promo/pasture/board.png: the board as the scene sets it, with ten made-up pilots on it, and beside it,
 * to the same scale, the one-pane board it replaced and somebody 1.75 m tall. The type is a stand-in
 * (Consolas and Segoe UI at an em of a tenth of a metre for each unit of font size): how the client's
 * own fonts set is not known here, which is why the columns leave the room they do.
 */
function preview() {
  const pad = 60, floor = len(pane.PANE_BOTTOM + 0.05), gap = 70, was = len(B.before.width), wasH = was * (13.5 / 10.5)
  const W = pad + was + gap + PX + pad, H = pad + PY + floor + 40
  const ox = pad + was + gap, oy = pad
  const em = (size) => +(size * 0.1 * S).toFixed(1)
  const text = (mx, my, value, size, colour, anchor = 'start', font = 'Consolas, monospace') =>
    `<text x="${ox + x(mx)}" y="${oy + y(my)}" font-family="${font}" font-size="${em(size)}" fill="${colour}" text-anchor="${anchor}" dominant-baseline="central" stroke="#000" stroke-width="${em(size) * 0.05}" paint-order="stroke">${value}</text>`
  const sans = "'Segoe UI', sans-serif", head = '#66f2ff', note = '#a6e6ff', gold = '#ffd140'
  const pilots = [['SAUCERBOY', 5, 52300, 118], ['MILKRUN', 4, 47850, 109], ['BEAMQUEEN', 3, 41200, 101], ['NIGHTHERD', 3, 33675, 92], ['LOWHUM', 2, 28900, 84], ['FENCEHOPPER', 2, 21450, 77], ['PALELIGHT', 1, 17300, 71], ['ZORP', 1, 12825, 58], ['COWPOKE77', 0, 9400, 49], ['GUEST4821', 0, 4100, 31]]
  const ranks = ['DECKHAND', 'WRANGLER', 'RUSTLER', 'ABDUCTOR', 'HARVESTER', 'EVENT HORIZON']
  const colours = ['#ffd140', '#d1e6ff', '#e68f47']
  const words = [
    text(L.rank, L.headY, 'RANK', B.type.head, head), text(L.name, L.headY, 'PILOT', B.type.head, head),
    text(L.score, L.headY, 'SCORE', B.type.head, head, 'end'), text(L.cows, L.headY, 'COWS', B.type.head, head, 'end'),
    ...pilots.flatMap(([name, rank, score, cows], i) => {
      const c = colours[i] ?? '#fff', ry = L.rowY(i)
      return [
        text(L.rank, ry, i < 3 ? ['1ST', '2ND', '3RD'][i] : `${i + 1}TH`, B.type.row, c), text(L.name, ry, name.slice(0, B.nameLetters), B.type.row, c),
        text(L.crew, ry, ranks[rank], B.type.crew, '#87ffd1', 'start', sans), text(L.score, ry, score.toLocaleString('en-US'), B.type.row, c, 'end'), text(L.cows, ry, cows, B.type.row, c, 'end')
      ]
    }),
    text(L.titleX, L.championLabelY, "LAST WEEK'S CHAMPION", B.type.championLabel, note, 'middle', sans),
    text(L.titleX, L.championY, 'MILKRUN', B.type.champion, gold, 'middle'), text(L.titleX, L.championScoreY, '49,125', B.type.champion, gold, 'middle'),
    text(L.titleX, L.noteY[0], 'BEST ROUND PER PILOT THIS WEEK', B.type.note, note, 'middle', sans), text(L.titleX, L.noteY[1], 'NEW BOARD IN 5D 1H', B.type.note, note, 'middle', sans)
  ].join('')
  // the board that was: the same pilots at its own sizes (a layout 10.5 units wide drawn at about half scale)
  const k = B.before.scale * S, bx = pad + was / 2, by = oy + (PY - wasH) / 2 + wasH
  const old = (ux, uy, value, size, colour, anchor = 'start', font = 'Consolas, monospace') =>
    `<text x="${(bx + ux * k).toFixed(1)}" y="${(by - uy * k).toFixed(1)}" font-family="${font}" font-size="${(size * 0.1 * k).toFixed(1)}" fill="${colour}" text-anchor="${anchor}" dominant-baseline="central">${value}</text>`
  const before = [
    old(-4.35, 9.15, 'RANK', 1.4, head), old(-3.15, 9.15, 'PILOT', 1.4, head), old(2.65, 9.15, 'SCORE', 1.4, head, 'end'), old(4.35, 9.15, 'COWS', 1.4, head, 'end'),
    ...pilots.flatMap(([name, rank, score, cows], i) => {
      const c = colours[i] ?? '#fff', uy = 8.35 - i * 0.72
      return [old(-4.2, uy, i < 3 ? ['1ST', '2ND', '3RD'][i] : `${i + 1}TH`, B.before.type, c), old(-3.15, uy, name, B.before.type, c), old(-0.7, uy, ranks[rank], 1.05, '#87ffd1', 'start', sans), old(2.65, uy, score.toLocaleString('en-US'), B.before.type, c, 'end'), old(4.25, uy, cows, B.before.type, c, 'end')]
    })
  ].join('')
  const ground = oy + PY + floor
  const person = (px) => `<g fill="#8fa3b8"><circle cx="${px}" cy="${ground - len(1.62)}" r="${len(0.13)}"/><rect x="${px - len(0.2)}" y="${ground - len(1.46)}" width="${len(0.4)}" height="${len(1.46)}" rx="${len(0.12)}"/></g>`
  const label = (lx, ly, value, size = 26, colour = '#8fa3b8', anchor = 'middle') => `<text x="${lx}" y="${ly}" font-family="${sans}" font-size="${size}" fill="${colour}" text-anchor="${anchor}">${value}</text>`
  const sheet = path.join(work, 'preview.html'), shot = path.resolve('promo/pasture/board.png')
  fs.mkdirSync(path.dirname(shot), { recursive: true })
  fs.writeFileSync(sheet, `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#0b0f16;overflow:hidden}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="0" y="${ground}" width="${W}" height="${H - ground}" fill="#161c26"/>
  <image href="file:///${path.resolve('tools/art/cow-catchers-scoreboard.jpg').replace(/\\/g, '/')}" x="${pad}" y="${oy + (PY - wasH) / 2}" width="${was}" height="${wasH}" preserveAspectRatio="none"/>
  ${before}
  ${label(pad + was / 2, oy + (PY - wasH) / 2 - 16, 'BEFORE: one pane')}
  <image href="file:///${out.replace(/\\/g, '/')}" x="${ox}" y="${oy}" width="${PX}" height="${PY}"/>
  ${label(ox + PX / 2, oy - 16, `NOW: three panes, ${L.w.toFixed(1)} x ${L.h.toFixed(1)} m`)}
  ${words}
  ${person(pad + was + gap / 2)}
  ${label(pad + was + gap / 2, ground + 30, '1.75 m', 20)}
</svg>`)
  execFileSync(browser, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', '--virtual-time-budget=3000', `--window-size=${W},${H}`, `--screenshot=${shot}`, 'file:///' + sheet.replace(/\\/g, '/')], { stdio: 'ignore' })
  console.log(`promo/pasture/board.png  ${W}x${H}`)
}
console.log(`${path.basename(out)}  ${PX}x${PY}  ${fs.statSync(out).size} bytes  (${L.w.toFixed(2)} x ${L.h.toFixed(2)} m, ${S.toFixed(1)} px a metre)`)
