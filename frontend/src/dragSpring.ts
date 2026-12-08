type Point = { x: number; y: number }

// Only the last 100 ms reflect the flick; older samples would dilute it.
export function releaseVelocity(samples: { x: number; y: number; t: number }[]): Point {
  if (samples.length < 2) return { x: 0, y: 0 }
  const last = samples[samples.length - 1]
  const recent = samples.filter((s) => last.t - s.t <= 100)
  const first = recent[0]
  const dt = (last.t - first.t) / 1000
  if (recent.length < 2 || dt <= 0) return { x: 0, y: 0 }
  return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt }
}

// Closed-form damped oscillator: position and velocity at time t (s).
function springAt(x0: number, v0: number, zeta: number, w0: number, t: number): [number, number] {
  if (zeta >= 1) {
    // Critically damped: no overshoot (overdamped is approximated as critical).
    const b = v0 + w0 * x0
    const e = Math.exp(-w0 * t)
    return [e * (x0 + b * t), e * (b - w0 * (x0 + b * t))]
  }
  const wd = w0 * Math.sqrt(1 - zeta * zeta)
  const b = (v0 + zeta * w0 * x0) / wd
  const e = Math.exp(-zeta * w0 * t)
  const c = Math.cos(wd * t)
  const s = Math.sin(wd * t)
  return [e * (x0 * c + b * s), e * ((b * wd - zeta * w0 * x0) * c - (zeta * w0 * b + x0 * wd) * s)]
}

// Apple-style spring (damping ratio + response) sampled into keyframes ending exactly at 0.
export function springKeyframes(
  from: Point,
  velocity: Point,
  options: { damping?: number; response?: number; fps?: number } = {},
): { offsets: Point[]; duration: number } {
  const { damping = 0.8, response = 0.3, fps = 60 } = options
  const w0 = (2 * Math.PI) / response
  const offsets: Point[] = []
  for (let i = 0; ; i++) {
    const t = i / fps
    const [x, vx] = springAt(from.x, velocity.x, damping, w0, t)
    const [y, vy] = springAt(from.y, velocity.y, damping, w0, t)
    offsets.push({ x, y })
    const settled = Math.hypot(x, y) < 0.5 && Math.hypot(vx, vy) < 5
    if ((i > 0 && settled) || t >= 1) break
  }
  offsets[offsets.length - 1] = { x: 0, y: 0 }
  return { offsets, duration: ((offsets.length - 1) / fps) * 1000 }
}
