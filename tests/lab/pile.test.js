import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT,FRONT,lip} from '../../apps/lab/physics.js'
await R.init()

// Keep handles only in the test. No bodies are added in this experiment.
function stroke(dt,config,repeat=false){
  const sim=makeWorld(R,100,dt,config)
  const start=new Map(),climbed=new Set(),streak=new Map()
  const centres=new Set(),sequence=[]
  let crest=0,near=0,rear=null,lead=null,side=0,peak=0,first=null,largest=0,last=0,atPush=0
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
        if(p.z>4.78&&p.z<4.84){crest+=p.y;near++}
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
          if(a.p.z>b.p.z)centres.add(a.b.handle)
          if(first===null)first=frame
        }
      }
      for(const key of streak.keys())if(!seen.has(key))streak.delete(key)
      peak=Math.max(peak,seen.size)
      const s=sim.snapshot()
      assert.equal(s.count+s.fallen,100)
      if(frame===108)atPush=s.fallen
      largest=Math.max(largest,s.fallen-last)
      last=s.fallen
    }
    if(repeat){
      for(let step=288;step<3456;step++){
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
    }
    return {sequence,frontOnTop:centres.size,crest:near?+(crest/near).toFixed(3):null,rear,lead,side:+side.toFixed(3),peak,first,climbed:climbed.size,atPush,fallen:last,largest}
  }finally{sim.dispose()}
}
for(const dt of [STEP,STEP/2]){
  test('押し板から先頭への動きの伝達と新規乗り上げ '+dt,()=>{
    const r=stroke(dt)
    console.log('PILE',dt,JSON.stringify(r))
    assert.ok(r.rear&&r.lead&&r.lead>r.rear)
  })
}
test('斜面の両端が寸法通りに床と出口に一致する',()=>{
  for(const run of [.22,.45,.6,.76])for(const toe of [0,.018,.03]){
    const rise=.16
    const {y,z,angle,length,thickness}=lip(rise,run,toe)
    for(const sign of [-1,1]){
      const py=y+Math.cos(angle)*thickness/2+sign*Math.sin(angle)*length/2
      const pz=z-Math.sin(angle)*thickness/2+sign*Math.cos(angle)*length/2
      assert.ok(Math.abs(py-(sign<0?toe:rise))<1e-9)
      assert.ok(Math.abs(pz-(sign<0?FRONT-run:FRONT))<1e-9)
    }
  }
})
test('初動と連続駆動',()=>{
  for(const [toe,run,rise] of [[0,.6,0],[.012,.6,.12],[.012,.76,.16],[.014,.60,.14],[.016,.6,.14],[.018,.6,.16],[.018,.42,.16],[.018,.6,.12]]){
    for(const dt of [STEP,STEP/2]){
      try {console.log('TRIAL',toe,run,rise,dt,JSON.stringify(stroke(dt,{run,rise,toe},dt===STEP)))}
      catch(e){console.log('TRIAL',toe,run,rise,dt,e.message)}
    }
  }
})
