// Community bat signals: the timing and the words (src/shared/batSignals.ts) and the wiring.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict'), ts = require('typescript')
const read = (f) => fs.readFileSync(f, 'utf8')
const source = read('src/shared/batSignals.ts')
const b = {}
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { exports: b })

// ---- Disclosure in two weeks: counts a fortnight down, postpones, starts again ----
const D = b.DISCLOSURE
const start = D.sinceMs + 1000 * D.periodSeconds * 1000 // the first instant of cycle 1000
const at = (seconds) => b.disclosureState(start + seconds * 1000)
assert.equal(at(0).postponed, false)
assert.equal(Math.round(at(0).left), 14 * 86400, 'a cycle opens with two weeks on the board')
assert.equal(at(0).count, 1000)
const running = D.periodSeconds - D.postponedSeconds
let previous = Infinity
for (let s = 0; s < running; s += 0.25) {
  const state = at(s)
  assert.equal(state.postponed, false)
  assert.ok(state.left < previous, 'the countdown only ever goes down inside a cycle')
  previous = state.left
}
assert.ok(Math.abs(at(running - 5).left - 5) < 1e-6, 'the last seconds tick in real time')
assert.ok(at(running - 0.01).left < 0.02, 'it does reach zero')
assert.deepEqual({ ...at(running) }, { postponed: true, left: 0, count: 1001 }, 'then it is postponed, and the count goes up')
assert.equal(at(D.periodSeconds - 0.01).postponed, true)
assert.equal(at(D.periodSeconds).postponed, false, 'and the next fortnight starts')
assert.equal(at(D.periodSeconds).count, 1001)
// same answer for everyone: nothing but the clock goes in
assert.deepEqual({ ...b.disclosureState(start + 123456) }, { ...b.disclosureState(start + 123456) })
assert.ok(D.postponedSeconds >= 8 && D.postponedSeconds <= 20, 'the postponement is a short, clippable beat')
assert.equal(b.formatDisclosure(14 * 86400), '14d 00h 00m 00s')
assert.equal(b.formatDisclosure(86400 + 3600 + 61), '01d 01h 01m 01s')
assert.equal(b.formatDisclosure(-3), '00d 00h 00m 00s')
assert.equal(b.formatCount(5221304), '5,221,304')
assert.equal(b.formatCount(999), '999')
assert.equal(b.formatCount(1000), '1,000')
console.log('PASS: disclosure countdown falls, reaches zero, postpones by two weeks and restarts')

// ---- Roswell crate: entries unlock with the cosmos tier and cycle ----
assert.equal(b.archiveUnlocked(-1), 1)
assert.equal(b.archiveUnlocked(0), 1)
assert.equal(b.archiveUnlocked(2), 3)
assert.equal(b.archiveUnlocked(99), b.ARCHIVE_ENTRIES.length)
let step = b.archiveStep(-1, 0)
assert.equal(step.entry, b.ARCHIVE_ENTRIES[0])
step = b.archiveStep(step.cursor, 0)
assert.equal(step.entry, b.ARCHIVE_SEALED, 'locked entries answer with the sealed notice')
step = b.archiveStep(step.cursor, 0)
assert.equal(step.entry, b.ARCHIVE_ENTRIES[0], 'and the archive starts over')
const seen = []
let cursor = -1
for (let i = 0; i < b.ARCHIVE_ENTRIES.length + 1; i++) {
  const s = b.archiveStep(cursor, 99)
  cursor = s.cursor
  seen.push(s.entry)
}
// compared one by one: the entries live in the vm context, so the arrays have different prototypes
assert.equal(seen.length - 1, b.ARCHIVE_ENTRIES.length)
for (let i = 0; i < b.ARCHIVE_ENTRIES.length; i++) assert.equal(seen[i], b.ARCHIVE_ENTRIES[i], 'a fully declassified archive reads every entry in order')
assert.equal(seen[seen.length - 1], b.ARCHIVE_ENTRIES[0], 'with no sealed notice left')
assert.ok(b.archiveStep(4, 1).entry, 'a cursor left over from a higher tier still lands on an entry')
console.log('PASS: archive entries unlock by tier, cycle, and seal what is still locked')

// ---- Tic Tac / FLIR: a short overlay with a line for every moment of it ----
assert.ok(b.FLIR.seconds >= 8 && b.FLIR.seconds <= 20)
assert.equal(b.flirLine(-0.1), '')
assert.equal(b.flirLine(b.FLIR.seconds), '')
for (let s = 0; s < b.FLIR.seconds; s += 0.1) assert.ok(b.flirLine(s), 'no silent gap at ' + s)
assert.equal(b.flirLine(0), b.FLIR.lines[0].text)
assert.ok(b.FLIR.lines.some((l) => l.text === 'WHAT AM I SEEING?'))
assert.ok(b.FLIR.boltAt < b.FLIR.lines[b.FLIR.lines.length - 1].at, 'the capsule leaves before the log gives up on it')

// ---- ayy lmao: the exact phrase, on a cooldown ----
assert.equal(b.GREY.line, 'ayy lmao')
assert.ok(b.GREY.cooldownSeconds >= 120)
console.log('PASS: FLIR captions cover the shot; the Grey says exactly "ayy lmao"')

