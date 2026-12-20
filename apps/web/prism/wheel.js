import { INNER, OUTER, STEP, RADIUS, roll, laneHeight } from './physics.js'
import { webglWheel } from './renderer.js'
import { canvasWheel } from './fallback.js'

export function createWheel(canvas) {
  try {
    const render=webglWheel(canvas)
    if(render)return render
  }catch(error){
    // A WebGL canvas cannot be switched back to a 2D context.
    console.warn('3D描画を開始できないため簡易描画を使用します',error)
    const spare=canvas.cloneNode(false)
    canvas.replaceWith(spare)
    canvas=spare
  }
  return canvasWheel(canvas)
}

// Integrate the painted band's axis from the measured angular velocity.
function spin(axis,p) {
  const m=Math.hypot(p.wx,p.wy,p.wz)
  if(m<1e-8)return axis
  const x=p.wx/m,y=p.wy/m,z=p.wz/m
  const c=Math.cos(m*STEP),s=Math.sin(m*STEP)
  const [a,b,d]=axis,k=(x*a+y*b+z*d)*(1-c)
  return [a*c+(y*d-z*b)*s+x*k,b*c+(z*a-x*d)*s+y*k,d*c+(x*b-y*a)*s+z*k]
}

export function trace(shot,inner,start) {
  const frames=[]
  const check=roll(inner?INNER:OUTER,shot.input,start,frames)
  if (check.hole!==shot.hole || check.duration!==shot.duration) return null
  let axis=[0,0,1]
  for(const p of frames){
    p.axis=axis
    axis=spin(axis,p)
  }
  return frames
}
// After the sensor, let the sphere descend behind the opaque front wall.
// The extra frames cannot affect scoring. Its radius stays constant throughout.
export const DRAIN=.14
export function position(frames,t,inner) {
  const end=frames.at(-1)
  if(t>end.t){
    const dt=t-end.t
    const v=(end.z-frames.at(-2).z)/STEP
    const z=end.z+v*dt-4.905*dt*dt
    if(z<-.096||dt>=DRAIN)return null
    const angle=(inner?INNER:OUTER).omega*dt
    const c=Math.cos(angle),s=Math.sin(angle)
    return {...end,x:end.x*c-end.y*s,y:end.y*c+end.x*s,z,inner}
  }
  const i=Math.min(Math.floor(t/STEP),frames.length-1)
  const prev=frames[i],next=frames[i+1]||prev
  const mix=Math.max(0,Math.min(1,(t-prev.t)/STEP))
  const lerp=key=>prev[key]+(next[key]-prev[key])*mix
  const axis=prev.axis.map((a,k)=>a+(next.axis[k]-a)*mix)
  return {x:lerp('x'),y:lerp('y'),z:lerp('z'),inner,axis,opening:prev.opening}
}
export function readyBall(a=-.68) {
  const r=OUTER.wall-.004
  return {x:r*Math.cos(a),y:r*Math.sin(a),z:laneHeight(OUTER,r)+RADIUS*Math.hypot(1,OUTER.slope),
    axis:[0,0,1],inner:false,opening:-1}
}
