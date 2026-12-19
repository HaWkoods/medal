import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,TIER,CYCLE_SECONDS,CYCLE_TICKS,cycleEdge} from '../../apps/lab/physics.js'
await R.init()

for(const dt of [STEP,STEP/2]){
  test('同じ個体が上段から下段へ落ち、前進で下段の個体を押す '+dt,()=>{
    const sim=makeWorld(R,TIER.count,dt)
    try{
      const list=sim.trace(),upper=list.filter(c=>c.stage==='upper'),lower=list.filter(c=>c.stage==='lower')
      const origins=new Map(lower.map(c=>[c.id,c.body.translation().z]))
      const landed=new Map(),pushed=new Set(),moved=new Set()
      const lead=lower.filter(c=>origins.get(c.id)>4&&c.body.translation().y<.3)
      const motion=new Map()
      assert.equal(lead.length,10)
      assert.ok(sim.drop(0))
      for(let i=1;i<=Math.round(CYCLE_SECONDS/dt);i++){
        sim.step()
        for(const b of lead){
          if(!motion.has(b.id)&&b.body.isValid()&&b.body.translation().z-origins.get(b.id)>.04)motion.set(b.id,i*dt)
        }
        if(i*dt<CYCLE_SECONDS/2)continue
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
      const drops=sim.events.filter(e=>e.type==='transfer').map(e=>e.tick*dt)
      console.log('TIMES',dt,JSON.stringify({drops,front:[...motion.values()]}))
      assert.equal(route[0]?.type,'upper')
      assert.ok(route[0].tick*dt<CYCLE_SECONDS/2)
      assert.ok(drops.length>=2&&drops.length<10)
      assert.ok(drops.at(-1)-drops[0]>.1)
      assert.ok(motion.size>0)
      assert.ok(Math.min(...motion.values())>CYCLE_SECONDS*.75)
      assert.ok(drops.at(-1)<Math.min(...motion.values()))
      assert.ok(sim.trace().filter(c=>c.stage==='upper').length>=15)
      assert.ok(pushed.size>0&&moved.size>0)
      for(const id of pushed)assert.ok(sim.events.some(e=>e.type==='transfer'&&e.id===id))
      assert.equal(frame.count+frame.fallen+frame.lost,TIER.count+1)
    }finally{sim.dispose()}
  })
}
test('往復ごとに保存して投入を継続',()=>{
  let saved
  const exits=new Set()
  let firstTransfer=0
  for(const x of [0,-4,4,-5.95,5.95,1,0,0,-1,2,-2,0]){
    const sim=makeWorld(R,TIER.count,STEP,{saved})
    try{
      const start=performance.now()
      assert.ok(sim.drop(x))
      for(let i=0;i<CYCLE_TICKS;i++)sim.step()
      for(const e of sim.events)if(e.type==='transfer'&&e.id===TIER.count+1){
        assert.equal(firstTransfer,0)
        firstTransfer=e.tick
      }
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
  assert.ok(firstTransfer>CYCLE_TICKS)
  assert.ok(saved.fallen>0 && saved.lost>0 && saved.transferred>0)
  assert.equal(saved.fallen+saved.lost,exits.size)
})

test('旧周期の終端から剛体と累計を保って再開し、新形式で保存する',async()=>{
  // CI uses the original v0.4.0 world. A standalone checkout can exercise the clock conversion offline.
  const legacy=process.env.MEDAL_CHECK_LEGACY==='1'?await import('../../.legacy/apps/lab/physics.js'):null
  const first=(legacy?.makeWorld??makeWorld)(R,TIER.count)
  let old,poses
  try{
    assert.ok(first.drop(0))
    for(let i=0;i<(legacy?432:CYCLE_TICKS);i++)first.step()
    const end=first.save()
    old=legacy?end:{...end,format:1,tick:432}
    assert.equal(old.format,1)
    if(legacy)assert.equal(old.transferred,11)
    poses=first.snapshot().poses
  }finally{first.dispose()}
  for(const bad of [{...old,tick:431},{...old,format:3},{...old,engine:'unknown'}]){
    assert.throws(()=>makeWorld(R,TIER.count,STEP,{saved:bad}),/保存版/)
  }
  const restored=makeWorld(R,TIER.count,STEP,{saved:old})
  try{
    const start=restored.snapshot()
    assert.equal(start.time,CYCLE_SECONDS)
    assert.equal(start.edge,cycleEdge(0))
    assert.deepEqual(start.poses,poses)
    assert.equal(start.inserted,1)
    assert.equal(start.transferred,old.transferred)
    assert.equal(start.fallen,old.fallen)
    assert.equal(start.lost,old.lost)
    assert.deepEqual(restored.trace().map(c=>c.id),old.coins.map(c=>c.id))
    assert.ok(restored.drop(1))
    restored.step()
    assert.throws(()=>restored.save(),/終端/)
    for(let i=1;i<CYCLE_TICKS;i++)restored.step()
    const next=restored.save()
    assert.equal(next.tick,2*CYCLE_TICKS)
    assert.equal(next.format,2)
    assert.equal(next.inserted,2)
    assert.equal(next.coins.length+next.fallen+next.lost,2+TIER.count)
  }finally{restored.dispose()}
})
