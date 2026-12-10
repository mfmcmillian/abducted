// The black hole is three painted pictures on five planes round a black ball (src/client/blackHole.ts,
// blackHoleShape.ts; tools/black-hole-art.py paints the pictures). The client cannot be seen from
// here, so this checks everything about it that can go wrong without being looked at: the pictures
// are what the planes expect, the planes are where the construction says, the two halves of the
// disc meet, and none of it is ever cut off by the star wall or pushed through the ship's glass.
const fs = require('fs'), zlib = require('zlib'), assert = require('node:assert/strict')
const { sandbox } = require('./lib/load.cjs')

// the scene's own maths library, bundled so node can run it
const bundle = require('esbuild').buildSync({ stdin: { contents: "export { Quaternion, Vector3 } from '@dcl/sdk/math'", resolveDir: process.cwd() }, bundle: true, format: 'cjs', write: false, logLevel: 'silent' })
const math = { exports: {} }
new Function('module', 'exports', bundle.outputFiles[0].text)(math, math.exports)
const { Quaternion, Vector3 } = math.exports

const { load } = sandbox({ Math })
const modules = { '@dcl/sdk/math': { Vector3 }, '../layout': 'src/layout.ts' }
const shape = load('src/client/blackHoleShape.ts', modules)
const layout = load('src/layout.ts', modules)
const shots = load('src/client/spaceShot.ts', modules)
const cosmos = load('src/shared/cosmos.ts', modules)
const { HOLE_SHAPE: S, halfUvs, halfPlacement, standOff, lookSize, PLANE_CORNERS } = shape
const { CENTER, DOME_RADIUS, STAR_WALL_RADIUS, SPACE_RADIUS } = layout
const TAU = Math.PI * 2
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')

/** A PNG's pixels (8 bit RGBA, not interlaced, which is what the painter writes). */
function png(file) {
  const b = fs.readFileSync(file)
  let p = 8, w = 0, h = 0
  const parts = []
  while (p < b.length) {
    const length = b.readUInt32BE(p), name = b.toString('latin1', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + length)
    if (name === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4)
      assert.deepEqual([data[8], data[9], data[12]], [8, 6, 0], `${file}: 8 bit RGBA, not interlaced`)
    } else if (name === 'IDAT') parts.push(data)
    p += 12 + length
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)), stride = w * 4, out = Buffer.alloc(stride * h)
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)]
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x]
      const a = x >= 4 ? out[y * stride + x - 4] : 0, up = y ? out[(y - 1) * stride + x] : 0, c = x >= 4 && y ? out[(y - 1) * stride + x - 4] : 0
      let r = v
      if (filter === 1) r = v + a
      else if (filter === 2) r = v + up
      else if (filter === 3) r = v + ((a + up) >> 1)
      else if (filter === 4) { const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c) }
      out[y * stride + x] = r & 255
    }
  }
  return { w, h, bytes: b.length, at: (x, y) => { const i = (y * w + x) * 4; return [out[i], out[i + 1], out[i + 2], out[i + 3]] } }
}

// ---- the painter and the scene agree on the shape ----
{
  const py = read('tools/black-hole-art.py')
  const value = (name) => Number(new RegExp(`^${name} = ([\\d.]+)`, 'm').exec(py)[1])
  for (const [name, key] of [['HORIZON', 'horizon'], ['DISC', 'disc'], ['HALO', 'halo'], ['ART', 'art'], ['TILT', 'tilt'], ['FAR', 'far'], ['INNER', 'inner']]) {
    assert.equal(value(name), S[key], `tools/black-hole-art.py ${name} is blackHoleShape.ts ${key}`)
  }
  assert.ok(S.inner > S.horizon + 0.5, 'the disc starts outside the ball, with a dark gap')
  console.log('PASS: the painter and the scene use the same numbers')
}

