// The pasture leaderboard on the dome wall (src/client/game.ts `createLeaderboard`), which players said
// was too small. It was one window pane wide, drawn at half scale; it is now three, with letters
// several times the size. This measures the layout the scene and the board's picture share
// (src/client/scoreboardLayout.ts): that the board fits the wall, that every column has room for the
// longest thing it can be asked to show, that the pod does not stand in front of the scores for
// someone in the middle of the deck, and that the picture ships and matches.
// What it cannot check is how the client's fonts set, or how the board reads from the deck: that has
// to be looked at in the client.
const assert = require('node:assert/strict'), fs = require('fs')
const { sandbox } = require('./lib/load.cjs')

const math = { Vector3: { create: (x, y, z) => ({ x, y, z }) }, Quaternion: { fromEulerDegrees: (x, y, z) => ({ x, y, z }) } }
const pure = sandbox()
const modules = { '@dcl/sdk/math': math, '../layout': 'src/layout.ts', './gameConfig': 'src/shared/gameConfig.ts' }
const layout = pure.load('src/layout.ts', modules)
const pane = pure.load('src/client/pane.ts', modules)
const { SCORE_BOARD: B, scoreBoardLayout } = pure.load('src/client/scoreboardLayout.ts')
const { CREW_RANKS } = pure.load('src/shared/crew.ts', modules)
const { MAX_SCORE, MAX_COWS } = pure.load('src/shared/gameConfig.ts', modules)
const L = scoreBoardLayout(pane.paneWidth(B.panes), pane.PANE_H)
const game = fs.readFileSync('src/client/game.ts', 'utf8').replace(/\r/g, '')
const mono = (letters, size) => letters * B.advance.mono * size
const sans = (letters, size) => letters * B.advance.sans * size

// ---- on the wall --------------------------------------------------------------------------------
const mount = pane.paneMount(layout.LEADERBOARD, B.panes)
const reach = Math.hypot(mount.position.x - layout.CENTER.x, mount.position.z - layout.CENTER.z)
assert.equal(B.panes, 3)
assert.ok(L.w > B.before.width * 3, `three panes are more than three times as wide (${L.w.toFixed(1)} m, was ${B.before.width})`)
assert.ok(Math.hypot(reach, L.w / 2) <= layout.DOME_RADIUS, 'its ends are inside the glass')
assert.ok(pane.PANE_BOTTOM + 0.05 + L.h <= pane.PANE_TOP, 'sill to head')
const bearing = (p) => ((Math.atan2(p.x - layout.CENTER.x, p.z - layout.CENTER.z) * 180) / Math.PI + 360) % 360
assert.ok(Math.abs(bearing(mount.position) - bearing(pane.paneMount(layout.LEADERBOARD).position)) < 1e-6, 'the gap in the walk barrier (plaza.ts) faces the middle of it')
assert.ok(/paneMount\(LEADERBOARD, B\.panes\)/.test(game) && /scoreBoardLayout\(paneWidth\(B\.panes\), PANE_H\)/.test(game), 'the scene hangs it there, from this layout')
assert.ok(/scores - 1, scores, scores \+ 1/.test(fs.readFileSync('src/client/batSignals.ts', 'utf8')), 'the Grey looks in at a window, not from behind any of its three panes')

// the pod is as tall as the board: from the middle of the deck it must not stand in front of the scores
{
  const scale = +fs.readFileSync('src/client/pod.ts', 'utf8').match(/const POD_SCALE = ([\d.]+)/)[1]
  const far = Math.hypot(layout.LAUNCH_PAD.x - layout.CENTER.x, layout.LAUNCH_PAD.z - layout.CENTER.z)
  const hidden = bearing(layout.LAUNCH_PAD) + (Math.atan((1.08 * scale) / 2 / far) * 180) / Math.PI
  const at = (x) => bearing(mount.position) + (Math.atan(x / reach) * 180) / Math.PI
  assert.ok(at(-L.w / 2) < hidden, 'the pod is beside the board')
  assert.ok(at(L.rank) > hidden, `and from the middle of the deck it hides the title column, not the scores (pod to ${hidden.toFixed(1)} degrees, ranks from ${at(L.rank).toFixed(1)})`)
}
console.log(`PASS: the board is ${L.w.toFixed(1)} x ${L.h.toFixed(1)} m on three panes, inside the glass, with the pod in front of its title column only`)

