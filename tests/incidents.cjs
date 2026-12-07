const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
function load(file) {
 const box = { exports: {} }
 vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, box)
 return box.exports
}
const { createClassificationPicker } = load('src/shared/classification.ts')
let rolls = [0.2, 0.19, 0, 0.1, 0, 0.1, 0.99]
const pick = createClassificationPicker(() => { assert.ok(rolls.length); return rolls.shift() })
assert.equal(pick(1000), -1, '20 percent boundary must not trigger')
assert.equal(pick(1001), 0)
for (let i=0;i<100;i++) assert.equal(pick(1001), -1, 'burst launches must respect cooldown')
assert.equal(pick(121000), -1, 'cooldown includes last millisecond')
assert.equal(pick(121001), 1, 'no consecutive repeated variant')
assert.equal(pick(241001), 2)
assert.equal(rolls.length, 0)
const { MISSING_TIME: ep, MISSING_TIME_JUMP: jump } = load('src/client/missingTime.ts')
assert.ok(fs.existsSync(ep.src))
assert.ok(ep.seconds > 10 && ep.seconds < 20)
assert.equal(ep.cues[1].at, jump)
assert.ok(ep.cues.every((c,i) => c.at >= 0 && c.at+c.seconds <= ep.seconds && (!i || c.at > ep.cues[i-1].at)))
const lines = JSON.parse(fs.readFileSync('tools/incident-lines.json','utf8'))
for (const l of lines) { assert.ok(fs.existsSync('sounds/incidents/'+l.name+'.mp3')); assert.ok(!(l.text || '').includes(String.fromCharCode(8212))) }
for (const c of ep.cues) assert.ok(!c.text.includes(String.fromCharCode(8212)))
console.log('PASS: chance boundary, burst cooldown, cooldown expiry, no repeats, tape cues, audio assets, no em dashes')
