// Golden cow: models/cow.glb with its one material turned to gold. Same mesh, same atlas
// (the hide pattern shows through the tint), so the two models stay in step.
//   node tools/build-gold-cow.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync('models/cow.glb')
if (src.readUInt32LE(0) !== 0x46546c67) throw new Error('models/cow.glb is not a GLB')
const jsonLength = src.readUInt32LE(12)
if (src.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first chunk is not JSON')
const gltf = JSON.parse(src.subarray(20, 20 + jsonLength).toString('utf8'))
const rest = src.subarray(20 + jsonLength) // the BIN chunk, untouched

if (gltf.materials.length !== 1) throw new Error(`expected one material, found ${gltf.materials.length}`)
const material = gltf.materials[0]
material.name = 'Golden_Cow'
material.pbrMetallicRoughness = {
  ...material.pbrMetallicRoughness,
  baseColorFactor: [1, 0.74, 0.18, 1],
  metallicFactor: 0.35,
  roughnessFactor: 0.34
}
// lit from within, so it reads as gold in the dark pasture and out among the stars
material.emissiveFactor = [0.5, 0.32, 0.04]

let json = Buffer.from(JSON.stringify(gltf), 'utf8')
const pad = (4 - (json.length % 4)) % 4
if (pad) json = Buffer.concat([json, Buffer.alloc(pad, 0x20)])

const header = Buffer.alloc(20)
header.writeUInt32LE(0x46546c67, 0)
header.writeUInt32LE(2, 4)
header.writeUInt32LE(20 + json.length + rest.length, 8)
header.writeUInt32LE(json.length, 12)
header.writeUInt32LE(0x4e4f534a, 16)
writeFileSync('models/cow-gold.glb', Buffer.concat([header, json, rest]))
console.log(`models/cow-gold.glb ${((20 + json.length + rest.length) / 1024).toFixed(0)} KB`)
