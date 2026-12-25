import React from 'react'
import { Composition } from 'remotion'
import { Video, FPS, totalFrames, type Line } from './Video'
import scripts from '../scripts.json'
import durations from './durations.json'

const dur = durations as Record<string, number[]>

export const Root = () => (
  <>
    {scripts.videos.map(v => (
      <Composition
        key={v.id}
        id={v.id}
        component={Video}
        width={1080}
        height={1920}
        fps={FPS}
        durationInFrames={totalFrames(dur[v.id])}
        defaultProps={{ id: v.id, lines: v.lines as Line[], durations: dur[v.id] }}
      />
    ))}
  </>
)