// ---- the pictures ----
let painted // metres from the middle that each picture is painted out to, at size 1
{
  const reach = { disc: 0, halo: 0 }
  for (const name of ['hole-disc.png', 'hole-rim.png']) {
    const img = png('images/space/' + name)
    assert.deepEqual([img.w, img.h], [1024, 1024], name)
    let solid = 0, hot = [0, 0, 0, 0], cool = [0, 0, 0, 0]
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const r = Math.hypot((x + 0.5) / img.w - 0.5, (y + 0.5) / img.h - 0.5), [cr, cg, cb, alpha] = img.at(x, y), metres = (r / S.art) * S.disc
      // a plane cuts a square out of the picture and turns it; whatever is outside this circle would slide out of the square
      if (r > S.art + 1.5 / img.w) assert.equal(alpha, 0, `${name}: nothing painted outside the turning circle (${x}, ${y})`)
      if (metres < S.inner - 0.35) assert.equal(alpha, 0, `${name}: nothing painted inside the gap round the ball (${x}, ${y})`)
      if (alpha > 128) solid++
      if (alpha > 8 && name === 'hole-disc.png') reach.disc = Math.max(reach.disc, metres)
      if (alpha > 150 && metres < S.inner + 0.6) { hot[0] += cr; hot[1] += cg; hot[2] += cb; hot[3]++ }
      if (alpha > 40 && metres > S.disc * 0.7) { cool[0] += cr; cool[1] += cg; cool[2] += cb; cool[3]++ }
    }
    assert.ok(solid > 20000, `${name}: there is a picture (${solid} solid pixels)`)
    assert.ok(hot[3] > 500 && hot[0] / hot[3] > 235 && hot[1] / hot[3] > 190, `${name}: white hot at the inner edge`)
    if (name === 'hole-disc.png') assert.ok(cool[3] > 500 && cool[2] / cool[3] > (cool[1] / cool[3]) * 2, 'the disc cools to violet at its edge')
  }
  const halo = png('images/space/hole-halo.png')
  assert.deepEqual([halo.w, halo.h], [1024, 1024])
  const polar = (q, angle) => { const r = ((q * S.horizon) / S.halo) * 0.5; return halo.at(Math.round((0.5 + r * Math.cos(angle)) * halo.w - 0.5), Math.round((0.5 - r * Math.sin(angle)) * halo.h - 0.5)) }
  for (let i = 0; i < halo.w; i++) for (const [x, y] of [[i, 0], [i, halo.h - 1], [0, i], [halo.w - 1, i]]) assert.equal(halo.at(x, y)[3], 0, 'the halo fades out before the edge of its square')
  for (let k = 0; k < 360; k++) {
    const angle = (k / 360) * TAU
    assert.equal(polar(0.9, angle)[3], 0, 'nothing painted over the ball')
    let ring = 0
    for (let q = 1; q <= 1.1; q += 0.005) ring = Math.max(ring, polar(q, angle)[3])
    assert.ok(ring > 230, `the photon ring is unbroken (${k} degrees: ${ring})`)
    for (let q = 1; q < 2.7; q += 0.02) if (polar(q, angle)[3] > 8) reach.halo = Math.max(reach.halo, q * S.horizon)
  }
  const band = (from, to) => { let sum = 0, n = 0; for (let d = from; d <= to; d += 2) { sum += polar(1.45, (d / 360) * TAU)[3]; n++ } return sum / n }
  assert.ok(band(60, 120) > 60 && band(60, 120) > band(240, 300) * 2, `the far side of the disc arches over the top (${band(60, 120).toFixed(0)} against ${band(240, 300).toFixed(0)} underneath)`)
  const total = ['hole-disc.png', 'hole-rim.png', 'hole-halo.png'].reduce((n, f) => n + fs.statSync('images/space/' + f).size, 0)
  assert.ok(total < 1.5e6, `three pictures, ${(total / 1024).toFixed(0)} KB`)
  assert.ok(!/^images/m.test(read('.dclignore')), 'and they ship with the scene')
  painted = reach
  console.log(`PASS: the pictures fit their planes (disc painted to ${reach.disc.toFixed(1)} m, halo to ${reach.halo.toFixed(1)} m, ${(total / 1024).toFixed(0)} KB)`)
}

// ---- turning the disc: the picture moves, the planes do not ----
{
  for (let k = 0; k < 3600; k++) {
    const angle = (k / 3600) * TAU, near = halfUvs(angle, true), far = halfUvs(angle, false)
    for (const uvs of [near, far]) {
      assert.equal(uvs.length, 16, 'both faces of the plane')
      assert.deepEqual(uvs.slice(8), uvs.slice(0, 8), 'the same picture on each')
      for (const v of uvs) assert.ok(v >= 0 && v <= 1, `never off the picture (${v} at ${k / 10} degrees)`)
    }
    // corner order, as the client's plane takes it: lower left, upper left, upper right, lower right
    const close = (a, b) => Math.abs(a - b) < 1e-12
    assert.ok(close(near[2], far[0]) && close(near[3], far[1]) && close(near[4], far[6]) && close(near[5], far[7]), 'the near half ends on the line the far half starts from')
    const mid = (uvs, i, j) => [(uvs[i * 2] + uvs[j * 2]) / 2 - 0.5, (uvs[i * 2 + 1] + uvs[j * 2 + 1]) / 2 - 0.5]
    const front = mid(near, 0, 3), back = mid(far, 1, 2), hinge = mid(near, 1, 2)
    assert.ok(Math.abs(Math.hypot(...front) - S.art) < 1e-12 && Math.abs(Math.hypot(...back) - S.art) < 1e-12, 'each half runs out to the rim')
    assert.ok(close(front[0], -back[0]) && close(front[1], -back[1]) && Math.hypot(...hinge) < 1e-12, 'on opposite sides of the middle')
  }
  const a = halfUvs(0, true), b = halfUvs(1, true)
  assert.ok(Math.abs(a[0] - b[0]) > 0.1 && Math.abs(a[1] - b[1]) > 0.1, 'and the picture does turn')
  console.log('PASS: the disc turns inside planes that stay still, and its two halves always meet')
}

