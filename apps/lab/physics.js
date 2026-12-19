// One unit is 25 mm. Only the outer profile, not the engraving, collides.
export const STEP=1/120
export const HEIGHT=.096
export const CAP=1100
export const LIMIT=5.95
export const BACK=-5.55
export const FRONT=4.90
export const TOP=.60
export const G=392.4
export const edge=t=>-2.60-1.52*Math.cos(2*Math.PI*t/3.6)
export const BLOCK=-4.2
export const WIDTH=13.1
// The top face rises from the mounting step at FRONT-RUN to the crest at FRONT.
export const RIM=.016
export const RISE=.16
export const TOE=.018
export const RUN=.42
export function lip(rise=RISE,run=RUN,toe=TOE){
  const angle=Math.atan2(rise-toe,run),thickness=.06
  return {angle,thickness,length:Math.hypot(run,rise-toe),
    y:(rise+toe-thickness*Math.cos(angle))/2,z:FRONT-(run-thickness*Math.sin(angle))/2}
}
export const settings={mass:.008,friction:.44,bounce:.055,deckFriction:.52,deckBounce:.04}
// A driven guide holds the coin until its centre reaches the lip.
export const RAIL={y:2.10,z:-3.53,angle:Math.atan(.125),travel:1.12,seconds:.15,speed:8.8}
const slope=Math.tan(RAIL.angle)
const acceleration=2*(RAIL.speed*RAIL.seconds-RAIL.travel)/RAIL.seconds**2
const pitch={x:Math.sin(RAIL.angle/2),y:0,z:0,w:Math.cos(RAIL.angle/2)}
function guided(x,remaining){
  const back=remaining*(RAIL.speed-.5*acceleration*remaining)
  return {x,y:RAIL.y+slope*back,z:RAIL.z-back}
}

// The standard deck has staggered rows with twelve coins bridging pairs.
// Deterministic offsets keep the starting gaps independent of frame rate.
export function layout(i){
  if(i>=88){
    const anchor=[1,6,14,20,26,34,40,46,53,60,69,73][i-88]
    const a=layout(anchor),b=layout(anchor+1)
    return {x:(a.x+b.x)/2,y:.158,z:(a.z+b.z)/2+.1*Math.sin(i*7)}
  }
  const row=Math.floor(i/11)
  return {x:(i%11-5)*1.115+(row%2?.28:-.28)+.041*Math.sin(i*11.3),
    y:.054,z:-3.45+row+.033*Math.cos(i*5.2)}
}
// The 500 / 1,000 coin stress presets fill layers of 96 without initial overlap.
export function initial(i) {
  const j=i%96
  const row=Math.floor(j/12)
  return {x:(j%12-5.5)*1.032+(row%2?.25:-.25),y:.054+Math.floor(i/96)*.108,z:-3.43+row*.999}
}

