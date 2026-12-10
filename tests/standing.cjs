// Where a pilot stands this week, on the results screen: the words (src/shared/standing.ts), the
// lines under the score and the week's top ten beside it (src/client/ui.tsx `Results`, `WeekBoard`).
// What the server sends is tests/weekly-board.cjs.
const assert = require('node:assert/strict')
const fs = require('fs')
const { sandbox } = require('./lib/load.cjs')
const { scene, week, labels, find, SCREENS } = require('./lib/gazette-scene.cjs')

const { ordinal, points, standingLines, emptyWeek } = sandbox().load('src/shared/standing.ts')

// ---- the words -------------------------------------------------------------------------------------
assert.equal([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal).join(' '), '1ST 2ND 3RD 4TH 10TH 11TH 12TH 13TH 21ST 22ND 23RD 101ST 111TH 112TH')
assert.equal([0, 7, 999, 1000, 46250, 1234567].map(points).join(' '), '0 7 999 1,000 46,250 1,234,567', 'grouped by hand: the scene has no locales')
const entries = [{ name: 'Pearl', score: 61200, cows: 118, rank: 5 }, { name: 'Old Clem', score: 56730, cows: 112, rank: 4 }, { name: 'Wanda', score: 52260, cows: 106, rank: 3 }]
const at = (over) => ({ ...emptyWeek(), entries, known: true, ...over })
const says = (w, round) => { const l = standingLines(w, round); return [l.head, l.detail, l.note].filter(Boolean).join(' | ') }