// ---- house rules for every new line ----
const client = read('src/client/batSignals.ts')
for (const [name, text] of [['shared', source], ['client', client]]) assert.ok(!text.includes('\u2014'), name + ' bat signals: no em dashes')

// ---- wiring ----
assert.match(read('src/index.ts'), /createBatSignals\(\)/)
assert.match(client, /export function createBatSignals\(\) \{\s*createDisclosureBoard\(\)\s*createArchiveCrate\(\)\s*createGrey\(\)/)
assert.match(client, /text: GREY\.line/, 'the caption is the shared phrase, not a translated copy')
assert.ok(!/t\(GREY\.line\)/.test(client))
assert.ok(!/MainCamera\.createOrReplace|InputModifier|room\.send/.test(client), 'dome bat signals never take the camera, lock the player or talk to the server')
const zoom = read('src/client/earthZoom.ts')
assert.match(zoom, /flirUi\.t = z\.phase === 'fly' && !z\.porchDone \? z\.t - FLIR\.from : -1/)
assert.match(zoom, /function finishZoom\(\)[\s\S]*?flirUi\.t = -1[\s\S]*?\n}/, 'a skipped zoom takes the overlay with it')
const ui = read('src/client/ui.tsx')
assert.match(ui, /<FlirOverlay \/>\s*<ZoomOverlay \/>/, 'the white-out and the skip hint draw over the tracker')
assert.match(read('src/client/cargo.ts'), /destroy: \(\) => \{\s*removeFloating\(id\)\s*for \(const f of vaporisedListeners\) f\(\)/)
console.log('PASS: bat signals are wired in and stay out of the game state')

// ---- their sound and their models ----
const exists = (f) => fs.existsSync(f) && fs.statSync(f).size > 1000
const sfx = read('src/client/sfx.ts')
const clips = [...sfx.matchAll(/'(sounds\/signals\/[\w-]+\.mp3)'/g)].map((m) => m[1])
assert.ok(clips.length >= 15, 'every signal clip is listed in SFX')
for (const clip of clips) assert.ok(exists(clip), clip + ' is in the build')
// one recording per archive entry, in order, plus the sealed notice; the words are the subtitle's words
const lines = JSON.parse(read('tools/signal-audio.json'))
const spoken = (text) => text.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(one|two|three|four|five|nineteen|forty|seven|to)\b/g, ' ').replace(/\s+/g, ' ').trim()
b.ARCHIVE_ENTRIES.forEach((entry, i) => {
  assert.ok(sfx.includes(`'sounds/signals/archive-${i + 1}.mp3'`))
  const line = lines.find((l) => l.name === 'archive-' + (i + 1))
  assert.equal(spoken(line.text), spoken(entry.text.replace(/\d+/g, ' ')), 'archive recording ' + (i + 1) + ' says what its subtitle says')
})
assert.equal(spoken(lines.find((l) => l.name === 'archive-sealed').text), spoken(b.ARCHIVE_SEALED.text))
assert.match(client, /const ARCHIVE_SECONDS = \[[\d., ]+\]/)
assert.equal(client.match(/const ARCHIVE_SECONDS = \[([\d., ]+)\]/)[1].split(',').length, b.ARCHIVE_ENTRIES.length, 'a duration for every archive recording')
assert.match(client, /entry < 0 \? SFX\.archiveSealed : SFX\.archive\[entry\]/)
// spatial only: a bat signal never plays ship-wide over a round
assert.ok(!/playGlobal|global: true/.test(client), 'dome bat signals are heard where they are, not everywhere')
assert.match(client, /s\.postponed && hud\.mode === 'hidden' && !zoomUi\.active\) playAt\(SFX\.disclosurePostponed/)
assert.match(client, /playAt\(SFX\.greyGiggle/)
// the FLIR operator speaks his two captions, and a skip silences him
assert.match(zoom, /flirSound\(flirUi\.t\)/)
assert.match(zoom, /function finishZoom\(\)[\s\S]*?flirSound\(-1\)[\s\S]*?\n}/)
assert.equal(b.FLIR.lines[3].text, 'WHAT AM I SEEING?')
assert.match(b.FLIR.lines[4].text, /^LOCK LOST/)
assert.match(zoom, /\[lines\[3\]\.at, SFX\.flirWhat\], \[lines\[4\]\.at, SFX\.flirLost\]/)
// models: slimmed, in the build, and the raw Meshy output is not
for (const model of ['models/signals/grey.glb', 'models/signals/crate-1947.glb', 'models/cow-gold.glb']) {
  assert.ok(exists(model), model)
  assert.ok(fs.statSync(model).size < 600000, model + ' is slimmed for the scene')
  assert.ok(client.includes(model) || read('src/client/game.ts').includes(model), model + ' is used')
}
const ignore = read('.dclignore').split(/\r?\n/)
assert.ok(ignore.includes('tools'), 'raw models and build scripts stay out of the deployment')
console.log('PASS: every signal has its sound and its model, spatial only, with the words matching the subtitles')
