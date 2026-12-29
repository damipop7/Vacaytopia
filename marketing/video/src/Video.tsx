import React from 'react'
import {
  AbsoluteFill, Audio, Img, Sequence, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig,
} from 'remotion'

export const FPS = 30
const PAD = 0.18 // seconds of air after each line
const BLUE = '#034694', GOLD = '#F5A623', NAVY = '#0D1B3E', TINT = '#EEF4FB'
const SERIF = 'Georgia, "Times New Roman", serif'
const SANS = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'

type Scene =
  | { type: 'hook'; text: string }
  | { type: 'screen'; img: string; typing?: string; focusY?: number; zoom?: number }
  | { type: 'card'; rank: number; title: string; note: string; meta: string[] }
  | { type: 'end'; text: string }
export type Line = { say: string; scene: Scene }
export type VideoProps = { id: string; lines: Line[]; durations: number[] }

export const lineFrames = (d: number) => Math.max(Math.round((d + PAD) * FPS), Math.round(1.6 * FPS))
export const totalFrames = (durations: number[]) => durations.reduce((n, d) => n + lineFrames(d), 0)

/** The wordmark: "Vtopia" (always a capital V: utopia + V for vacation), V blue (white on dark), "topia" gold, bold sans like the site logo. */
const Wordmark = ({ size, light }: { size: number; light?: boolean }) => (
  <div style={{ fontFamily: SANS, fontWeight: 700, fontSize: size, letterSpacing: "-0.04em", lineHeight: 1 }}>
    <span style={{ color: light ? '#fff' : BLUE }}>V</span><span style={{ color: GOLD }}>topia</span>
  </div>
)

const pop = (frame: number, fps: number, delay = 0) => spring({ frame: frame - delay, fps, config: { damping: 14, mass: 0.6 } })

