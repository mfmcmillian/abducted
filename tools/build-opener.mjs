// Builds what the opening (src/shared/opener.ts, src/client/startScreen.tsx) plays and shows:
//
//   node tools/build-opener.mjs
//
// Sound: renders the narrator's five lines and the four effects in tools/opener-audio.json with
// ElevenLabs (tools/elevenlabs.mjs; lines already in sounds/auditions/opener-raw are not rendered
// again), then trims the silence off both ends, levels the voice, brings each effect's loudest moment
// to 6 dB under full (the encoder overshoots a sharp sound by 2 or 3) and writes mono 96 kbit/s mp3s to sounds/opener/. Pictures: cuts the three exhibits, the start screen's key art and the anchor the news is drawn over down from the originals in promo/ to
// 1280 x 720 JPEGs in images/opening/, the three exhibits (photographs) in grey. Prints each clip's length:
// those are the numbers the shots in src/shared/opener.ts are timed to (tests/opener.cjs checks them).
// Needs ffmpeg and ffprobe on PATH.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync } from 'node:fs'

const RAW = 'sounds/auditions/opener-raw', OUT = 'sounds/opener', ART = 'images/opening'
for (const dir of [RAW, OUT, ART]) mkdirSync(dir, { recursive: true })
execFileSync('node', ['tools/elevenlabs.mjs', 'tools/opener-audio.json', RAW], { stdio: 'inherit' })

const trim = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.08,areverse'
for (const line of JSON.parse(readFileSync('tools/opener-audio.json', 'utf8'))) {
  const out = `${OUT}/${line.name}.mp3`
  const raw = `${RAW}/${line.name}.mp3`
  // a voice is levelled to the same loudness as the scene's other lines; an effect is too short for that
  // measure, so its peak is read and brought to -6 dB
  let filter = `${trim},highpass=f=90,loudnorm=I=-16:TP=-1.5:LRA=11`
  if (line.sfx) {
    const heard = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString()
    const peak = Number(heard.match(/max_volume: (-?[\d.]+) dB/)[1])
    filter = `volume=${(-6 - peak).toFixed(1)}dB,${trim},highpass=f=40,afade=t=in:d=0.005`
    console.log(`${line.name}: peak ${peak} dB`)
  }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', filter, '-ar', '44100', '-ac', '1', '-b:a', '96k', out])
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString())
  console.log(`${out}  ${seconds.toFixed(2)} s  ${(statSync(out).size / 1024).toFixed(0)} KB`)
}

// [from, to, grey, cut]. The anchor's plate is cut in from the left: the studio it was generated in had a poster with letters on it there.
const SHOTS = [
  ['promo/gazette/field-original.jpg', 'field', true],
  ['promo/gazette/truck-original.jpg', 'truck', true],
  ['promo/opening/exhibit-c-original.jpg', 'feeding', true],
  ['promo/keyart-no-text.jpg', 'ship', false],
  ['promo/opening/anchor-original.jpg', 'anchor', false, 'crop=iw*0.902:ih*0.902:iw*0.098:ih*0.015,']
]
for (const [from, name, grey, cut = ''] of SHOTS) {
  const out = `${ART}/${name}.jpg`
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, '-vf', `${cut}scale=1280:720:flags=lanczos${grey ? ',format=gray' : ''}`, '-q:v', grey ? '7' : '5', out])
  console.log(`${out}  ${(statSync(out).size / 1024).toFixed(0)} KB`)
}
