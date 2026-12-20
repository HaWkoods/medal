// Free-running bench, distances in millimetres and time in seconds.
// Angles increase from +Y towards +X. Angular velocities of the ball use
// right-handed Cartesian axes. Only the motors supply energy to the ball.
globalThis.PrismRoll=(()=>{
  'use strict'
  const {sin,cos,hypot,abs,max,min,round,sqrt,atan2,PI}=Math
  const R=23,tau=2*PI,g=9810,step=1/480,limit=20
  const outer=Object.freeze({holes:24,orbit:305,throat:31,lo:369,zero:308,slope:.23,railLift:18,wall:425,hub:244.7,
    motor:.41,drag:.094,low:1240,high:1720,dir:-1})
  const inner=Object.freeze({holes:6,orbit:115,throat:36,lo:156,zero:156,slope:.19,wall:210,hub:56,
    motor:-.54,drag:.30,low:850,high:1110,dir:1})
  const track=inside=>inside?inner:outer
  const mod=(i,n)=>(i%n+n)%n
  const lane=(r,inside=false)=>track(inside).slope*(r-track(inside).zero)
  function release(inside,azimuth=1.01){
    const ring=track(inside),r=ring.wall-R-4,norm=1/hypot(1,ring.slope)
    return {x:r*sin(azimuth),y:r*cos(azimuth),z:lane(r,inside)+R/norm,
      ax:.6,ay:0,az:.8,t:0,speed:0,impact:0,kind:''}
  }
  function simulate(skin,input,dt=step){
    const {inside=false,azimuth=1.01,speed,phase=0}=input
    const ring=track(inside),{motor,drag,holes,orbit,lo,hub,throat}=ring
    if(!Number.isFinite(azimuth+speed+phase)||speed<ring.low||speed>ring.high||
      (dt!==step&&dt!==step/2))throw RangeError('launch')
    const k=ring.slope,norm=1/hypot(1,k)
    const pitch=tau/holes,frames=[],scratch={}
    const start=release(inside,azimuth),v0=ring.dir*speed
    let {x,y,z,ax,ay,az}=start
    let u=v0*cos(azimuth),v=-v0*sin(azimuth),w=0
    let wx=v0*sin(azimuth)*norm/R,wy=v0*cos(azimuth)*norm/R,wz=v0*k*norm/R
    let onRim=false,impact=0,kind='',hole=-1,depth=0
    const damp=Math.exp(-drag*dt),halfDamp=Math.exp(-drag*dt/2)
    function sample(t){
      frames.push({x,y,z,t,ax,ay,az,speed:sqrt(u*u+v*v+w*w),impact,kind,onRim})
      impact=0;kind='';onRim=false
    }
    // Coulomb-limited tangential impulse, inertia 2/5 m R². Measure the
    // surface velocity at the actual contact point on the moving insert.
    function hit(nx,ny,nz,penetration,omega,bounce,material){
      if(penetration<=0)return
      x+=nx*penetration;y+=ny*penetration;z+=nz*penetration
      const a=u-omega*(y-ny*R)-(wy*nz-wz*ny)*R
      const b=v+omega*(x-nx*R)-(wz*nx-wx*nz)*R
      const c=w-(wx*ny-wy*nx)*R
      const normal=a*nx+b*ny+c*nz
      if(normal>=0)return
      // At grazing speed the rounded divider supports rolling contact.
      // Blend into full restitution between 215 and 340 mm/s of approach.
      const restitution=material==='divider'
        ? bounce*min(1,max(0,(-normal-215)/125))
        : normal < -85 ? bounce : 0
      const force=-normal*(1+restitution)
      const dx=a-normal*nx,dy=b-normal*ny,dz=c-normal*nz
      const slip=sqrt(dx*dx+dy*dy+dz*dz)
      const mu=material==='divider' ? .065 : !inside&&material==='lip' ? .075 : .205
      const friction=slip>0?min(2/7,mu*force/slip):0
      u+=force*nx-dx*friction;v+=force*ny-dy*friction;w+=force*nz-dz*friction
      const torque=2.5*friction/R
      wx+=(ny*dz-nz*dy)*torque;wy+=(nz*dx-nx*dz)*torque;wz+=(nx*dy-ny*dx)*torque
      if(-normal>max(105,impact)){impact=-normal;kind=material}
    }
    function bank(){
      let r=sqrt(x*x+y*y)
      const wall=ring.wall-R
      if(r>wall){hit(-x/r,-y/r,0,r-wall,0,.32,'wall');r=wall}
      if(r<hub+R){hit(x/r,y/r,0,hub+R-r,0,.42,'back');r=hub+R}
      if(r<=lo-R)return
      // Clamp the closest point to the start of the actual lane. The edge
      // stays solid, but the old solver's invisible continuation is gone.
      const h=lane(r,inside),normal=(z-h)*norm
      if(normal>=R)return
      if(r+normal*k*norm>=lo){
        hit(-k*norm*x/r,-k*norm*y/r,norm,R-normal,0,.24,'lane')
      }else{
        const dr=r-lo,dz=z-lane(lo,inside),d=hypot(dr,dz)
        if(d>0&&d<R)hit(dr*x/(d*r),dr*y/(d*r),dz/d,R-d,0,.33,'edge')
      }
    }
    function moduleContact(angle,tolerance){
      const s=sin(angle),c=cos(angle)
      const X=c*x-s*y,Y=s*x+c*y
      const q=skin.nearest(X,Y,z,R-tolerance,scratch)
      if(!q)return false
      const d=sqrt(q.d2)
      if(d<1e-9)throw Error('Degenerate contact')
      const side=q.collar
      if(side&&q.z>.55*d)onRim=true
      const tube=z<-5&&abs(q.z)<5
      hit((c*q.x+s*q.y)/d,(c*q.y-s*q.x)/d,q.z/d,R-d,motor,
        tube ? .32 : side ? .89 : .88,tube?'tube':side?'divider':'lip')
      return true
    }
    function plates(t){
      const r=sqrt(x*x+y*y)
      if(r>lo+R||z>R+(inside ? .4 : skin.top))return
      const base=phase+motor*t,unit=(atan2(x,y)-base)/pitch
      const index=round(unit),a=base+index*pitch
      const dx=x-orbit*sin(a),dy=y-orbit*cos(a),d=hypot(dx,dy)
      if(z<-8&&d<throat){
        if(d>throat-R)hit(-dx/d,-dy/d,0,d+R-throat,motor,.32,'tube')
        if(z<=-30&&d<throat-R+3)hole=mod(index,holes)
        return
      }
      if(inside){
        // Round the 36 mm receiver collar to match the inner carrier.
        const lip=2.5,dr=d-throat-lip,dz=z+lip-.3
        if(dr>=0){hit(0,0,1,(d<39.5?.3:0)+R-z,motor,.28,'plate');return}
        const dist=hypot(dr,dz)
        if(d>0&&dist>0&&dist<R+lip)
          hit(dx*dr/(d*dist),dy*dr/(d*dist),dz/dist,R+lip-dist,motor,.5,'lip')
      }else{
        // At the foot of the raised wall the ball can touch the saddle
        // and the upright at once. Resolve any remaining interference
        // after the nearest face has moved the centre.
        const shared=r*sin((.5-abs(unit-index))*pitch)<R
        const neighbor=a+(unit<index?-pitch:pitch)
        for(let j=0;j<3;j++){
          const tolerance=j===0?0:1e-5
          const local=moduleContact(a,tolerance)
          const other=shared&&moduleContact(neighbor,tolerance)
          if(!local&&!other)break
        }
      }
    }
    function rotateStripe(h){
      const m=sqrt(wx*wx+wy*wy+wz*wz)
      if(m<1e-9)return
      const i=wx/m,j=wy/m,k=wz/m,c=cos(m*h),s=sin(m*h)
      const dot=(i*ax+j*ay+k*az)*(1-c)
      const X=ax*c+(j*az-k*ay)*s+i*dot,Y=ay*c+(k*ax-i*az)*s+j*dot
      az=az*c+(i*ay-j*ax)*s+k*dot;ax=X;ay=Y
    }
    sample(0)
    // Near a moving lip the point of contact can sweep from the shoulder
    // to the bore within milliseconds. Re-evaluate it on both half steps,
    // without doubling the stored trace or the cost of the entire orbit.
    const near=lo+R+4,sampleEvery=round(step/dt)
    for(let i=1;i<=limit/dt;i++){
      const refine=!inside&&x*x+y*y<near*near
      const count=refine?2:1,h=dt/count,decay=refine?halfDamp:damp
      let t
      for(let j=1;j<=count;j++){
        t=i*dt+(j-count)*h
        u*=decay;v*=decay;wx*=decay;wy*=decay;wz*=decay
        w-=g*h
        x+=u*h;y+=v*h;z+=w*h
        bank()
        plates(t)
        if(!Number.isFinite(x+y+z)||z>260||z< -38||hypot(x,y)>ring.wall-R+1)throw Error('Invalid trajectory')
        rotateStripe(h)
        depth=min(depth,z)
        if(hole!==-1)break
      }
      if(i%sampleEvery===0||hole!==-1)sample(t)
      if(hole!==-1)break
    }
    return {frames,hole,duration:frames.at(-1).t,depth,input:{...input,inside,azimuth,phase}}
  }
  // No resimulation when scrubbing or playing in slow motion.
  function read(shot,t){
    const {frames,duration}=shot
    if(t>=duration)return frames.at(-1)
    if(t<=0)return frames[0]
    const i=min(frames.length-2,Math.floor(t/step))
    const a=frames[i],b=frames[i+1],u=(t-a.t)/(b.t-a.t)
    const mix=key=>a[key]+u*(b[key]-a[key])
    return {t,x:mix('x'),y:mix('y'),z:mix('z'),ax:mix('ax'),ay:mix('ay'),az:mix('az'),speed:mix('speed')}
  }
  return Object.freeze({simulate,read,track,lane,release,step,limit})
})()
