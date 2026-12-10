// The herd game's announcer (src/client/game.ts): a voice that calls a drop of two cows or more,
// DOUBLE, TRIPLE, QUAD, FULL HERD, as the HUD names it.
//
//   node tools/build-announcer.mjs            render, master, and ship take a
//   node tools/build-announcer.mjs b          ship take b instead (the takes are voices: tools/announcer-audio.json)
//   node tools/build-announcer.mjs a --check  also print what a speech-to-text model hears in each clip
//
// Renders the lines in tools/announcer-audio.json with ElevenLabs (tools/elevenlabs.mjs; ones
// already in sounds/auditions/announcer-raw are not rendered again). Each is trimmed, given a
// little weight and a short hall behind it, limited, and written as a mono 96 kbit/s mp3 to
// sounds/auditions/announcer/ (every take, to listen to) and, for the take that ships, to
// sounds/announcer/. Needs ffmpeg and ffprobe on PATH.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'

const RAW = 'sounds/auditions/announcer-raw', ALL = 'sounds/auditions/announcer', OUT = 'sounds/announcer'
const args = process.argv.slice(2)
const ship = args.find((a) => /^[a-z]$/.test(a)) ?? 'a'
const check = args.includes('--check')
for (const dir of [RAW, ALL, OUT]) mkdirSync(dir, { recursive: true })
execFileSync('node', ['tools/elevenlabs.mjs', 'tools/announcer-audio.json', RAW], { stdio: 'inherit' })

/** What a speech-to-text model makes of a clip: a check that the word is the word, not of how it sounds. */
async function heard(file) {
  const env = readFileSync('C:/Users/matth/GitHub/koa-bots/bots/.env', 'utf8')
  const key = env.match(/^ELEVENLABS_API_KEY=(.*)$/m)?.[1]?.trim()
  const form = new FormData()
  form.append('model_id', 'scribe_v1')
  form.append('file', new Blob([readFileSync(file)], { type: 'audio/mpeg' }), 'clip.mp3')
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key }, body: form })
  if (!res.ok) return `(not checked: ${res.status})`
  return (await res.json()).text
}

const trim = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse'
// weight under the voice, then room for the hall to ring out in, then the hall, then a ceiling
const master = 'highpass=f=70,bass=g=4:f=120,apad=pad_dur=0.4,aecho=0.8:0.55:70|140:0.22|0.1,alimiter=limit=0.9:level=disabled'
for (const line of JSON.parse(readFileSync('tools/announcer-audio.json', 'utf8'))) {
  const raw = `${RAW}/${line.name}.mp3`, out = `${ALL}/${line.name}.mp3`
  // the hall takes level off, so the loudest moment is brought to 1.5 dB under full after it, and
  // what is left of the padding once the hall has died away is cut
  const wet = `${RAW}/_wet.wav`
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `${trim},${master}`, '-ar', '44100', '-ac', '1', wet])
  const peak = Number(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', wet, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString().match(/max_volume: (-?[\d.]+) dB/)[1])
  const tail = 'areverse,silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.02,afade=t=in:d=0.05,areverse'
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wet, '-af', `volume=${(-1.5 - peak).toFixed(1)}dB,${tail},afade=t=in:d=0.005`, '-b:a', '96k', out])
  rmSync(wet)
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString())
  const said = check ? `  heard: "${await heard(raw)}"` : ''
  let shipped = ''
  if (line.name.startsWith(ship + '-')) {
    const to = `${OUT}/${line.name.slice(2)}.mp3`
    copyFileSync(out, to)
    shipped = `  -> ${to}`
  }
  console.log(`${out}  ${seconds.toFixed(2)} s  ${(statSync(out).size / 1024).toFixed(0)} KB${said}${shipped}`)
}
