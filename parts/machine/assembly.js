// Assembly controller. One clock drives the two motors, the paint, and the
// contact trace. Play rate and camera settings never enter the solver.
globalThis.PrismMachine=(()=>{
  'use strict'
  const {min,max,sin,cos,atan2,hypot,PI}=Math
  const track=PrismRoll.track,outer=track(false),inner=track(true)
  const views=Object.freeze({full:[-.13,.64],overhead:[0,PI/2],follow:[-.08,.93]})
  function camera(s,mode){
    const [yaw,tilt]=views[mode]
    Object.assign(s,{yaw,tilt,mode,zoom:1})
  }
  function initial(){
    const s={inside:false,speed:1480,rate:1,angle:-PI/3,spin:0,led:true,pockets:true,
      ball:true,shot:null,offset:0,t:0,duration:0,status:'ready'}
    camera(s,'full')
    return s
  }
  function route(s,inside){
    if(s.inside===inside)return
    s.offset+=s.t
    Object.assign(s,{shot:null,t:0,duration:0,status:'ready',inside,speed:inside?980:1480})
  }
  function launch(s,skin){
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
  function replay(s){if(s.shot)seek(s,0,true)}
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
    const z0=.19*max(0,hypot(x,y)-(inside?156:340))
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
      if(!cache.has(compact))cache.set(compact,PrismDeck.build(compact,true))
      return cache.get(compact)
    }
    return {model,frame,ballShader:PrismLacquer,
      surface(){return skin??=PrismContact.surface(model(false))}}
  }
  return Object.freeze({camera,initial,launch,route,seek,replay,current,result,frame,create})
})()
