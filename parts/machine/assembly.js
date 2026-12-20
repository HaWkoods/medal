// Assembly controller. One clock drives the two motors, the paint, and the
// contact trace. Play rate and camera settings never enter the solver.
globalThis.PrismMachine=(()=>{
  'use strict'
  const {min,max,sin,cos,atan2,hypot,PI}=Math
  const track=PrismRoll.track,outer=track(false),inner=track(true)
  const outerSpeed=1670
  const smooth=t=>{const u=min(1,max(0,t));return u*u*(3-2*u)}
  // The two halves of a rib meet across the sector seam. Give the ball a
  // low leading edge, a rounded saddle beside the mouth and a higher back.
  function pocketHeight(x,y){
    const half=PI/outer.holes,r=hypot(x,y+outer.orbit)
    const inset=(y+outer.orbit)*sin(half)-Math.abs(x)*cos(half)
    const bed=1.6+16.4*smooth((303-r)/36)
    const crown=3.5+17.5*smooth((311-r)/41)
    const cheek=1-smooth((inset-2.25)/16)
    return bed+(crown-bed)*cheek
  }
  const fit=Object.freeze({lane:PrismRoll.lane,pocketHeight,guard:45})
  const views=Object.freeze({full:[-.13,.64],overhead:[0,PI/2],follow:[-.08,.93]})
  function camera(s,mode){
    const [yaw,tilt]=views[mode]
    Object.assign(s,{yaw,tilt,mode,zoom:1})
  }
  function initial(){
    const s={inside:false,speed:outerSpeed,rate:1,angle:-PI/3,spin:0,led:true,pockets:true,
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
    const entry=s.shot.frames.find(p=>hypot(p.x,p.y)<=ring.lo)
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
    const z0=max(0,PrismRoll.lane(hypot(x,y),inside))
    const opening=[ox,oy,z-23-z0]
    const mark=winner<0?[0,0,0]:[ox,oy,inside?38.6:36.3]
    const out=DeckStudio.frame(s,w,h)
    if(s.mode==='follow'){
      // A horizontal dolly with fixed heading. Preserve the vertical motion
      // of the ball, even when its centre goes below the lip of the pocket.
      out.target=[x*.97,y*.97,12]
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
    return {model,frame,ballShader:PrismLacquer,
      surface(){return skin??=PrismContact.surface(model(false))}}
  }
  return Object.freeze({camera,initial,launch,route,seek,replay,review,current,result,frame,create})
})()