// ---- the type -----------------------------------------------------------------------------------
const grown = B.type.row / (B.before.type * B.before.scale)
assert.ok(grown >= 4, `the letters are ${grown.toFixed(1)} times the size they were`)
const capital = B.type.row * B.capital
assert.ok(capital >= 0.25, `a capital stands ${(capital * 100).toFixed(0)} cm tall`)
assert.ok(B.rowHigh >= capital * 1.5 && B.rowPitch >= B.type.row * 0.1 * 1.2, 'with room between the rows')
assert.equal(B.rows, 10)
assert.ok(L.rowY(B.rows - 1) - B.rowHigh / 2 >= B.rim + 0.15 && L.headY + B.type.head * 0.05 <= L.h - B.rim, 'header and rows are inside the frame')

// every column holds the longest thing it can show, at the widest the type can set
const longestRank = Math.max(...CREW_RANKS.map((r) => r.name.length))
const digits = (n) => n.toLocaleString('en-US').length
assert.ok(L.rank + mono(4, B.type.row) < L.name, '10TH')
assert.ok(L.name + mono(B.nameLetters, B.type.row) < L.crew, `a name of ${B.nameLetters} letters`)
assert.ok(new RegExp('slice\\(0, B\\.nameLetters\\)').test(game), 'which is where the scene cuts it')
assert.ok(L.crew + sans(longestRank, B.type.crew) < L.score - mono(digits(MAX_SCORE), B.type.row), `the longest crew rank (${longestRank} letters) beside the highest score the server takes (${MAX_SCORE.toLocaleString('en-US')})`)
assert.ok(L.score < L.cows - mono(digits(MAX_COWS), B.type.row), 'the cows')
assert.ok(L.cows <= L.w / 2 - B.rim && L.rank >= L.divider + 0.2, 'between the title column and the frame')
assert.ok(L.score < L.cows - mono('COWS'.length, B.type.head) && L.rank + mono(4, B.type.head) < L.name, 'the headings')
const said = (text) => { assert.ok(game.includes(text), `the scene says "${text}"`); return text.length }
assert.ok(mono(said('NO SCORES THIS WEEK. STEP INTO THE POD.'), B.type.empty) <= L.rowsWidth, 'what an empty board says fits across the rows')
assert.ok(sans(said("LAST WEEK'S CHAMPION"), B.type.championLabel) <= L.titleWidth && mono(B.championLetters, B.type.champion) <= L.titleWidth, 'the champion fits the title column')
assert.ok(sans(said('BEST ROUND PER PILOT THIS WEEK'), B.type.note) <= L.titleWidth && sans('NEW BOARD IN 6D 23H'.length, B.type.note) <= L.titleWidth, 'and so do the two lines under it')
assert.ok(L.championLabelY < 3.42 && L.noteY[1] > B.rim + 0.3, 'under the saucer, above the frame')
assert.ok(!/TextShape\.getMutable\(rows/.test(game), 'a row is only written when it changes')
console.log(`PASS: letters ${grown.toFixed(1)} times the size (capitals about ${(capital * 100).toFixed(0)} cm), ten rows, and every column has room for the longest name, rank, score and count`)

// ---- the picture --------------------------------------------------------------------------------
function jpegSize(file) {
  const b = fs.readFileSync(file)
  for (let i = 2; i < b.length; ) {
    const marker = b[i + 1], size = b.readUInt16BE(i + 2)
    if (marker >= 0xc0 && marker <= 0xc3) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) }
    i += 2 + size
  }
  throw new Error(`${file}: no size found`)
}
const art = 'images/cow-catchers-board.jpg'
assert.ok(game.includes(`'${art}'`), 'the scene draws the new picture')
const size = jpegSize(art)
assert.ok(Math.abs(size.w / size.h - L.w / L.h) < 0.01, `the picture is the board's shape (${size.w}x${size.h})`)
assert.ok(size.w >= 2048 && fs.statSync(art).size < 200 * 1024, 'sharp enough for a board this size, and a small download')
assert.ok(!fs.existsSync('images/cow-catchers-scoreboard.jpg') && !game.includes('cow-catchers-scoreboard'), 'the old picture no longer ships')
assert.ok(fs.existsSync('tools/art/cow-catchers-scoreboard.jpg'), 'but is kept with the tools: the title is cut from it (tools/scoreboard-art.cjs)')
console.log(`PASS: ${art} is ${size.w}x${size.h}, the shape of the board, ${Math.round(fs.statSync(art).size / 1024)} KB`)
