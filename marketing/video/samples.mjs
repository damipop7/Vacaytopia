// Voice audition: one test line in several Kokoro voices -> samples/<set>/<voice>.wav (gitignored)
// node samples.mjs            calm set (round 1)
// node samples.mjs hype       upbeat set: punchier line, faster, more voices
import { mkdirSync } from 'node:fs'
// kokoro-js is loaded only when run, so tests can import SETS

// "Veetopia" = how the voice says Vtopia
// kokoro-js has its own package.json here (marketing/video). A variable, not a string,
// so Vite in the root test run never tries to resolve it (CI has no marketing deps).
const TTS_PACKAGE = 'kokoro-js'

export const SETS = {
  calm: {
    speed: 1.1,
    text: "Got Chiefs tickets? Eat here before the game. Plan your whole game day on Veetopia. It's free.",
    voices: ['af_heart', 'af_bella', 'af_nicole', 'am_michael', 'am_puck', 'am_fenrir'],
  },
  // Kokoro has no emotion knob: energy comes from short lines, exclamation marks and speed.
  hype: {
    speed: 1.2,
    text: "Okay, Chiefs fans! Before the game? Eat here. Trust me! Plan your whole game day on Veetopia. And it's free!",
    voices: ['af_heart', 'af_jessica', 'af_nova', 'af_sky', 'af_sarah', 'af_aoede', 'af_kore', 'am_puck', 'am_eric', 'am_liam', 'am_echo', 'bf_emma', 'bm_fable'],
  },
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const name = process.argv[2] || 'calm'
  const set = SETS[name]
  if (!set) throw new Error(`unknown set ${name}: ${Object.keys(SETS).join(', ')}`)
  const { KokoroTTS } = await import(/* @vite-ignore */ TTS_PACKAGE)
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })
  mkdirSync(`samples/${name}`, { recursive: true })
  for (const voice of set.voices) {
    const a = await tts.generate(set.text, { voice, speed: set.speed })
    a.save(`samples/${name}/${voice}.wav`)
    console.log(voice, (a.audio.length / a.sampling_rate).toFixed(2), 's')
  }
}
