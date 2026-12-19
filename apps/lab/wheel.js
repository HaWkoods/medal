import {STEP,G,LIMIT} from './physics.js'
export const N=12,PART=Math.PI*2/N,OUTER=6.1,INNER=3.55,BALL=.52
const yaw=a=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)})
export function pocketAt(x,z,angle){
  const a=Math.atan2(x,z)-angle
  return Math.floor(((a%(2*Math.PI)+2*Math.PI)%(2*Math.PI))/PART)+1
}
export function makeWheel(R,dt=STEP,phase=0) {
  const world=new R.World({x:0,y:-G,z:0})
  world.timestep=dt
  const hub=world.createRigidBody(R.RigidBodyDesc.fixed())
  world.createCollider(R.ColliderDesc.cylinder(.65,INNER).setTranslation(0,-.65,0).setFriction(.14),hub)
  const rotor=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setRotation(yaw(phase)))
  world.createCollider(R.ColliderDesc.cylinder(.15,OUTER+.15).setTranslation(0,-1.37,0),rotor)
  for(let i=0;i<N;i++){
    const a=i*PART,d=(INNER+OUTER)/2
    world.createCollider(R.ColliderDesc.cuboid(.07,.83,(OUTER-INNER)/2)
      .setTranslation(d*Math.sin(a),-.39,d*Math.cos(a)).setRotation(yaw(a)).setRestitution(.34),rotor)
  }
  for(let i=0;i<48;i++){
    const a=i*Math.PI/24
    world.createCollider(R.ColliderDesc.cuboid(.43,1.45,.11)
      .setTranslation(OUTER*Math.sin(a),.13,OUTER*Math.cos(a)).setRotation(yaw(a)),rotor)
  }
  const start={x:0,y:.9,z:-2.65}
  let tick=0,angle=phase,body=null,launch=0,pocket=0,timeout=false,impact=0
  function drop(x){
    if(body||!Number.isFinite(x)||Math.abs(x)>LIMIT)return false
    body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z)
      .setLinvel(x*1.45,0,10).setCcdEnabled(true))
    world.createCollider(R.ColliderDesc.ball(BALL).setMass(.024).setFriction(.18).setRestitution(.2),body)
    launch=tick
    return true
  }
  function step(){
    tick++
    if(pocket||timeout)return 0
    angle=phase+.85*tick*dt
    rotor.setNextKinematicRotation(yaw(angle))
    const vy=body?.linvel().y??0
    world.step()
    if(!body)return 0
    const {x,y,z}=body.translation()
    if(!Number.isFinite(x+y+z)||Math.hypot(x,z)>OUTER+.1||y< -1.22)throw Error('ボールの盤外移動を検出')
    if(y<-.53&&Math.hypot(x,z)>INNER)pocket=pocketAt(x,z,angle)
    else if((tick-launch)*dt>=8)timeout=true
    impact=vy< -3?Math.max(0,body.linvel().y-vy):0
    return impact
  }
  function snapshot(){
    const p=body?.translation()??start
    return {wheel:true,poses:new Float32Array([p.x,p.y,p.z]),angle,pocket,timeout,
      time:tick*dt,count:1,inserted:body?1:0,fallen:pocket?1:0}
  }
  return {world,step,snapshot,drop,dispose:()=>world.free()}
}