assert.equal(says(emptyWeek(), 500), '', 'nothing is said before the server has answered')
assert.equal(standingLines({ ...emptyWeek(), waiting: true }, 500).pending, true)
assert.equal(says({ ...emptyWeek(), waiting: true }, 500), 'Checking the weekly board...')
assert.equal(says(at({ place: 0, pilots: 3 }), 0), "NOT ON THIS WEEK'S BOARD YET | Any round with a cow in it puts you on it.")
assert.equal(says(at({ entries: entries.slice(0, 1), place: 1, pilots: 1, best: 61200 }), 61200), 'YOU LEAD THE WEEK | Nobody else has flown this week. | This round is your best this week.')
assert.equal(says(at({ place: 1, pilots: 3, best: 61200 }), 61200), 'YOU LEAD THE WEEK | 4,470 ahead of Old Clem in 2ND | This round is your best this week.')
assert.equal(says(at({ entries: [entries[0], { ...entries[1], score: 61200 }], place: 1, pilots: 2, best: 61200 }), 300), 'YOU LEAD THE WEEK | Level with Old Clem in 2ND | Your best round this week is 61,200.')
assert.equal(standingLines(at({ place: 1, pilots: 3, best: 61200 }), 61200).lead, true)
assert.equal(says(at({ place: 4, pilots: 23, best: 47800, ahead: 'Wanda', aheadScore: 52260 }), 47800), '4TH OF 23 THIS WEEK | 4,460 behind Wanda in 3RD | This round is your best this week.')
assert.equal(says(at({ place: 4, pilots: 23, best: 47800, ahead: 'Wanda', aheadScore: 52260 }), 12000), '4TH OF 23 THIS WEEK | 4,460 behind Wanda in 3RD | Your best round this week is 47,800.')
assert.equal(says(at({ place: 22, pilots: 23, best: 300, ahead: 'Hank', aheadScore: 300 }), 300), '22ND OF 23 THIS WEEK | Level with Hank in 21ST | This round is your best this week.')
// the translator is given the words with their gaps, and what goes in them
const asked = []
standingLines(at({ place: 4, pilots: 23, best: 47800, ahead: 'Wanda', aheadScore: 52260 }), 47800, (text, ...args) => { asked.push([text, ...args].join('/')); return text })
assert.deepEqual(asked.slice(0, 3), ['This round is your best this week.', '{0} OF {1} THIS WEEK/4TH/23', '{0} behind {1} in {2}/4,460/Wanda/3RD'])
const source = fs.readFileSync('src/shared/standing.ts', 'utf8')
assert.ok(!/[\u2014\u2013]/.test(source.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')), 'no dashes in what is said')
console.log('PASS: a place is said in words: not on the board, leading and by how much, or the place, the gap and who is one place up; and how the round compares with the week')

// ---- the results screen -----------------------------------------------------------------------------
const RESULT = { score: 47850, cows: 104, golden: 2, attempts: 38, successes: 36, bestDrop: 6, best: 47850, isBest: true, paid: 104, saved: '104 cows aboard. Feed them to the black hole for more kudos.' }
function results(screen, place, extra = {}) {
  const s = scene(screen)
  s.story(1, 0); s.arrive(); s.tick(12)
  Object.assign(s.ui.hud, { mode: 'results', results: { ...RESULT, ...extra } })
  if (place !== undefined) week(s, place)
  return s
}
{
  // a desk screen: the lines under the score, and the week's ten beside the round
  const s = results({ w: 1920, h: 1080 }, 4)
  const said = labels(s.everything())
  for (const line of ['4TH OF 23 THIS WEEK', '4,410 behind Wanda in 3RD', 'This round is your best this week.', 'THIS WEEK', 'last week: GUS  ·  58,800']) assert.ok(said.includes(line), `the results say "${line}" (${said.join(' / ')})`)
  for (const name of s.ui.hud.week.entries.map((e) => e.name.toUpperCase())) assert.ok(said.includes(name), `${name} is on the board`)
  assert.ok(said.some((line) => /^new board in \d+d \d+h$|^new board in \d+h \d+m$|^new board in \d+m$|^new board in \d+s$/.test(line)), 'and when the board starts again')
  const lit = find(s.everything(), (n) => n.props.uiBackground?.color?.a === 0.16)
  assert.equal(lit.length, 1, 'one row is lit')
  assert.deepEqual(labels(lit[0]), ['4TH', 'TEST PILOT', '47,850'], 'the pilot\'s own')
  assert.ok(!said.includes('YOU'), 'a pilot in the ten has no second row')

  // further down than tenth: a row of their own under the ten
  week(s, 14)
  const low = find(s.everything(), (n) => n.props.uiBackground?.color?.a === 0.16)
  assert.deepEqual(labels(low[0]), ['14TH', 'YOU', '9,800'])
  assert.ok(labels(s.everything()).includes('14TH OF 23 THIS WEEK'))

  // not on the board, and the server slow to say so
  week(s, 0)
  assert.ok(labels(s.everything()).includes("NOT ON THIS WEEK'S BOARD YET"))
  assert.equal(find(s.everything(), (n) => n.props.uiBackground?.color?.a === 0.16).length, 0)
  Object.assign(s.ui.hud.week, { known: false, waiting: true })
  assert.ok(labels(s.everything()).includes('Checking the weekly board...'))
  Object.assign(s.ui.hud.week, { waiting: false })
  assert.ok(!labels(s.everything()).some((line) => /THIS WEEK$|weekly board/.test(line) && line !== 'THIS WEEK'), 'and if it never answers, nothing is claimed')

  // an empty week
  Object.assign(s.ui.hud.week, { entries: [], champion: '', known: true, place: 0, pilots: 0 })
  assert.ok(labels(s.everything()).includes('No rounds on the board yet this week.'))
}
{
  // a small laptop: the lines, without the board
  const s = results({ w: 1024, h: 600 }, 4)
  const said = labels(s.everything())
  assert.ok(said.includes('4TH OF 23 THIS WEEK') && said.includes('4,410 behind Wanda in 3RD'))
  assert.ok(!said.includes('THIS WEEK'), 'no room for the ten beside the round')
  // a phone on its side: the place and the gap share a line
  const phone = labels(results({ w: 844, h: 390 }, 4).everything())
  assert.ok(phone.includes('4TH OF 23 THIS WEEK  ·  4,410 behind Wanda in 3RD'), phone.join(' / '))
  assert.ok(!phone.includes('This round is your best this week.'))
}

// ---- it fits ------------------------------------------------------------------------------------------
// The round's readouts give their labels no size, so they are sized here the way the client sizes
// them: to their text, by a plain estimate (0.55 em a character, 1.2 em a line). That checks the
// arithmetic of the screen, not the client's font.
function size(node) {
  if (!node || !node.type) return { w: 0, h: 0 }
  const tr = node.props.uiTransform || {}
  const pad = (v) => (typeof v === 'number' ? { top: v, bottom: v, left: v, right: v } : { top: +v?.top || 0, bottom: +v?.bottom || 0, left: +v?.left || 0, right: +v?.right || 0 })
  const p = pad(tr.padding)
  let need
  if (node.type === 'Label') {
    const lines = String(node.props.value).split('\n')
    need = { w: Math.max(...lines.map((l) => l.length)) * node.props.fontSize * 0.55, h: lines.length * node.props.fontSize * 1.2 }
  } else {
    const kids = node.children.filter((c) => c && c.type).map((c) => { const k = size(c), m = pad(c.props.uiTransform?.margin); return { w: k.w + m.left + m.right, h: k.h + m.top + m.bottom } })
    const row = tr.flexDirection !== 'column'
    const sum = (key) => kids.reduce((n, k) => n + k[key], 0), most = (key) => kids.reduce((n, k) => Math.max(n, k[key]), 0)
    need = { w: (row ? sum('w') : most('w')) + p.left + p.right, h: (row ? most('h') : sum('h')) + p.top + p.bottom }
  }
  return { w: typeof tr.width === 'number' ? tr.width : Math.max(need.w, typeof tr.minWidth === 'number' ? tr.minWidth : 0), h: typeof tr.height === 'number' ? tr.height : need.h }
}
let drawn = 0
for (const screen of SCREENS) {
  for (const place of [0, 1, 4, 14]) {
    for (const ship of [[0, 0, 0, 0], [1, 2, 0, 3]]) {
      const s = results(screen, place, { golden: 2, saved: RESULT.saved + '\n2 golden: each pays 5x kudos.' })
      Object.assign(s.ui.kudosHud, { synced: true, kudos: 340, ship })
      const [screenRoot] = find(s.everything(), (n) => n.props.uiTransform?.justifyContent === 'center' && n.props.uiTransform?.alignItems === 'center' && n.props.uiTransform?.height === '100%' && labels(n).includes('ROUND OVER'))
      const need = size({ ...screenRoot, props: { uiTransform: { flexDirection: 'row' } } })
      const what = `the results at ${screen.w}x${screen.h}, place ${place}, ship ${ship.join('')}`
      assert.ok(need.h <= screen.h, `${what}: ${need.h.toFixed(0)} px high`)
      // an upright phone is narrower than the two buttons were before any of this: the client is played on its side
      if (screen.page !== 'tall') assert.ok(need.w <= screen.w, `${what}: ${need.w.toFixed(0)} px wide`)
      drawn++
    }
  }
}
console.log(`PASS: the results carry the place, the gap and (on a desk screen) the week's ten with the pilot's row lit; ${drawn} results screens on ${SCREENS.length} screens fit`)

// ---- wiring ---------------------------------------------------------------------------------------------
const game = fs.readFileSync('src/client/game.ts', 'utf8')
assert.match(game, /room\.onMessage\('standing', \(data\) => \{\s*Object\.assign\(hud\.week, \{ place: data\.place, pilots: data\.pilots, best: data\.best, ahead: data\.ahead, aheadScore: data\.aheadScore, known: true, waiting: false \}\)/, 'the client keeps the standing for the results')
assert.match(game, /hud\.week\.known = false\s*hud\.week\.waiting = true\s*if \(run\.cows > 0 && !banked\) bankCows\(\)\s*else room\.send\('leaderboardGet', \{ v: 1 \}\)/, 'a finished round asks: by handing the round in, or, with no cows, by asking for the board')
assert.match(game, /hud\.week\.entries = data\.entries\.map/, 'and the ten on the results are the ten on the wall')
assert.match(game, /if \(phaseTime > 4\) hud\.week\.waiting = false/, 'it stops waiting')
console.log('PASS: the client asks where it stands as a round ends and keeps the answer (wiring only)')