const Hook = ({ text }: { text: string }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const s = pop(f, fps)
  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${BLUE}, ${NAVY})`, justifyContent: 'center', padding: 90 }}>
      <div style={{ transform: `translateY(${(1 - s) * 80}px)`, opacity: s }}>
        <div style={{ width: 120, height: 14, background: GOLD, borderRadius: 7, marginBottom: 48 }} />
        <div style={{ fontFamily: SERIF, fontWeight: 700, color: '#fff', fontSize: 104, lineHeight: 1.08 }}>{text}</div>
      </div>
    </AbsoluteFill>
  )
}

const Screen = ({ img, typing, focusY = 0.5, zoom = 1.12 }: { img: string; typing?: string; focusY?: number; zoom?: number }) => {
  const f = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig()
  const enter = pop(f, fps)
  const z = interpolate(f, [0, durationInFrames], [1, zoom], { extrapolateRight: 'clamp' })
  const chars = typing ? Math.floor(interpolate(f, [8, Math.min(durationInFrames - 10, 8 + typing.length * 2)], [0, typing.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })) : 0
  return (
    <AbsoluteFill style={{ background: TINT, alignItems: 'center', justifyContent: 'center' }}>
      {typing && (
        <div style={{ position: 'absolute', top: 210, left: 70, right: 70, background: '#fff', borderRadius: 60, padding: '34px 46px', fontFamily: SANS, fontSize: 46, color: NAVY, boxShadow: '0 18px 50px rgba(3,70,148,0.18)', border: `4px solid ${BLUE}`, zIndex: 2 }}>
          <span style={{ color: GOLD, marginRight: 18 }}>✦</span>{typing.slice(0, chars)}<span style={{ opacity: f % 20 < 10 ? 1 : 0, color: BLUE }}>|</span>
        </div>
      )}
      <div style={{ width: 760, height: 1351, borderRadius: 64, overflow: 'hidden', border: `14px solid ${NAVY}`, boxShadow: '0 40px 90px rgba(13,27,62,0.35)', transform: `translateY(${(1 - enter) * 120 + (typing ? 120 : 0)}px) scale(${0.96 + enter * 0.04})`, background: '#fff' }}>
        <Img src={staticFile(img)} style={{ width: '100%', transform: `scale(${z})`, transformOrigin: `50% ${focusY * 100}%` }} />
      </div>
    </AbsoluteFill>
  )
}

const Card = ({ rank, title, note, meta }: { rank: number; title: string; note: string; meta: string[] }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const s = pop(f, fps)
  return (
    <AbsoluteFill style={{ background: TINT, justifyContent: 'center', padding: 80 }}>
      <div style={{ transform: `translateX(${(1 - s) * 260}px)`, opacity: s, background: '#fff', borderRadius: 48, padding: '72px 64px', boxShadow: '0 30px 80px rgba(3,70,148,0.16)' }}>
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 170, color: GOLD, lineHeight: 0.9 }}>{rank}</div>
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: 92, color: NAVY, lineHeight: 1.05, marginTop: 26 }}>{title}</div>
        <div style={{ fontFamily: SANS, fontSize: 46, color: '#51607a', marginTop: 24 }}>{note}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 44 }}>
          {meta.map((m, i) => (
            <div key={m} style={{ fontFamily: SANS, fontWeight: 600, fontSize: 38, padding: '14px 28px', borderRadius: 40, background: i === 0 ? '#FFF4DE' : TINT, color: i === 0 ? '#8a5a00' : BLUE, opacity: pop(f, fps, 6 + i * 4) }}>{m}</div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  )
}

const End = ({ text }: { text: string }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig()
  const s = pop(f, fps)
  return (
    <AbsoluteFill style={{ background: `linear-gradient(160deg, ${BLUE}, ${NAVY})`, alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 80 }}>
      <div style={{ transform: `scale(${0.85 + s * 0.15})`, opacity: s }}><Wordmark size={190} light /></div>
      <div style={{ fontFamily: SERIF, fontWeight: 700, color: '#fff', fontSize: 74, marginTop: 50, lineHeight: 1.15, opacity: pop(f, fps, 6) }}>{text}</div>
      <div style={{ marginTop: 60, background: GOLD, color: NAVY, fontFamily: SANS, fontWeight: 700, fontSize: 54, padding: '24px 56px', borderRadius: 70, opacity: pop(f, fps, 12) }}>vtopia.world</div>
      <div style={{ fontFamily: SANS, color: 'rgba(255,255,255,0.65)', fontSize: 38, marginTop: 34, opacity: pop(f, fps, 16) }}>Free · Now in Kansas City</div>
    </AbsoluteFill>
  )
}

const Caption = ({ text }: { text: string }) => (
  <div style={{ position: 'absolute', bottom: 150, left: 60, right: 60, textAlign: 'center' }}>
    <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: 50, color: '#fff', background: 'rgba(13,27,62,0.82)', padding: '14px 26px', borderRadius: 22, lineHeight: 1.5, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' }}>{text}</span>
  </div>
)

export const Video = ({ id, lines, durations }: VideoProps) => {
  const f = useCurrentFrame()
  const total = totalFrames(durations)
  let start = 0
  return (
    <AbsoluteFill style={{ background: TINT }}>
      {lines.map((line, i) => {
        const len = lineFrames(durations[i] ?? 2)
        const from = start
        start += len
        const sc = line.scene
        return (
          <Sequence key={i} from={from} durationInFrames={len}>
            {sc.type === 'hook' && <Hook text={sc.text} />}
            {sc.type === 'screen' && <Screen img={sc.img} typing={sc.typing} focusY={sc.focusY} zoom={sc.zoom} />}
            {sc.type === 'card' && <Card rank={sc.rank} title={sc.title} note={sc.note} meta={sc.meta} />}
            {sc.type === 'end' && <End text={sc.text} />}
            {sc.type === 'screen' && <Caption text={line.say} />}
            <Audio src={staticFile(`vo/${id}-${i}.wav`)} />
          </Sequence>
        )
      })}
      {/* progress bar + labels on every frame */}
      <div style={{ position: 'absolute', top: 0, left: 0, height: 10, width: `${(f / total) * 100}%`, background: GOLD }} />
      <div style={{ position: 'absolute', top: 50, left: 56, background: '#fff', borderRadius: 40, padding: '12px 30px 18px', boxShadow: '0 8px 24px rgba(13,27,62,0.18)' }}><Wordmark size={56} /></div>
      <div style={{ position: 'absolute', top: 66, right: 64, fontFamily: SANS, fontWeight: 600, fontSize: 30, color: '#fff', background: 'rgba(13,27,62,0.7)', padding: '8px 20px', borderRadius: 30 }}>AI voice</div>
    </AbsoluteFill>
  )
}
