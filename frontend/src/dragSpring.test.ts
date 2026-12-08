import { describe, expect, it } from 'vitest'
import { releaseVelocity, springKeyframes } from './dragSpring'

describe('releaseVelocity', () => {
  it('is zero with fewer than 2 samples', () => {
    expect(releaseVelocity([])).toEqual({ x: 0, y: 0 })
    expect(releaseVelocity([{ x: 5, y: 5, t: 0 }])).toEqual({ x: 0, y: 0 })
  })

  it('ignores samples older than 100 ms', () => {
    const samples = [
      { x: -1000, y: 0, t: 0 },
      { x: 0, y: 0, t: 200 },
      { x: 50, y: -20, t: 250 },
    ]
    expect(releaseVelocity(samples)).toEqual({ x: 1000, y: -400 })
  })

  it('is zero when only the newest sample is recent', () => {
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 10, y: 0, t: 500 }])).toEqual({ x: 0, y: 0 })
  })

  it('computes px/s over the window', () => {
    expect(releaseVelocity([{ x: 0, y: 0, t: 0 }, { x: 10, y: 20, t: 50 }, { x: 30, y: 60, t: 100 }])).toEqual({ x: 300, y: 600 })
  })
})

describe('springKeyframes', () => {
  const still = { x: 0, y: 0 }

  it('starts at from and ends exactly at 0', () => {
    const { offsets, duration } = springKeyframes({ x: -100, y: 40 }, still)
    expect(offsets[0]).toEqual({ x: -100, y: 40 })
    expect(offsets[offsets.length - 1]).toEqual({ x: 0, y: 0 })
    expect(duration).toBeCloseTo(((offsets.length - 1) / 60) * 1000)
    expect(duration).toBeLessThanOrEqual(1000)
  })

  it('overshoots past 0 when under-damped', () => {
    const { offsets } = springKeyframes({ x: -100, y: 0 }, still, { damping: 0.8 })
    expect(offsets.some((o) => o.x > 0)).toBe(true)
  })

  it('does not overshoot when critically damped', () => {
    const { offsets } = springKeyframes({ x: -100, y: 0 }, still, { damping: 1 })
    expect(offsets.every((o) => o.x <= 0)).toBe(true)
  })

  it('carries the release velocity into the first frames', () => {
    const flung = springKeyframes({ x: -100, y: 0 }, { x: 2000, y: 0 }).offsets[1].x
    const dropped = springKeyframes({ x: -100, y: 0 }, still).offsets[1].x
    expect(flung).toBeGreaterThan(dropped)
  })
})
