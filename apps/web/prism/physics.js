// SI units. z=0 is the top of the pocket plate. x points right and y toward the player.
export const TAU = 2 * Math.PI
export const RADIUS = .023
export const HOLD = .9
export const STEP = 1/240
export const MAX_TIME = 20
export const OUTER = {
  holes:24, wall:.402, orbit:.305, mouth:.035, bevel:.004, slope:.19, omega:-.41,
  divider:.005, tip:.314, back:.251, min:1.24, range:.48, drag:.205
}
export const INNER = {
  holes:6, wall:.187, orbit:.115, mouth:.041, bevel:.005, slope:.19, omega:.54,
  divider:.008, tip:.130, back:.056, min:.85, range:.26, drag:.30
}
const g = 9.81
export function laneHeight(track,r){
  const dr=Math.max(0,r-track.orbit-track.mouth)
  return dr*track.slope
}
export function launch(track,random) {
  return [random()*TAU,track.min+random()*track.range]
}

export function roll(track,input,start,frames=null,dt=STEP) {
  const {wall,orbit,mouth,bevel,slope,omega,holes,divider,tip,back,drag}=track
  const [a,speed]=input
  if(!Number.isFinite(a+speed+start)||!(dt===STEP||dt===STEP/2))throw Error('launch')
  const pitch=TAU/holes,base=orbit+mouth,throat=mouth-bevel
  const dir=omega<0?1:-1
  const c=Math.cos(a),s=Math.sin(a)
  const radius=wall-.004
  const norm=1/Math.sqrt(1+slope*slope)
  let x=c*radius,y=s*radius,z=laneHeight(track,radius)+RADIUS/norm
  let u=-s*speed*dir,v=c*speed*dir,w=0
  // Solid sphere, inertia 2/5 m R². Initialize spin to roll along the bank.
  let wx=-c*speed*dir*norm/RADIUS,wy=-s*speed*dir*norm/RADIUS,wz=-slope*speed*dir*norm/RADIUS
  const viscous=1-drag*dt
  let impact=0,kind='',opening=-1
  function sample(t) {
    if(frames)frames.push({t,x,y,z,wx,wy,wz,impact,kind,opening})
    impact=0
    kind=''
  }
  // A single impulse accounts for the relative velocity of both contact points.
  // Spin and tangential speed share the Coulomb-limited impulse.
  function contact(nx,ny,nz,depth,spin,restitution,material) {
    x+=nx*depth
    y+=ny*depth
    z+=nz*depth
    const rx=u+spin*(y-ny*RADIUS)-(wy*nz-wz*ny)*RADIUS
    const ry=v-spin*(x-nx*RADIUS)-(wz*nx-wx*nz)*RADIUS
    const rz=w-(wx*ny-wy*nx)*RADIUS
    const normal=rx*nx+ry*ny+rz*nz
    if(normal>=0)return
    const push=-normal*(normal<-.085?1+restitution:1)
    const tx=rx-nx*normal,ty=ry-ny*normal,tz=rz-nz*normal
    const slip=Math.sqrt(tx*tx+ty*ty+tz*tz)
    const friction=slip>0?Math.min(2/7,.205*push/slip):0
    u+=nx*push-tx*friction
    v+=ny*push-ty*friction
    w+=nz*push-tz*friction
    const torque=friction*2.5/RADIUS
    wx+=(ny*tz-nz*ty)*torque
    wy+=(nz*tx-nx*tz)*torque
    wz+=(nx*ty-ny*tx)*torque
    if(-normal>.105&&-normal>impact){
      impact=-normal
      kind=material
    }
  }
  if(frames)sample(0)
  for(let i=1;i*dt<=MAX_TIME;i++){
    const t=dt*i
    u*=viscous;v*=viscous
    wx*=viscous;wy*=viscous;wz*=viscous
    w-=g*dt
    x+=u*dt;y+=v*dt;z+=w*dt
    let r=Math.sqrt(x*x+y*y)
    if(r>wall){
      contact(-x/r,-y/r,0,r-wall,0,.32,'rail')
      r=wall
    }
    if(r<back+RADIUS){
      contact(x/r,y/r,0,back+RADIUS-r,omega,.46,'bank')
      r=back+RADIUS
    }
    if(r>base-RADIUS*slope){
      const distance=(z-(r-base)*slope)*norm
      if(distance<RADIUS)contact(-slope*norm*x/r,-slope*norm*y/r,norm,RADIUS-distance,0,.24,'lane')
    }
    opening=-1
    if(r<tip+divider+RADIUS){
      const phase=(start+t)*omega
      const local=(Math.atan2(y,x)-phase)/pitch
      const section=Math.floor(local)
      const angle=phase+(section+.5)*pitch
      const px=Math.cos(angle),py=Math.sin(angle)
      const proj=Math.min(tip,Math.max(back,x*px+y*py))
      const dx=x-px*proj,dy=y-py*proj
      const d2=dx*dx+dy*dy+z*z
      if(d2<(RADIUS+divider)**2){
        const d=Math.sqrt(d2)
        contact(dx/d,dy/d,z/d,RADIUS+divider-d,omega,.62,'divider')
      }
      // Only the nearest aperture can interrupt support from the top plate.
      const index=Math.floor((Math.atan2(y,x)-phase)/pitch+.5)
      const center=phase+index*pitch
      const ax=x-orbit*Math.cos(center),ay=y-orbit*Math.sin(center)
      const distance=Math.sqrt(ax*ax+ay*ay)
      if(distance<mouth){
        opening=(index%holes+holes)%holes
        if(z>=-bevel){
          // Rounded lip, a torus of major radius mouth and tube radius bevel.
          const h=z+bevel,radial=distance-mouth
          const gap=Math.sqrt(h*h+radial*radial)
          if(gap<RADIUS+bevel){
            const scale=radial/(gap*distance)
            contact(ax*scale,ay*scale,h/gap,RADIUS+bevel-gap,omega,.54,'lip')
          }
        }else{
          if(distance>throat-RADIUS)contact(-ax/distance,-ay/distance,0,distance+RADIUS-throat,omega,.36,'tube')
          if(z<=-bevel-RADIUS){
            sample(t)
            return {hole:opening,duration:t}
          }
        }
      }else if(z<RADIUS){
        contact(0,0,1,RADIUS-z,omega,.26,'deck')
      }
    }
    if(!Number.isFinite(x+y+z)||x*x+y*y>(wall+.001)**2||z>.2||z<-.05)throw Error('track')
    if(frames)sample(t)
  }
  throw Error('timeout')
}
