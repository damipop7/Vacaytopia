import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

describe('TODO.md tracker', () => {
  const md = readFileSync('TODO.md', 'utf8')
  it('has every section', () => {
    for (const h of ['## 🔥 Now', '## 🐛 Bugs', '## 🔒 Security', '## ✨ Features', '## ⚙️ Workflows to build', '## 🔬 Research', '## ✅ Done']) {
      expect(md).toContain(h)
    }
  })
  it('every task line uses a known status tag', () => {
    const tasks = md.split('\n').filter(l => /^\s*(-|\d+\.) `\[/.test(l))
    expect(tasks.length).toBeGreaterThan(10)
    for (const l of tasks) expect(l).toMatch(/`\[(open|you|wip #\d+)\]`/)
  })
})
