// Generates models/plaza.glb: the 192 x 192 m night field and the crop-circle floor art
// inside the closed dome.
//
// Centred on the local origin; the scene places it at CENTER (96, 0, 96).
// Nodes:
//   SpaceGround - starfield plane at world Y=0 (local Y=-10 under the lifted ROOT)
//   CropGlow  - thin emissive rings tracing the formations and inner wall
//
//
// Run: node tools/build-plaza.mjs

import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MeshBuf, buildGlb, emissiveMaterial } from './glb.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT = resolve(__dirname, '..', 'models', 'plaza.glb')

const DOME_RADIUS = 30 // keep in sync with build-dome.mjs RADIUS
const Y_GLOW = 0.055
const SPACE_GROUND_Y = -10

const spaceGround = new MeshBuf('SpaceGround', 0)
spaceGround.quad([-96, SPACE_GROUND_Y, -96], [-96, SPACE_GROUND_Y, 96], [96, SPACE_GROUND_Y, 96], [96, SPACE_GROUND_Y, -96], [0, 1, 0])

const glow = new MeshBuf('CropGlow', 1)

// Ring around the central diorama.
glow.annulus(0, 0, 12.8, 13.2, Y_GLOW, 128)

// Inner wall ring.
glow.annulus(0, 0, DOME_RADIUS - 1.2, DOME_RADIUS - 0.7, Y_GLOW, 192)

const materials = [
  {
    name: 'SpaceGround',
    pbrMetallicRoughness: { baseColorFactor: [0.01, 0.01, 0.02, 1], metallicFactor: 0, roughnessFactor: 1 }
  },
  emissiveMaterial('CropGlow', [0.3, 1.0, 0.6], 2)
]

const glb = buildGlb([spaceGround, glow], materials, 'Plaza', 'abducted-dome build-plaza.mjs')
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, glb)
console.log(`wrote ${OUT} (${(glb.length / 1024).toFixed(1)} KB) tris: space ground ${spaceGround.triCount}, glow ${glow.triCount}`)
