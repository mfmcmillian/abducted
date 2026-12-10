// The tape recorder's own noises (src/client/radio.ts): the play key going down, the stop key
// coming up, the cassettes being gone through on the bench.
//
//   node tools/build-tape-sounds.mjs
//
// Renders the effects in tools/tape-audio.json with ElevenLabs (tools/elevenlabs.mjs; ones already
// in sounds/auditions/tapes-raw are not rendered again), trims the silence off both ends, brings
// each one's loudest moment to 6 dB under full and writes mono 96 kbit/s mp3s to sounds/tapes/.
// The tapes themselves are tools/build-radio.mjs. Needs ffmpeg and ffprobe on PATH.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync } from 'node:fs'

const RAW = 'sounds/auditions/tapes-raw', OUT = 'sounds/tapes'
for (const dir of [RAW, OUT]) mkdirSync(dir, { recursive: true })
execFileSync('node', ['tools/elevenlabs.mjs', 'tools/tape-audio.json', RAW], { stdio: 'inherit' })

const trim = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.08,areverse'
for (const line of JSON.parse(readFileSync('tools/tape-audio.json', 'utf8'))) {
  const raw = `${RAW}/${line.name}.mp3`, out = `${OUT}/${line.name}.mp3`
  const heard = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', raw, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString()
  const peak = Number(heard.match(/max_volume: (-?[\d.]+) dB/)[1])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-af', `volume=${(-6 - peak).toFixed(1)}dB,${trim},highpass=f=40,afade=t=in:d=0.005`, '-ar', '44100', '-ac', '1', '-b:a', '96k', out])
  const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString())
  console.log(`${out}  ${seconds.toFixed(2)} s  ${(statSync(out).size / 1024).toFixed(0)} KB  (peak was ${peak} dB)`)
}
