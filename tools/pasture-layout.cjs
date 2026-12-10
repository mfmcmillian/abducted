// Prints src/client/pastureLayout.ts as JSON, so tools that are not TypeScript (tools/pasture-art.py,
// which paints the ground, and tools/pasture-preview.py, which renders the place in Blender) work
// from the same numbers the scene does.
//
//   node tools/pasture-layout.cjs
const path = require('path')
const { sandbox } = require('../tests/lib/load.cjs')
const { load } = sandbox({ Math })
const layout = load(path.join(__dirname, '..', 'src', 'client', 'pastureLayout.ts'), {})
const h = layout.PASTURE.horizon
process.stdout.write(JSON.stringify({
  pasture: layout.PASTURE,
  landmarks: layout.LANDMARKS,
  lights: layout.LIGHTS,
  pools: layout.POOLS,
  poles: layout.POLES,
  fence: layout.FENCE,
  built: layout.BUILT,
  panels: Array.from({ length: h.panels }, (_, i) => layout.horizonPanel(i))
}))
