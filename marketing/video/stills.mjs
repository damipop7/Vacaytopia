// Saves still frames for review: node stills.mjs VT001 30,150,330
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition } from '@remotion/renderer'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
const shell = readdirSync(pw).filter(d => d.startsWith('chromium_headless_shell-')).sort().at(-1)
const browserExecutable = join(pw, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
const [id, frames] = process.argv.slice(2)
const serveUrl = await bundle({ entryPoint: resolve('src/index.ts') })
const composition = await selectComposition({ serveUrl, id, browserExecutable })
for (const frame of frames.split(',').map(Number)) {
  await renderStill({ composition, serveUrl, frame, output: `out/stills/${id}-${frame}.png`, browserExecutable, scale: 0.5 })
  console.log('still', frame)
}
