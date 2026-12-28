// Free, local AI voiceover with Kokoro (Apache-2.0 open model, runs on the CPU, no account).
// One WAV per script line + src/durations.json. Videos using it must carry an "AI voice" label.
// Usage: node tts.mjs [voice] [speed]   e.g. node tts.mjs af_heart 1.1
import { KokoroTTS } from 'kokoro-js'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { forSpeech } from './pronounce.mjs'

const [voice = 'af_heart', speed = '1.1'] = process.argv.slice(2)
const { videos } = JSON.parse(readFileSync('scripts.json', 'utf8'))
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })
mkdirSync('public/vo', { recursive: true })
const durations = {}
for (const v of videos) {
  durations[v.id] = []
  for (const [i, line] of v.lines.entries()) {
    const a = await tts.generate(forSpeech(line.say), { voice, speed: Number(speed) })
    a.save(`public/vo/${v.id}-${i}.wav`)
    durations[v.id].push(Math.round((a.audio.length / a.sampling_rate) * 1000) / 1000)
  }
  console.log(v.id, durations[v.id].join(', '), 's')
}
writeFileSync('src/durations.json', JSON.stringify(durations, null, 2) + '\n')
