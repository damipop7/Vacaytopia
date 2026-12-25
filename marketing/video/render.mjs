// Renders every pilot (or the ids given) to out/<id>.mp4, using Playwright's Chromium.
import { bundle } from '@remotion/bundler'
import { renderMedia, selectComposition } from '@remotion/renderer'
import { readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import process from 'node:process'

const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright')
const shell = readdirSync(pw).filter(d => d.startsWith('chromium_headless_shell-')).sort().at(-1)
const browserExecutable = shell ? join(pw, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe') : undefined

const serveUrl = await bundle({ entryPoint: resolve('src/index.ts') })
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['VT001', 'VT002', 'VT003']
for (const id of ids) {
  const composition = await selectComposition({ serveUrl, id, browserExecutable })
  await renderMedia({ composition, serveUrl, codec: 'h264', outputLocation: `out/${id}.mp4`, browserExecutable, crf: 20 })
  console.log('rendered', id, `${(composition.durationInFrames / composition.fps).toFixed(1)} s`)
}
