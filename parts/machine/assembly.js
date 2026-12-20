// Assembly controller. One clock drives the two motors, the paint, and the
// contact trace. Play rate and camera settings never enter the solver.
globalThis.PrismMachine=(()=>{
  'use strict'
  const {min,max,sin,cos,atan2,hypot,PI}=Math
  const track=PrismRoll.track,outer=track(false),inner=track(true)
  const outerSpeed=1570
  const smooth=t=>{const u=min(1,max(0,t));return u*u*(3-2*u)}
  function pocketHeight(x,y){
    const r=hypot(x,y+outer.orbit)
    // Dish the middle of the entrance. The two ends still carry a
    // rolling ball while the centre can drop below the rim before impact.
    const base=1.6,back=31*smooth((289-r)/29)
    // Start the apron at the original lane edge. Ease out of the bowl,
    // then follow the cone below its surface. Recess the bed under each arm.
    const apron=351
    const gate=1-.46*smooth((Math.abs(x)-28)/15)
    const step=PrismRoll.lane(apron)-(base+.9)
    const front=max(0,r-apron)*outer.slope+smooth((r-apron+7)/7)*step
    const recess=3.5*smooth((r-302)/15)*smooth((346-r)/9)*(1-smooth((Math.abs(x)-7)/21))
    return base+back+front*gate-recess
  }
  // The arc is tangent to the two radial seams. Each leg contributes half
  // of one rounded divider, so adjacent legs form one convex crest.
  function collar(compact,vertex,connect){
    const arm=compact?11:19,arch=compact?18:32,cap=compact?6:10
    const path=[],outline=[],outside=[]
    const tip=4,side=3,rear=46,halfWidth=21
    const half=PI/outer.holes,turn=PI/2-half
    const radius=outer.orbit*sin(half)
    // The centre of the round nose is on the radial seam. Leave 1 mm
    // of casing in front of it and 1 mm of clearance to the fixed lane.
    const leg=outer.lo-2-halfWidth-outer.orbit*cos(half)
    const wide=radius-outer.throat
    for(let j=-arm;j<=arch+arm;j++){
      const a=turn*(min(arch,max(0,j))/arch*2-1)
      const s=sin(a),c=cos(a),t=max(0,-j,j-arch)/arm
      const x=s*radius+Math.sign(s)*sin(half)*leg*t
      const y=outer.orbit-c*radius+cos(half)*leg*t
      const blend=smooth((c-sin(half))/(1-sin(half)))
      const w=wide+(9-wide)*blend+(halfWidth-wide)*smooth(t)
      // The tall return blocks the back of the pocket. A short saddle
      // joins it to a low, broad tip on the track side of the opening.
      const z=side+(rear-side)*smooth((311-y)/12)+(tip-side)*smooth((y-320)/10)
      path.push({x,y,w,z,nx:-s,ny:c})
      if(!t){
        const edge=cos(turn-Math.abs(a))
        // Avoid intersecting the adjacent arc on the two radial seams.
        const margin=(radius-1e-5)/edge-radius
        outside.push({x,y,w:max(0,min(w,margin)),z,nx:s,ny:-c})
      }
    }
    for(const sign of [1,-1]){
      const p=sign===1?path.at(-1):path[0]
      for(let i=0;i<=cap;i++){
        const a=half-PI/2*(sign>0?i:cap-i)/cap
        outline.push({...p,nx:sign*sin(a),ny:cos(a)})
      }
      if(sign===1)outline.push(...path.slice(1,-1).reverse())
    }
    // Extruded flank, radiused shoulder and the rounded top. Both rendering
    // and contact detection use these vertices, including the curved tips.
    const bands=compact?6:10
    for(const line of [outline,outside]){
      let previous
      const length=line.length
      for(let j=-2;j<=bands;j++){
        const a=max(0,j)*PI/(2*bands),u=j===bands?0:cos(a),v=sin(a)
        const strip=line.map(({x,y,w,z,nx,ny})=>{
          const h=min(w*.78,z*.65)
          const high=j===-2?-5:j===-1?1:z-h*(1-v)
          const px=x+nx*w*u,py=y+ny*w*u,r=hypot(px,py)
          // Raise each point of the cap along the bank. A level cap would
          // sink under the extended apron at the outer end of the seam.
          const rise=max(0,PrismRoll.lane(r)-tip)
          return [px,py,high+(j>=0?rise:0)]
        })
        const current=line.map(({w,z,nx,ny},i)=>{
          const p=strip[i],l=strip[max(0,i-1)],r=strip[min(length-1,i+1)]
          const tx=r[0]-l[0],ty=r[1]-l[1],tz=r[2]-l[2]
          const h=min(w*.78,z*.65)
          const dx=-w*v*nx,dy=-w*v*ny
          // The cross-section tangent also follows the bank on the cap.
          const radial=hypot(p[0],p[1])
          const slope=j>=0&&PrismRoll.lane(radial)>tip?outer.slope:0
          const dz=h*u+slope*(dx*p[0]+dy*p[1])/radial
          const X=ty*dz-tz*dy,Y=tz*dx-tx*dz,Z=tx*dy-ty*dx
          const len=hypot(X,Y,Z)
          const normal=len>1e-7?[X/len,Y/len,Z/len]:[0,0,1]
          return vertex(p,normal,1.06+.15*v,j<0?.52:.86+.14*v,j===bands/2?.37:.07+.1*v)
        })
        if(previous)for(let i=1;i<length;i++)
          connect(previous[i-1],previous[i],current[i],current[i-1])
        previous=current
      }
    }
  }
  const fit=Object.freeze({lane:PrismRoll.lane,pocketHeight,collar,
    edge:outer.lo,outerRadius:outer.lo-1,
    guard:57,linerDepth:18,stripRise:14.6,railLift:outer.railLift})
  const views=Object.freeze({full:[-.13,.64],overhead:[0,PI/2],follow:[-.08,.93]})
  function camera(s,mode){
    const [yaw,tilt]=views[mode]
    Object.assign(s,{yaw,tilt,mode,zoom:1})
  }
  function initial(){
    const s={railLift:outer.railLift,inside:false,speed:outerSpeed,rate:1,angle:-PI/3,spin:0,led:true,pockets:true,
      ball:true,shot:null,previousView:null,offset:0,t:0,duration:0,status:'ready'}
    camera(s,'full')
    return s
  }
  // A close-up is a temporary playback setting. A new shot uses the
  // same phase as if the recording had been watched in the original view.
  function restore(s){
    if(s.previousView)Object.assign(s,s.previousView,{previousView:null})
  }
  function review(s){
    if(!s.shot||s.status!=='done'||s.shot.hole<0)return
    const {mode,yaw,tilt,zoom,rate}=s
    s.previousView??={mode,yaw,tilt,zoom,rate}
    const ring=track(s.inside)
    const entry=s.shot.frames.find(p=>hypot(p.x,p.y)<=ring.lo||
      (!s.inside&&(p.onRim||p.kind==='divider'||p.kind==='lip')))
    camera(s,'follow')
    s.rate=.25
    seek(s,entry.t-.14,true)
  }
  function route(s,inside){
    if(s.inside===inside)return
    restore(s)
    s.offset+=s.t
    Object.assign(s,{shot:null,t:0,duration:0,status:'ready',inside,speed:inside?980:outerSpeed})
  }
  function launch(s,skin){
    restore(s)
    const offset=s.offset+s.t
    const input={inside:s.inside,phase:offset*track(s.inside).motor,speed:s.speed}
    const shot=PrismRoll.simulate(skin,input)
    Object.assign(s,{shot,offset,t:0,duration:shot.duration+(shot.hole<0?0:.32),status:'playing'})
  }
  function seek(s,t,playing=false){
    if(!s.shot)return
    s.t=min(s.duration,max(0,t))
    s.status=s.t>=s.duration?'done':playing?'playing':'paused'
  }
  function replay(s){restore(s);if(s.shot)seek(s,0,true)}
  function current(s){
    if(!s.shot)return PrismRoll.release(s.inside)
    const end=PrismRoll.read(s.shot,s.t)
    if(s.t<=s.shot.duration||s.shot.hole<0)return end
    // Follow the rotating drain below the sensor only. Its motion cannot
    // change the hole number, which is already fixed by passage at z=-30.
    const dt=s.t-s.shot.duration,da=dt*track(s.inside).motor
    const last=s.shot.frames.at(-2)
    const vz=(end.z-last.z)/(end.t-last.t)
    return {...end,x:end.x*cos(da)+end.y*sin(da),y:end.y*cos(da)-end.x*sin(da),
      z:max(-65,end.z+vz*dt-4905*dt*dt),speed:0}
  }
  function result(s){
    return s.shot&&s.t>=s.shot.duration?s.shot.hole:-1
  }
  function frame(s,w,h){
    const {inside}=s,ring=track(inside)
    const clock=s.offset+s.t,phases={pockets:clock*outer.motor,rotor:clock*inner.motor}
    const rotorAngle=inside?phases.rotor:phases.pockets
    const pt=current(s)
    const {x,y,z,ax,ay,az}=pt
    const visible=z> -54,ball=visible?[x,y,z]:[0,0,-200]
    const axis=[ax,ay,az],pitch=2*PI/ring.holes
    const winner=result(s)
    const index=winner>=0?winner:Math.round((atan2(x,y)-rotorAngle)/pitch)
    const theta=rotorAngle+index*pitch
    const ox=ring.orbit*sin(theta),oy=ring.orbit*cos(theta)
    const r=hypot(x,y)
    const z0=r>=ring.lo?PrismRoll.lane(r,inside):inside?0:
      pocketHeight(x*cos(theta)-y*sin(theta),x*sin(theta)+y*cos(theta)-ring.orbit)
    const opening=[ox,oy,z-23-z0]
    const mark=winner<0?[0,0,0]:[ox,oy,inside?38.6:36.3]
    const out=DeckStudio.frame(s,w,h)
    if(s.mode==='follow'){
      // A horizontal dolly with fixed heading. Preserve the vertical motion
      // of the ball, even when its centre goes below the lip of the pocket.
      out.target=[x*.97,y*.97,inside?12:16]
      out.view[2]=3.55*max(107,108*h/w)
      out.pan=-.056
    }
    out.shifts.ball=ball
    out.shifts.rotor=out.shifts.hub=[0,0,0]
    const shadowKey=[clock,s.angle,inside,x,y,z].join('/')
    return {...out,phases,rotorAngle,ball,visible,axis,mark,opening,shadowKey}
  }
  function create(){
    const cache=new Map()
    let skin
    function model(compact){
      if(!cache.has(compact))cache.set(compact,PrismDeck.build(compact,true,fit))
      return cache.get(compact)
    }
    return {model,frame,ballShader:PrismLacquer,laneEdge:outer.lo,
      surface(){return skin??=PrismContact.surface(model(false))}}
  }
  return Object.freeze({camera,initial,launch,route,seek,replay,review,current,result,frame,create})
})()
