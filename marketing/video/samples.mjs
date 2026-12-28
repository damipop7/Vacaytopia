// Voice audition: one test line in several Kokoro voices -> samples/<voice>.wav (gitignored)
import { KokoroTTS } from 'kokoro-js'
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })
const text = "Got Chiefs tickets? Eat here before the game. Plan your whole game day on Veetopia. It's free." // "Veetopia" = how the voice says Vtopia
for (const voice of ['af_heart', 'af_bella', 'af_nicole', 'am_michael', 'am_puck', 'am_fenrir']) {
  const a = await tts.generate(text, { voice, speed: 1.1 })
  a.save(`samples/${voice}.wav`)
  console.log(voice, (a.audio.length / a.sampling_rate).toFixed(2), 's')
}
