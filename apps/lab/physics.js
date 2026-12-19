// One unit is 25 mm. The rendered bevels and lettering have no collision geometry.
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
export const settings={mass:.008,friction:.34,bounce:.13}
export function initial(i) {
  const j=i%100
  const row=Math.floor(j/12)
  if(j>=96)return {x:(j-97.5)*1.25,y:TOP+.054+Math.floor(i/100)*.1,z:-3.23}
  return {x:(j%12-5.5)*1.032+(row%2?.25:-.25),y:.054+Math.floor(i/100)*.1,z:-2.44+row*.999}
}

export function makeWorld(R,count,dt=STEP) {
  if(![1,100,500,1000].includes(count))throw Error('unsupported preset')
  const world=new R.World({x:0,y:-G,z:0})
  world.timestep=dt
  world.numSolverIterations=5
  world.maxCcdSubsteps=2
  let tick=0,inserted=0,fallen=0,impact=0,cooldown=0,landingUntil=0
  const coins=[]
  function slab(x,y,z,w,h,d,moving=false) {
    const desc=moving?R.RigidBodyDesc.kinematicPositionBased():R.RigidBodyDesc.fixed()
    const body=world.createRigidBody(desc.setTranslation(x,y,z))
    world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setFriction(.37).setRestitution(.09),body)
    return body
  }
  slab(0,-.35,(FRONT+BACK)/2,WIDTH,.7,FRONT-BACK)
  for(const side of [-1,1])slab(side*(WIDTH/2+.1),1,0,.2,4,12)
  slab(0,1,BACK-.1,WIDTH,4,.2)
  const plate=slab(0,TOP/2,edge(0)-2,WIDTH-.02,TOP,4,true)
  slab(0,TOP+.52,BLOCK-.15,WIDTH,1,.3)
  function add(pos,launch=false) {
    const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z)
      .setLinearDamping(.17).setAngularDamping(.9).setCcdEnabled(launch))
    const shape=R.ColliderDesc.cylinder(HEIGHT/2,.5).setContactSkin(.005).setMass(settings.mass)
      .setFriction(settings.friction).setRestitution(settings.bounce)
    world.createCollider(shape,body)
    if(launch) {
      body.setLinvel({x:0,y:-3,z:6.4},true)
      body.setAngvel({x:1.3,y:5,z:.4},true)
    }
    coins.push({body,vy:0})
  }
  for(let i=0;i<count;i++)add(count===1?{x:0,y:2,z:0}:initial(i))
  function drop(x) {
    if(!Number.isFinite(x)||Math.abs(x)>LIMIT||coins.length>=CAP||tick<cooldown)return false
    add({x,y:2.1,z:-3.53},true)
    inserted++
    landingUntil=tick+Math.ceil(.22/dt)
    cooldown=tick+Math.ceil(.17/dt)
    return true
  }
  function step() {
    ++tick
    // Resolve the fast descent of a newly inserted disc at up to 1/480 s.
    const subdivisions=tick<=landingUntil?Math.max(1,Math.ceil(dt*480)):1
    world.timestep=dt/subdivisions
    for(let part=1;part<=subdivisions;part++){
      const t=(tick-1+part/subdivisions)*dt
      plate.setNextKinematicTranslation({x:0,y:TOP/2,z:edge(t)-2})
      world.step()
    }
    impact=0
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
      if(item.vy< -3 && v.y>item.vy+3)impact=Math.max(impact,v.y-item.vy)
      item.vy=v.y
    }
    if(count+inserted!==coins.length+fallen)throw Error('枚数が一致しません')
    return impact
  }
  function snapshot() {
    const poses=new Float32Array(coins.length*7)
    coins.forEach(({body},i)=>{
      const p=body.translation(),q=body.rotation()
      poses.set([p.x,p.y,p.z,q.x,q.y,q.z,q.w],i*7)
    })
    return {poses,edge:edge(tick*dt),time:tick*dt,inserted,fallen,count:coins.length}
  }
  return {world,step,drop,snapshot,dispose:()=>world.free()}
}
