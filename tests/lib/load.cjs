// Loads TypeScript sources into one vm context with stubbed imports, for the server tests.
const fs = require('fs'), vm = require('vm'), path = require('path'), ts = require('typescript')

/**
 * `globals` are the names the code sees (Date, fetch, console, ...). Returns `load(file, modules)`:
 * `modules` maps an import specifier to either a stub object or a path to load for real.
 * Target ES2020, so `for...of` over a Map or Set iterates (ES5 output silently does not).
 */
function sandbox(globals = {}) {
  const context = vm.createContext({ console: { log() {} }, setTimeout, clearTimeout, ...globals })
  const loaded = new Map()
  const load = (file, modules = {}) => {
    const full = path.resolve(file)
    if (loaded.has(full)) return loaded.get(full)
    // .tsx: JSX becomes ReactEcs.createElement calls, so a test can stub react-ecs and read the tree
    const jsx = full.endsWith('.tsx') ? { jsx: ts.JsxEmit.React, jsxFactory: 'ReactEcs.createElement' } : {}
    const js = ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, ...jsx } }).outputText
    const exports = {}
    loaded.set(full, exports)
    const require = (name) => {
      if (!(name in modules)) throw new Error(`${file} imports ${name}, which the test does not provide`)
      return typeof modules[name] === 'string' ? load(modules[name], modules) : modules[name]
    }
    vm.runInContext(`(function (exports, require) {${js}\n})`, context, { filename: full })(exports, require)
    return exports
  }
  return { load, context }
}

/** Let every pending promise chain in the scene code run. */
const flush = async () => { for (let i = 0; i < 30; i++) await new Promise((resolve) => setImmediate(resolve)) }

module.exports = { sandbox, flush }
