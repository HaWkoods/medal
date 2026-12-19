// SI units. The headless solver is also used for replay, independently of display FPS.
export const TAU = 2 * Math.PI
export const RADIUS = .022
export const OUTER = { holes:24, wall:.386, pins:.324, sensor:.302, omega:.46, min:1.5, range:.46 }
export const INNER = { holes:6, wall:.189, pins:.135, sensor:.113, omega:-.63, min:1.04, range:.34 }
export const HOLD = .9
export const STEP = 1 / 120
const slope = .5
const acceleration = (5/7) * 9.81 * slope / (1 + slope*slope)
const pinDistance = RADIUS + .004

export function launch(track, random) {
  return [random() * TAU, track.min + random() * track.range]
}

export function roll(track, input, start, frames = null, dt = STEP) {
  const {wall, pins, sensor, omega, holes} = track
  const pitch = TAU / holes
  const [a,v] = input
  let x = (wall-.004)*Math.cos(a), y = (wall-.004)*Math.sin(a)
  let u = v*Math.sin(a), w = -v*Math.cos(a)
  let r = wall-.004
  const sample = (t,impact) => {
    if (frames) frames.push({t,x,y,z:RADIUS+slope*(r-sensor),impact})
  }
  sample(0,false)
  for (let i = 1; i*dt <= 8; i++) {
    const t = dt*i
    let impact = false
    u -= (acceleration*x/r + .52*u)*dt
    w -= (acceleration*y/r + .52*w)*dt
    x += u*dt
    y += w*dt
    r = Math.sqrt(x*x+y*y)
    if (r>wall) {
      const normal = Math.max(0,(x*u+y*w)/r)
      u -= 1.25*normal*x/r
      w -= 1.25*normal*y/r
      x *= wall/r
      y *= wall/r
      r = wall
      impact = normal > .08
    }
    if (r < pins+pinDistance) {
      const phase = (start+t)*omega
      const peg = Math.floor((Math.atan2(y,x)-phase)/pitch)+.5
      const px = pins*Math.cos(phase+pitch*peg), py = pins*Math.sin(phase+pitch*peg)
      const dx = x-px, dy = y-py, d2 = dx*dx+dy*dy
      if (d2 < pinDistance*pinDistance) {
        const d = Math.sqrt(d2)
        const nx = dx/d, ny = dy/d
        const relative = Math.min(0,(u+py*omega)*nx+(w-px*omega)*ny)
        u -= 1.55*relative*nx
        w -= 1.55*relative*ny
        x = px+pinDistance*nx
        y = py+pinDistance*ny
        r = Math.sqrt(x*x+y*y)
        impact = relative < -.06
      }
      if (r <= sensor) {
        const index = Math.floor((Math.atan2(y,x)-phase)/pitch+.5)
        sample(t,impact)
        return {hole:(index%holes+holes)%holes, duration:t}
      }
    }
    if (!Number.isFinite(r) || r>wall+.00001) throw Error('track')
    sample(t,impact)
  }
  throw Error('timeout')
}
