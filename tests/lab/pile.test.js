import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT,FRONT,lip} from '../../apps/lab/physics.js'
await R.init()

// Keep handles only in the test. No bodies are added in this experiment.
function stroke(dt,config){
  const sim=makeWorld(R,100,dt,config)
  const start=new Map(),climbed=new Set(),streak=new Map()
  let crest=0,near=0,rear=null,lead=null,side=0,peak=0,first=null,largest=0,last=0,atPush=0
  try{
    sim.world.forEachRigidBody(b=>{
      if(b.isDynamic()&&b.translation().y<.1)start.set(b.handle,b.translation())
    })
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
          if(m.numSolverContacts()>0)touching=true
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
      peak=Math.max(peak,seen.size)
      const s=sim.snapshot()
      assert.equal(s.count+s.fallen,100)
      if(frame===108)atPush=s.fallen
      largest=Math.max(largest,s.fallen-last)
      last=s.fallen
    }
    return {crest:near?+(crest/near).toFixed(3):null,rear,lead,side:+side.toFixed(3),peak,first,climbed:climbed.size,atPush,fallen:last,largest}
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
test('同じ初期配置で高さと奥行きを比較',()=>{
  for(const toe of [0,.012,.018,.025,.032]){
    for(const run of [.22,.42,.6,.76]){
      for(const rise of [.12,.16,.20]){
        try {console.log('TRIAL',toe,run,rise,JSON.stringify(stroke(STEP,{run,rise,toe})))}
        catch(e){console.log('TRIAL',toe,run,rise,e.message)}
      }
    }
  }
})
