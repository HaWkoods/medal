import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT,FRONT,lip,RUN,TOE,RISE,layout,initial,edge} from '../../apps/lab/physics.js'
await R.init()

// Track only the original bottom layer, with no insertions during the first stroke.
function stroke(dt,config){
  const sim=makeWorld(R,100,dt,config)
  const start=new Map(),climbed=new Set(),streak=new Map()
  let rear=null,lead=null,side=0,first=null,last=0,atPush=0
  try{
    sim.world.forEachRigidBody(b=>{
      if(b.isDynamic()&&b.translation().y<.1)start.set(b.handle,b.translation())
    })
    assert.equal(start.size,88)
    for(let frame=1;frame<=144;frame++){
      for(let j=0;j<Math.round(1/(60*dt));j++)sim.step()
      const list=[]
      sim.world.forEachRigidBody(b=>{
        const a=start.get(b.handle)
        if(!a)return
        const p=b.translation()
        if(p.z>=FRONT||p.y<0)return
        if(p.z-a.z>.05){
          if(a.z< -2&&rear===null)rear=frame
          if(a.z>3&&lead===null)lead=frame
        }
        side=Math.max(side,Math.abs(a.x-p.x))
        list.push({p,b})
      })
      const seen=new Set()
      for(const a of list)for(const b of list){
        const dy=a.p.y-b.p.y
        if(dy<HEIGHT*.55||dy>HEIGHT*2)continue
        const dx=a.p.x-b.p.x,dz=a.p.z-b.p.z
        if(dx*dx+dz*dz>=.9**2)continue
        let touching=false
        sim.world.contactPair(a.b.collider(0),b.b.collider(0),m=>{
          if(m.numSolverContacts()>0 && Math.abs(m.normal().y)>.55)touching=true
        })
        if(!touching)continue
        const key=a.b.handle+'|'+b.b.handle
        seen.add(key)
        const frames=(streak.get(key)??0)+1
        streak.set(key,frames)
        if(frames>=4){
          climbed.add(a.b.handle)
          if(first===null)first=frame
        }
      }
      for(const key of streak.keys())if(!seen.has(key))streak.delete(key)
      const s=sim.snapshot()
      assert.equal(s.count+s.fallen,100)
      if(frame===108)atPush=s.fallen
      last=s.fallen
    }
    return {rear,lead,side:+side.toFixed(3),first,climbed:climbed.size,atPush,fallen:last}
  }finally{sim.dispose()}
}
for(const dt of [STEP,STEP/2]){
  test('先頭への動きの伝達と新規乗り上げ '+dt,()=>{
    const flat=stroke(dt,{rise:0})
    const r=stroke(dt)
    console.log('PILE',JSON.stringify({dt,flat,edge:r}))
    assert.ok(r.rear&&r.lead&&r.lead>r.rear)
    assert.ok(r.first>r.lead && r.first<=108 && r.climbed>flat.climbed)
    assert.ok(r.side>.1 && r.fallen>0)
  })
}
test('8往復で51枚を投入し、初回以降も落下がある',()=>{
  const sim=makeWorld(R,100)
  try{
    const sequence=[]
    for(let step=0;step<8*432;step++){
      if(step>=432&&(step-432)%60===0){
        const n=(step-432)/60
        assert.ok(sim.drop([0,-2,2,-4,4,-1,1][n%7]))
      }
      sim.step()
      if((step+1)%432===0){
        const s=sim.snapshot()
        assert.equal(s.count+s.fallen,s.inserted+100)
        sequence.push(s.fallen)
      }
    }
    console.log('WAVE',JSON.stringify(sequence))
    assert.equal(sim.snapshot().inserted,51)
    assert.ok(sequence.at(-1)>sequence[0])
  }finally{sim.dispose()}
})
test('初期配置は押し板・坂・他のメダルと交差しない',()=>{
  for(const [count,place] of [[100,layout],[1000,initial]]){
    const medals=Array.from({length:count},(_,i)=>place(i))
    for(const [i,a] of medals.entries()){
      assert.ok(a.z-.5>=edge(0)&&a.z+.5<FRONT-RUN)
      for(let k=0;k<i;k++){
        const b=medals[k]
        if(Math.abs(a.y-b.y)<HEIGHT)assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=1)
      }
    }
  }
})
test('斜面の両端が寸法通りに床と出口に一致する',()=>{
  for(const run of [.22,.45,RUN,.76])for(const toe of [0,TOE,.03]){
    const rise=RISE
    const {y,z,angle,length,thickness}=lip(rise,run,toe)
    for(const sign of [-1,1]){
      const py=y+Math.cos(angle)*thickness/2+sign*Math.sin(angle)*length/2
      const pz=z-Math.sin(angle)*thickness/2+sign*Math.cos(angle)*length/2
      assert.ok(Math.abs(py-(sign<0?toe:rise))<1e-9)
      assert.ok(Math.abs(pz-(sign<0?FRONT-run:FRONT))<1e-9)
    }
  }
})
if(process.env.MEDAL_SWEEP==='1')test('前端の寸法60通りを比較',()=>{
  for(const toe of [0,.012,.018,.025,.032]){
    for(const run of [.22,.42,.6,.76]){
      for(const rise of [.12,.16,.20]){
        console.log('TRIAL',toe,run,rise,JSON.stringify(stroke(STEP,{run,rise,toe})))
      }
    }
  }
})
