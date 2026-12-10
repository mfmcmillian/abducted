// npm test: every script in tests/ plus the wearable draw test, one after another.
// A script fails by exiting non-zero; its output is shown either way.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process')
const root = path.resolve(__dirname, '..')
const scripts = fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.cjs')).sort().map((f) => path.join('tests', f))
scripts.push(path.join('tools', 'test-upgrade.cjs'))
let failed = 0
for (const script of scripts) {
  const run = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' })
  const ok = run.status === 0
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${script}`)
  const out = (run.stdout + run.stderr).trim()
  if (out) console.log(out.split('\n').map((line) => '       ' + line).join('\n'))
}
console.log(failed ? `\n${failed} of ${scripts.length} test scripts failed` : `\nall ${scripts.length} test scripts passed`)
process.exitCode = failed ? 1 : 0