export function makeWorld(R,count,dt=STEP,{rise=RISE,run=RUN,toe=TOE}={}) {
  if(![1,100,500,1000].includes(count))throw Error('unsupported preset')
  const world=new R.World({x:0,y:-G,z:0})
  world.timestep=dt
  world.numSolverIterations=5
  world.maxCcdSubsteps=2
  let tick=0,inserted=0,fallen=0,cooldown=0,landingUntil=0,feed=null
  const contact={impact:0,edge:0,slide:0}
  const coins=[]
  function slab(x,y,z,w,h,d,moving=false) {
    const desc=moving?R.RigidBodyDesc.kinematicPositionBased():R.RigidBodyDesc.fixed()
    const body=world.createRigidBody(desc.setTranslation(x,y,z))
    world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setFriction(settings.deckFriction).setRestitution(settings.deckBounce),body)
    return body
  }
  slab(0,-.35,(FRONT+BACK)/2,WIDTH,.7,FRONT-BACK)
  if(rise){
    const {angle,y,z,thickness,length}=lip(rise,run,toe)
    const ramp=slab(0,y,z,WIDTH,thickness,length)
    ramp.setRotation({x:-Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)},false)
  }
  for(const side of [-1,1])slab(side*(WIDTH/2+.1),1,0,.2,4,12)
  slab(0,1,BACK-.1,WIDTH,4,.2)
  const plate=slab(0,TOP/2,edge(0)-2,WIDTH-.02,TOP,4,true)
  slab(0,TOP+.52,BLOCK-.15,WIDTH,1,.3)
  function add(pos,launch=false) {
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z)
      .setLinearDamping(.17).setAngularDamping(2.8).setCcdEnabled(launch))
    // Rapier dilates the core by the rounding radius along every axis.
    const shape=R.ColliderDesc.roundCylinder(HEIGHT/2-RIM,.5-RIM,RIM)
      .setContactSkin(.005).setMass(settings.mass)
      .setFriction(settings.friction).setRestitution(settings.bounce)
    world.createCollider(shape,body)
    if(!launch && count===100){
      // A fixed pose per token keeps the engraving attached as neighbours fall.
      const half=coins.length*1.2,s=Math.sin(half),c=Math.cos(half)
      body.setRotation(coins.length%5===2?{x:c,y:0,z:-s,w:0}:{x:0,y:s,z:0,w:c},true)
    }
    if(launch) {
      body.setRotation(pitch,true)
      body.setLinvel({x:0,y:-slope*RAIL.speed,z:RAIL.speed},true)
      body.setAngvel({x:.8,y:1.1,z:.2},true)
    }
    coins.push({body,vx:0,vy:0,vz:launch?RAIL.speed:0})
  }
  for(let i=0;i<count;i++)add(count===1?{x:0,y:2,z:0}:count===100?layout(i):initial(i))
  function drop(x) {
    if(!Number.isFinite(x)||Math.abs(x)>LIMIT||feed||coins.length>=CAP||tick<cooldown)return false
    feed={x,exit:tick+Math.round(RAIL.seconds/dt)}
    inserted++
    cooldown=tick+Math.ceil(.17/dt)
    return true
  }
  function step() {
    if(feed && tick>=feed.exit){
      add(guided(feed.x,0),true)
      feed=null
      landingUntil=tick+Math.ceil(.22/dt)
    }
    ++tick
    // Resolve the fast descent of a newly inserted disc at up to 1/480 s.
    const subdivisions=tick<=landingUntil?Math.max(1,Math.ceil(dt*480)):1
    world.timestep=dt/subdivisions
    for(let part=1;part<=subdivisions;part++){
      const t=(tick-1+part/subdivisions)*dt
      plate.setNextKinematicTranslation({x:0,y:TOP/2,z:edge(t)-2})
      world.step()
    }
    contact.impact=contact.edge=contact.slide=0
    const front=edge(tick*dt),belt=plate.linvel().z
    for(let i=coins.length-1;i>=0;i--){
      const item=coins[i], b=item.body
      if(b.isSleeping())continue
      const {x,y,z}=b.translation(),v=b.linvel(),q=b.rotation(),w=b.angvel()
      if(!Number.isFinite(x+y+z+v.x+v.y+v.z+w.x+w.y+w.z+q.x+q.y+q.z+q.w))throw Error('物理演算で非有限値を検出')
      if(y<-.15 && z<FRONT-.5)throw Error('盤面の貫通を検出 '+JSON.stringify({x,y,z,tick}))
      if(y< -1.4 && z>=FRONT-.5) {
        world.removeRigidBody(b)
        coins.splice(i,1)
        ++fallen
        continue
      }
      if(item.vy< -3 && v.y>item.vy+3)contact.impact=Math.max(contact.impact,v.y-item.vy)
      // Ignore flying discs and compare speed against the moving support.
      if(y>=0 && z<FRONT && Math.abs(v.y)<.8){
        const relative=v.z-(z<front?belt:0)
        contact.slide+=Math.min(10,Math.abs(v.x)+Math.abs(relative))
        contact.edge=Math.max(contact.edge,Math.abs(v.x-item.vx)+Math.abs(v.z-item.vz))
      }
      item.vx=v.x;item.vy=v.y;item.vz=v.z
    }
    if(count+inserted!==coins.length+Number(!!feed)+fallen)throw Error('枚数が一致しません')
    return contact.impact
  }
  function snapshot() {
    const size=coins.length+Number(!!feed)
    const poses=new Float32Array(size*7)
    coins.forEach(({body},i)=>{
      const p=body.translation(),q=body.rotation()
      poses.set([p.x,p.y,p.z,q.x,q.y,q.z,q.w],i*7)
    })
    if(feed){
      const p=guided(feed.x,(feed.exit-tick)*dt)
      poses.set([p.x,p.y,p.z,pitch.x,0,0,pitch.w],coins.length*7)
    }
    return {poses,feedingX:feed?.x,edge:edge(tick*dt),time:tick*dt,inserted,fallen,count:size}
  }
  return {world,step,drop,snapshot,contact,dispose:()=>world.free()}
}