// ---- drawn the way the client draws a plane ----
// The hole was once drawn as two straight bands with a square end each: the texture coordinates were in the
// order the SDK's documentation gives, the client's plane takes them in another, and each half came out turned
// over on its diagonal. This lays the coordinates on the client's own corners (PLANE_CORNERS, from its
// PlaneFactory.cs) and reads back which part of the disc is drawn at each point of each half.
{
  // the plane as built: its corners, and the two triangles of each face
  assert.equal(JSON.stringify(PLANE_CORNERS), '[[-0.5,-0.5],[-0.5,0.5],[0.5,0.5],[0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5],[-0.5,-0.5]]', 'the client\'s plane: unity-explorer PlaneFactory.cs')
  const TRIANGLES = [[0, 1, 2], [2, 3, 0], [4, 5, 6], [6, 7, 4]]
  /** The texture coordinate the client draws at (x, y) of the face seen from +Z (`front`) or from -Z. */
  const drawn = (uvs, x, y, front) => {
    for (const [i, j, k] of TRIANGLES.slice(front ? 2 : 0, front ? 4 : 2)) {
      const [ax, ay] = PLANE_CORNERS[i], [bx, by] = PLANE_CORNERS[j], [cx, cy] = PLANE_CORNERS[k]
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      const p = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det, q = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det, r = 1 - p - q
      if (p < -1e-9 || q < -1e-9 || r < -1e-9) continue
      return [p * uvs[i * 2] + q * uvs[j * 2] + r * uvs[k * 2], p * uvs[i * 2 + 1] + q * uvs[j * 2 + 1] + r * uvs[k * 2 + 1]]
    }
    throw new Error(`(${x}, ${y}) is not on the plane`)
  }
  const disc = png('images/space/hole-disc.png')
  const alpha = ([u, v]) => disc.at(Math.max(0, Math.min(disc.w - 1, Math.floor(u * disc.w))), Math.max(0, Math.min(disc.h - 1, Math.floor((1 - v) * disc.h))))[3]
  let points = 0
  for (const angle of [0, 0.7, 2.1, 3.9, 5.5]) {
    const co = Math.cos(angle), si = Math.sin(angle)
    for (const near of [true, false]) {
      const uvs = halfUvs(angle, near)
      for (const front of [true, false]) {
        for (let x = -0.5; x <= 0.5001; x += 0.05) for (let y = -0.5; y <= 0.5001; y += 0.05) {
          const [u, v] = drawn(uvs, Math.min(0.5, x), Math.min(0.5, y), front)
          // back out of the turn: (across, towards the viewer), each -1..1 over the disc
          const du = (u - 0.5) / S.art, dv = (v - 0.5) / S.art
          const across = du * co + dv * si, towards = -du * si + dv * co
          // seen from +Z the plane's +X is on the viewer's left; seen from -Z it is on their right
          const left = front ? x : -x
          assert.ok(Math.abs(across - -2 * left) < 1e-9, `across the plane is across the disc (${across.toFixed(3)} at x ${x.toFixed(2)})`)
          const want = near ? 0.5 - y : -0.5 - y
          assert.ok(Math.abs(towards - want) < 1e-9, `and up the plane is out from the hinge to the rim (${towards.toFixed(3)} at y ${y.toFixed(2)}, ${near ? 'near' : 'far'} half)`)
          points++
        }
        // so the two ends of a half are outside the disc, where nothing is painted: no square ends
        for (let y = -0.5; y <= 0.5001; y += 0.01) for (const x of [-0.5, 0.5]) {
          if (Math.abs(near ? 0.5 - y : -0.5 - y) < 0.03) continue // the one point where the rim touches the end, on the hinge
          assert.equal(alpha(drawn(uvs, x, Math.min(0.5, y), front)), 0, `nothing is drawn at the ${x < 0 ? '-X' : '+X'} end of the ${near ? 'near' : 'far'} half (y ${y.toFixed(2)}, turned ${angle})`)
        }
        // and the hinge is the line through the middle of the disc: the gap round the ball in the middle, the disc either side
        const hingeY = near ? 0.5 : -0.5
        assert.equal(alpha(drawn(uvs, 0, hingeY, front)), 0, 'the middle of the hinge is the gap the ball sits in')
        let lit = 0
        for (let x = -0.5; x <= 0.5; x += 0.005) if (alpha(drawn(uvs, x, hingeY, front)) > 128) lit++
        assert.ok(lit > 40, `the disc crosses the hinge either side of the ball (${lit} of 200 points solid)`)
      }
    }
  }
  // the order the documentation gives would fail this: it is what was shipped, and what the bands were
  const documented = (uvs) => [0, 3, 2, 1, 4, 7, 6, 5].flatMap((i) => [uvs[i * 2], uvs[i * 2 + 1]])
  let square = 0
  for (let y = -0.4; y <= 0.4; y += 0.01) if (alpha(drawn(documented(halfUvs(0, true)), -0.5, y, true)) > 128) square++
  assert.ok(square > 10, 'in the documented order one end of the near half is a slice across the disc: the square end that was seen')
  const blackHole = read('src/client/blackHole.ts')
  assert.ok((blackHole.match(/MeshRenderer\.setPlane\((entity|half\.entity), halfUvs\(/g) || []).length === 2, 'both places the halves are given their coordinates use halfUvs')
  console.log(`PASS: laid on the client's own plane, each half of the disc is the right way round (${points} points): rim at the outer edge, the hinge through the middle, and no square ends`)
}

// ---- where the planes are, worked out with the scene's own quaternions ----
function corners(near, lift) {
  const place = halfPlacement(near, lift), turn = Quaternion.fromEulerDegrees(place.pitch, 0, 0)
  const at = (x, y) => { const p = Vector3.rotate(Vector3.create(x * place.scale.x, y * place.scale.y, 0), turn); return { x: p.x + place.position.x, y: p.y + place.position.y, z: p.z + place.position.z } }
  return { lowerLeft: at(-0.5, -0.5), lowerRight: at(0.5, -0.5), upperRight: at(0.5, 0.5), upperLeft: at(-0.5, 0.5), normal: Vector3.rotate(Vector3.create(0, 0, 1), turn) }
}
{
  const tilt = (S.tilt * Math.PI) / 180, near = corners(true, 0), far = corners(false, 0)
  const is = (p, x, y, z, what) => assert.ok(Math.abs(p.x - x) < 1e-4 && Math.abs(p.y - y) < 1e-4 && Math.abs(p.z - z) < 1e-4, `${what}: ${JSON.stringify(p)}`)
  // +Z is towards the viewer, +Y up
  is(near.upperLeft, -S.disc, 0, 0, 'the near half hangs from the line across the middle')
  is(near.upperRight, S.disc, 0, 0, 'the near half hangs from the line across the middle')
  is(near.lowerLeft, -S.disc, -S.disc * Math.sin(tilt), S.disc * Math.cos(tilt), 'and comes down and out at the viewer, a true disc')
  is(far.lowerLeft, -S.disc, 0, 0, 'the far half stands on the same line')
  is(far.upperRight, S.disc, S.disc * Math.sin(tilt), -S.disc * S.far, 'as high as a true disc would look from the front, but leaning back only a little')
  assert.ok(near.normal.z > 0 && far.normal.z > 0, 'the same face of every plane is turned to the viewer, so the picture is the same way round on each')
  assert.ok(S.disc * Math.cos(tilt) > S.horizon * 2, 'the near half clears the front of the ball')
  is(corners(true, S.lift).upperLeft, -S.disc, 0, S.lift, 'the rim layer is the same shape, a little nearer')
  console.log('PASS: the planes are where the construction says')
}

// ---- it fits: never cut off by the star wall, never through the ship's glass ----
{
  const cargo = read('src/client/cargo.ts')
  const out = Number(/const HOLE_RHO = R \+ (\d+)\n/.exec(cargo)[1])
  assert.match(cargo, /return polar\(HOLE_RHO - standOff\(holeSize\), phi,/, 'the hole stands in from the wall by standOff')
  assert.match(cargo, /const size = grow \* lookSize\(holeSize\)/, 'and is drawn no bigger than fits')
  const sizes = cosmos.COSMOS_TIERS.map((mass) => cosmos.holeScale(mass))
  assert.ok(Math.max(...sizes) > S.biggest, 'the cosmos can ask for more than fits, so the cap matters')
  let checked = 0, nearestWall = Infinity, nearestGlass = Infinity
  for (const asked of sizes) {
    const size = lookSize(asked), rho = SPACE_RADIUS + out - standOff(asked)
    for (const y of [12.5, 15.5]) {
      const hole = Vector3.create(CENTER.x, y, CENTER.z + rho)
      const viewers = [shots.feedingCamera(hole, size)]
      for (let r = 0; r <= DOME_RADIUS - 0.5; r += 2.95) for (let a = 0; a < TAU; a += 0.25) for (const eye of [1, 5]) viewers.push(Vector3.create(CENTER.x + r * Math.sin(a), eye, CENTER.z + r * Math.cos(a)))
      for (const viewer of viewers) {
        // blackHole.ts updateHoleLook
        const face = Quaternion.lookRotation(Vector3.normalize(Vector3.subtract(viewer, hole)), Vector3.Up())
        const world = (x, yy, z) => Vector3.add(hole, Vector3.rotate(Vector3.create(x * size, yy * size, z * size), face))
        const see = (p) => { const r = Math.hypot(p.x - CENTER.x, p.z - CENTER.z); nearestWall = Math.min(nearestWall, STAR_WALL_RADIUS - r); nearestGlass = Math.min(nearestGlass, r - DOME_RADIUS); checked++ }
        const tilt = (S.tilt * Math.PI) / 180
        for (let k = 0; k < 48; k++) {
          const co = Math.cos((k / 48) * TAU), si = Math.sin((k / 48) * TAU)
          see(world(co * painted.halo, si * painted.halo, 0))
          const across = co * painted.disc, towards = si * painted.disc
          see(towards >= 0 ? world(across, -towards * Math.sin(tilt), towards * Math.cos(tilt)) : world(across, -towards * Math.sin(tilt), towards * S.far))
        }
        // the ball, front and back
        see(world(0, 0, S.horizon)); see(world(0, 0, -S.horizon))
      }
    }
  }
  assert.ok(nearestWall > 0.3, `every painted part stays in front of the star wall for everyone on the deck and for the feeding shot (closest ${nearestWall.toFixed(2)} m)`)
  assert.ok(nearestGlass > 4, `and clear of the ship's glass (closest ${nearestGlass.toFixed(1)} m)`)
  console.log(`PASS: the hole fits between the glass and the star wall at every size (${checked} points, ${nearestWall.toFixed(1)} m from the wall, ${nearestGlass.toFixed(1)} m from the glass)`)
}

// ---- wiring ----
{
  const look = read('src/client/blackHole.ts'), cargo = read('src/client/cargo.ts'), first = read('src/client/firstLaunch.ts')
  assert.match(look, /Material\.setBasicMaterial\(ball, \{ diffuseColor: Color4\.Black\(\)/, 'the ball is unlit black: no light in the scene can tint it')
  assert.match(look, /emissiveTexture: texture,\n\s*albedoColor: Color4\.Black\(\),[^]*?transparencyMode: MaterialTransparencyMode\.MTM_ALPHA_BLEND/, 'the pictures glow in their own colours and are see-through where they are not painted')
  const glow = /const GLOW = \{ disc: ([\d.]+), rim: ([\d.]+), halo: ([\d.]+) \}/.exec(look).slice(1).map(Number)
  assert.ok(glow.every((g) => g >= 1 && g <= 1.6), 'bright enough to glow, not so bright the client bleaches it white (the old disc was 2.5 and came out pale pink)')
  for (const name of ['hole-disc.png', 'hole-rim.png', 'hole-halo.png']) assert.ok(look.includes(`'${name}'`) && fs.existsSync('images/space/' + name), name)
  assert.match(look, /shot\.parent === ROOT\) return shot\.position/, 'a cinematic camera is faced, not the avatar it left behind')
  assert.match(cargo, /const look = createHoleLook\(root\)/)
  assert.match(cargo, /updateHoleLook\(h\.look, dt, pos\)/)
  assert.ok(!/setCylinder|alignY/.test(cargo), 'the flat disc is gone')
  assert.match(cargo, /holeSpare = createHoleEntities\(\)\n\s*room\.onMessage\('blackHole'/, 'built at the start, so the pictures are loaded before the first pass')
  assert.match(first, /const look=createHoleLook\(hole\)/, 'the hole a first cow is delivered to is the same one')
  assert.match(first, /updateHoleLook\(s\.look,dt,s\.end\)/)
  assert.match(first, /engine\.removeEntityWithChildren\(s\.hole\)/, 'and all of it is cleared away afterwards')
  console.log('PASS: both black holes in the scene are built from the look')
}
