import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,TIER} from '../../apps/lab/physics.js'
await R.init()

for(const dt of [STEP,STEP/2]){
  test('同じ個体が上段から下段へ落ち、前進で下段の個体を押す '+dt,()=>{
    const sim=makeWorld(R,TIER.count,dt)
    try{
      const list=sim.trace(),upper=list.filter(c=>c.stage==='upper'),lower=list.filter(c=>c.stage==='lower')
      const origins=new Map(lower.map(c=>[c.id,c.body.translation().z]))
      const landed=new Map(),pushed=new Set(),moved=new Set()
      assert.ok(sim.drop(0))
      for(let i=1;i<=Math.round(3.6/dt);i++){
        sim.step()
        if(i*dt<1.8)continue
        for(const a of upper){
          if(!a.body.isValid())continue
          const p=a.body.translation()
          if(p.y>.3)continue
          if(!landed.has(a.id))landed.set(a.id,p.z)
          if(p.z-landed.get(a.id)<.1)continue
          for(const b of lower){
            if(!b.body.isValid())continue
            const q=b.body.translation()
            if(q.z<=p.z||q.z-p.z>1.06||Math.abs(p.x-q.x)>1.06)continue
            sim.world.contactPair(a.body.collider(0),b.body.collider(0),m=>{
              if(m.numSolverContacts()&&Math.abs(m.normal().z)>.4&&q.z-origins.get(b.id)>.04){
                pushed.add(a.id)
                moved.add(b.id)
              }
            })
          }
        }
      }
      const {poses,...frame}=sim.snapshot()
      console.log('TIER',dt,JSON.stringify({frame,pushed:[...pushed],moved:[...moved]}))
      console.log('EVENTS',JSON.stringify(sim.events))
      const route=sim.events.filter(e=>e.id===TIER.count+1)
      assert.deepEqual(route.map(e=>e.type),['upper','transfer'])
      assert.ok(route[0].tick<route[1].tick && route[1].tick*dt<1.8)
      assert.ok(pushed.size>0&&moved.size>0)
      for(const id of pushed)assert.ok(sim.events.some(e=>e.type==='transfer'&&e.id===id))
      assert.equal(frame.count+frame.fallen+frame.lost,TIER.count+1)
    }finally{sim.dispose()}
  })
}
test('往復ごとに保存して投入を継続',()=>{
  let saved
  const exits=new Set()
  for(const x of [0,-4,4,-5.95,5.95,1,0,0,-1,2,-2,0]){
    const sim=makeWorld(R,TIER.count,STEP,{saved})
    try{
      const start=performance.now()
      assert.ok(sim.drop(x))
      for(let i=0;i<432;i++)sim.step()
      for(const e of sim.events)if(['front','side'].includes(e.type)){
        assert.ok(!exits.has(e.id))
        exits.add(e.id)
      }
      saved=sim.save()
      const {poses,...f}=sim.snapshot()
      console.log('TURN',JSON.stringify(f),Math.round(performance.now()-start),saved.bytes.length,JSON.stringify(sim.events.slice(-5)))
      assert.equal(f.count+exits.size,f.inserted+TIER.count)
    }finally{sim.dispose()}
  }
  assert.ok(saved.fallen>0 && saved.lost>0 && saved.transferred>0)
  assert.equal(saved.fallen+saved.lost,exits.size)
})
