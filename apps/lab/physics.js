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
export const TIER={count:90,dense:144,top:.96,block:-4.98,slotX:5.24,slotBack:.9,slotFront:2.54,railZ:-4.68,toe:.004}
export const isTier=count=>count===TIER.count||count===TIER.dense
export const DENSE_OFFSET=.30
export const DENSE_FRICTION=.18
export const CYCLE_SECONDS=4
export const CYCLE_TICKS=Math.round(CYCLE_SECONDS/STEP)
export const cycleEdge=t=>-.64-1.15*(1-Math.cos(2*Math.PI*t/CYCLE_SECONDS))
// The dense machine has a longer forward reach. Keep the same retracted limit and duration.
const denseEdge=(t,offset)=>cycleEdge(t)+offset*(1+Math.cos(2*Math.PI*t/CYCLE_SECONDS))/2
function restoredTick(saved,engine){
  // Both drive profiles meet at the same forward limit. Preserve the bodies and elapsed cycles.
  const period=saved.format===1?432:saved.format===2?CYCLE_TICKS:0
  if(!period||saved.engine!==engine||!Number.isSafeInteger(saved.tick)||saved.tick<0||saved.tick%period!==0)
    throw Error('盤面の保存版が異なります')
  return saved.tick/period*CYCLE_TICKS
}
// Fill the empty pairs between base discs, keeping the two front overhangs.
const bridges=Array.from({length:40},(_,i)=>i).filter(i=>i%10!==9&&![6,13,28].includes(i))
export function tierLayout(i){
  if(i>=136){
    const a=tierLayout([65,68,71,73,76,78,80,82][i-136])
    return {x:a.x+.54,y:TIER.top+.165,z:a.z+.14}
  }
  if(i>=123){
    const j=[1,4,8,12,16,20,23,27,30,32,34,36,38][i-123]
    const a=tierLayout(j)
    return {x:a.x+.14+.009*Math.cos(i),y:.278,z:a.z+.22}
  }
  if(i>=90){
    const a=tierLayout(bridges[i-90])
    return {x:a.x+.535+.009*Math.sin(7*i),y:.164,z:a.z+.06+.005*Math.cos(5*i)}
  }
  if(i>=85){
    // Leave openings between the front discs. The moving support and rear rows determine when they tip.
    const [x,z]=[[-4.17,-2.39],[-2.52,-2.18],[-.03,-2.28],[1.44,-2.42],[3.63,-2.09]][i-85]
    return {x,y:TIER.top+.055,z}
  }
  if(i>=65){
    const j=i-65
    return {x:(j%10-4.5)*1.11+(j<10?-.27:.27)+.024*Math.sin(j*3.7),
      y:TIER.top+.055,z:(j<10?-4.425:-3.44)+.025*Math.cos(j*4.3)}
  }
  if(i>=60){
    const j=[6,13,28,51,56][i-60]
    const p=tierLayout(j)
    return {...p,x:p.x+.535,y:j>=50?.325:.16,z:p.z+(j>=50?.36:.06)}
  }
  const row=Math.floor(i/10)
  return {x:(i%10-4.5)*1.065+(row%2?.26:-.26)+.008*Math.sin(i*4.2),y:row===5?.214:.054,z:-.108+row*.893+.003*Math.cos(i*7.8)}
}
export function opening(i,offset){
  const p=tierLayout(i)
  if(p.y<TIER.top){
    p.z+=offset
    if(i===63||i===64)p.z-=offset*.88
  }
  return p
}
function initialRotation(i){
  const half=i*1.2,s=Math.sin(half),c=Math.cos(half)
  return i%5===2?{x:c,y:0,z:-s,w:0}:{x:0,y:s,z:0,w:c}
}
// Draw the same opening layout without creating a second physics world.
export function initialBoard(count=TIER.dense){
  const poses=new Float32Array(count*7)
  for(let i=0;i<count;i++){
    const p=opening(i,count===TIER.dense?DENSE_OFFSET:0),q=initialRotation(i)
    poses.set([p.x,p.y,p.z,q.x,q.y,q.z,q.w],i*7)
  }
  return {poses,tier:true,edge:count===TIER.dense?denseEdge(0,DENSE_OFFSET):cycleEdge(0),count,time:0,inserted:0,fallen:0,lost:0,transferred:0}
}
export const sideGap=(x,z)=>Math.abs(x)>TIER.slotX && z>TIER.slotBack && z<TIER.slotFront
export const RAIL={y:2.10,z:-3.53,angle:Math.atan(.125),travel:1.12,seconds:.15,speed:8.8}
export const FEED_TICKS=Math.ceil(.17/STEP)
const slope=Math.tan(RAIL.angle)
const acceleration=2*(RAIL.speed*RAIL.seconds-RAIL.travel)/RAIL.seconds**2
const pitch={x:Math.sin(RAIL.angle/2),y:0,z:0,w:Math.cos(RAIL.angle/2)}
function guided(x,remaining,tier){
  const back=remaining*(RAIL.speed-.5*acceleration*remaining)
  return {x,y:RAIL.y+slope*back,z:(tier?TIER.railZ:RAIL.z)-back}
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

export function makeWorld(R,count,dt=STEP,{rise=RISE,run=RUN,toe=isTier(count)?TIER.toe:TOE,saved=null,offset=count===TIER.dense?DENSE_OFFSET:0,bedFriction=DENSE_FRICTION,adaptive=count===TIER.dense}={}) {
  const tier=isTier(count)
  const halfDepth=tier?2.5:2
  const top=tier?TIER.top:TOP,block=tier?TIER.block:BLOCK,travel=offset?t=>denseEdge(t,offset):tier?cycleEdge:edge
  const start=saved?restoredTick(saved,R.version()):0
  if(saved&&(!tier||dt!==STEP))throw Error('盤面の保存条件が異なります')
  if(!tier&&![1,100,500,1000].includes(count))throw Error('unsupported preset')
  const world=saved?R.World.restoreSnapshot(saved.bytes):new R.World({x:0,y:-G,z:0})
  world.timestep=dt
  world.numSolverIterations=5
  world.maxCcdSubsteps=2
  let tick=start,inserted=0,fallen=0,cooldown=0,landingUntil=0,feed=null
  let lost=0,transferred=0,plate
  const events=[]
  const contact={impact:0,edge:0,slide:0}
  const coins=[]
  function slab(x,y,z,w,h,d,moving=false,bed=false) {
    const desc=moving?R.RigidBodyDesc.kinematicPositionBased():R.RigidBodyDesc.fixed()
    const body=world.createRigidBody(desc.setTranslation(x,y,z))
    const material=R.ColliderDesc.cuboid(w/2,h/2,d/2).setFriction(settings.deckFriction).setRestitution(settings.deckBounce)
    if(bed&&count===TIER.dense)material.setFriction(bedFriction).setFrictionCombineRule(R.CoefficientCombineRule.Min)
    world.createCollider(material,body)
    return body
  }
  if(saved){
    plate=world.getRigidBody(saved.plate)
    inserted=saved.inserted;fallen=saved.fallen;lost=saved.lost;transferred=saved.transferred
    for(const {handle,...item} of saved.coins)coins.push({...item,body:world.getRigidBody(handle)})
    if(!plate||coins.some(c=>!c.body)||coins.length+lost+fallen!==count+inserted)throw Error('盤面を復元できません')
  }else{
    if(tier){
      const {slotX,slotBack,slotFront}=TIER
      for(const [a,b,w] of [[BACK,slotBack,WIDTH],[slotBack,slotFront,2*slotX],[slotFront,FRONT,WIDTH]])
        slab(0,-.35,(a+b)/2,w,.7,b-a,false,true)
    }else slab(0,-.35,(FRONT+BACK)/2,WIDTH,.7,FRONT-BACK)
    if(rise){
      const {angle,y,z,thickness,length}=lip(rise,run,toe)
      const ramp=slab(0,y,z,WIDTH,thickness,length,false,true)
      ramp.setRotation({x:-Math.sin(angle/2),y:0,z:0,w:Math.cos(angle/2)},false)
    }
    for(const side of [-1,1])slab(side*(WIDTH/2+.1),1,0,.2,4,12)
    slab(0,1,BACK-.1,WIDTH,4,.2)
    plate=slab(0,top/2,travel(0)-halfDepth,WIDTH-.02,top,halfDepth*2,true)
    slab(0,top+.52,block-.15,WIDTH,1,.3)
  }
  function add(pos,launch=false) {
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z)
      .setLinearDamping(.17).setAngularDamping(2.8).setCcdEnabled(launch))
    // Rapier dilates the core by the rounding radius along every axis.
    const shape=R.ColliderDesc.roundCylinder(HEIGHT/2-RIM,.5-RIM,RIM)
      .setContactSkin(.005).setMass(settings.mass)
      .setFriction(settings.friction).setRestitution(settings.bounce)
    world.createCollider(shape,body)
    if(!launch && (count===100||tier)){
      // A fixed pose per token keeps the engraving attached as neighbours fall.
      body.setRotation(initialRotation(coins.length),true)
    }
    if(launch) {
      body.setRotation(pitch,true)
      body.setLinvel({x:0,y:-slope*RAIL.speed,z:RAIL.speed},true)
      body.setAngvel({x:.8,y:1.1,z:.2},true)
    }
    coins.push({body,id:launch?count+inserted:coins.length+1,
      stage:launch?'air':tier&&pos.y>top?'upper':'lower',vx:0,vy:0,vz:launch?RAIL.speed:0})
  }
  if(!saved)for(let i=0;i<count;i++)add(tier?opening(i,offset):count===1?{x:0,y:2,z:0}:count===100?layout(i):initial(i))
  function drop(x) {
    if(!Number.isFinite(x)||Math.abs(x)>LIMIT||feed||coins.length>=CAP||tick<cooldown)return false
    feed={x,exit:tick+Math.round(RAIL.seconds/dt)}
    inserted++
    cooldown=tick+Math.ceil(.17/dt)
    return true
  }
  function step() {
    if(feed && tick>=feed.exit){
      add(guided(feed.x,0,tier),true)
      feed=null
      landingUntil=tick+Math.ceil((tier?.145:.22)/dt)
    }
    ++tick
    // Resolve the fast descent of a newly inserted disc at up to 1/480 s.
    const subdivisions=tick<=landingUntil&&(!tier||landingUntil-tick<.11/dt)?Math.max(1,Math.ceil(dt*480)):1
    world.timestep=dt/subdivisions
    for(let part=1;part<=subdivisions;part++){
      const t=(tick-1+part/subdivisions)*dt
      plate.setNextKinematicTranslation({x:0,y:top/2,z:travel(t)-halfDepth})
      world.step()
    }
    contact.impact=contact.edge=contact.slide=0
    const front=travel(tick*dt),belt=plate.linvel().z
    for(let i=coins.length-1;i>=0;i--){
      const item=coins[i], b=item.body
      if(b.isSleeping())continue
      const {x,y,z}=b.translation(),v=b.linvel(),q=b.rotation(),w=b.angvel()
      if(!Number.isFinite(x+y+z+v.x+v.y+v.z+w.x+w.y+w.z+q.x+q.y+q.z+q.w))throw Error('物理演算で非有限値を検出')
      if(tier){
        if(item.stage==='air'&&z<front&&y>=top-.03&&y<top+.28&&Math.abs(v.y)<3){
          // End the expensive landing window only for the current disc, after two more
          // 120 Hz ticks of refined contact. CCD stays enabled throughout the stroke.
          if(adaptive&&item.id===count+inserted&&Math.abs(v.y)<1)
            landingUntil=Math.min(landingUntil,tick+Math.ceil(2*STEP/dt))
          item.stage='upper'
          events.push({type:'upper',id:item.id,tick})
        }
        if(item.stage!=='lower'&&y<top*.47&&z>front){
          if(item.stage==='upper'){
            transferred++
            events.push({type:'transfer',id:item.id,tick})
          }
          item.stage='lower'
        }
      }
      if(y<-.15 && z<FRONT-.5 && !(tier&&Math.abs(x)>TIER.slotX-.5&&z>TIER.slotBack-.5&&z<TIER.slotFront+.5))
        throw Error('盤面の貫通を検出 '+JSON.stringify({x,y,z,tick}))
      if(y< -1.4){
        const side=z<FRONT-.5
        if(tier)events.push({type:side?'side':'front',id:item.id,tick})
        world.removeRigidBody(b)
        coins.splice(i,1)
        if(side)lost++
        else fallen++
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
    if(count+inserted!==coins.length+Number(!!feed)+fallen+lost)throw Error('枚数が一致しません')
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
      const p=guided(feed.x,(feed.exit-tick)*dt,tier)
      poses.set([p.x,p.y,p.z,pitch.x,0,0,pitch.w],coins.length*7)
    }
    return {poses,feedingX:feed?.x,edge:travel(tick*dt),time:tick*dt,inserted,fallen,lost,transferred,tier,count:size}
  }
  function save(){
    if(!tier||feed||tick%CYCLE_TICKS!==0||dt!==STEP)throw Error('往復の終端で保存してください')
    return {format:2,engine:R.version(),tick,inserted,fallen,lost,transferred,plate:plate.handle,
      coins:coins.map(({body,...item})=>({...item,handle:body.handle})),bytes:world.takeSnapshot()}
  }
  function trace(){
    return coins.map(c=>({id:c.id,stage:c.stage,body:c.body}))
  }
  return {world,step,drop,snapshot,contact,events,save,trace,dispose:()=>world.free()}
}
