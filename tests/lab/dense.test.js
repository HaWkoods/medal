import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {TIER,tierLayout,HEIGHT,STEP,CYCLE_TICKS,FEED_TICKS,makeWorld,initialBoard} from '../../apps/lab/physics.js'
import {stats} from '../../apps/lab/metrics.js'
await R.init()
test('144枚すべてが実体を持ち初期配置に交差がない',()=>{
  const start=initialBoard()
  assert.equal(start.count,144)
  const discs=Array.from({length:start.count},(_,i)=>tierLayout(i))
  assert.equal(discs.filter(p=>p.y>TIER.top).length,33)
  for(const [i,a] of discs.entries()){
    assert.ok(Number.isFinite(a.x+a.y+a.z))
    for(const b of discs.slice(0,i))if(Math.abs(a.y-b.y)<HEIGHT)
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=1)
  }
  const sim=makeWorld(R,TIER.dense)
  try{
    const init=sim.snapshot().poses
    for(let i=0;i<init.length;i++)assert.ok(Math.abs(init[i]-start.poses[i])<1e-6)
    assert.equal(sim.trace().length,start.count)
  }finally{sim.dispose()}
})
for(const dt of [STEP,STEP/2])test('密集した台で落下・押し合い・最前列の移動を確認 '+dt,()=>{
  const sim=makeWorld(R,TIER.dense,dt)
  try{
    const all=sim.trace(),upper=all.filter(c=>c.stage==='upper'),lower=all.filter(c=>c.stage==='lower')
    const z0=new Map(lower.map(c=>[c.id,c.body.translation().z]))
    const moved=new Set(),pushed=new Set(),landed=new Map()
    sim.drop(0)
    for(let tick=1;tick<=4/dt;tick++){
      sim.step()
      if(tick*dt<2)continue
      for(const a of upper){
        if(!a.body.isValid())continue
        const p=a.body.translation()
        if(p.y>.4)continue
        if(!landed.has(a.id))landed.set(a.id,p.z)
        if(p.z-landed.get(a.id)<.1)continue
        for(const b of lower){
          if(!b.body.isValid())continue
          const q=b.body.translation()
          if(q.z<=p.z||q.z-p.z>1.1||Math.abs(q.x-p.x)>1.1||q.z-z0.get(b.id)<.04)continue
          sim.world.contactPair(a.body.collider(0),b.body.collider(0),m=>{
            if(m.numSolverContacts()&&Math.abs(m.normal().z)>.4){pushed.add(a.id);moved.add(b.id)}
          })
        }
      }
    }
    const {poses,...f}=sim.snapshot()
    const front=lower.filter(c=>z0.get(c.id)>4&&c.body.isValid()&&c.body.translation().z-z0.get(c.id)>.04).length
    console.log('DENSE',dt,JSON.stringify({f,pushed:pushed.size,moved:moved.size,front}))
    assert.ok(pushed.size>0&&moved.size>0&&front>0)
    assert.ok(f.transferred>0&&f.transferred<upper.length)
    assert.equal(f.count+f.fallen+f.lost,145)
  }finally{sim.dispose()}
})
test('密集盤面で左右へ連続投入し全個体を引き継ぐ',()=>{
  let saved
  for(let k=0;k<3;k++){
    const sim=makeWorld(R,TIER.dense,STEP,{saved})
    const costs=[]
    try{
      for(let i=0;i<CYCLE_TICKS;i++){
        if(i%FEED_TICKS===0&&i+FEED_TICKS<=CYCLE_TICKS)assert.ok(sim.drop(5.7*Math.sin((i+17*k)*.061)))
        const start=performance.now()
        sim.step()
        costs.push(performance.now()-start)
      }
      saved=sim.save()
      const {poses,...f}=sim.snapshot()
      console.log('DENSE charge',k,JSON.stringify({f,...stats(costs),ms:Math.round(costs.reduce((a,b)=>a+b))}))
      assert.equal(f.count+f.fallen+f.lost,TIER.dense+f.inserted)
      assert.equal(f.inserted,(k+1)*Math.floor(CYCLE_TICKS/FEED_TICKS))
      assert.equal(new Set(saved.coins.map(c=>c.id)).size,f.count)
    }finally{sim.dispose()}
  }
})

for(const [rise,run] of [[.16,.42],[.11,.5],[.08,.56],[.05,.68],[.025,.82]]){
  test('密集盤面の斜面比較 '+rise,()=>{
    const sim=makeWorld(R,TIER.dense,STEP,{rise,run,toe:.002})
    try{
      const trace=sim.trace().slice(0,60)
      const rows=()=>Array.from({length:6},(_,j)=>trace.slice(j*10,j*10+10).filter(c=>c.body.isValid()).map(c=>+c.body.translation().z.toFixed(2)))
      for(let k=0;k<4;k++){
        for(let i=0;i<CYCLE_TICKS;i++){
          if(i===0)sim.drop(0)
          else if(k&&i%48===0)sim.drop(5*Math.sin(i*.1+k))
          sim.step()
        }
        const {poses,...f}=sim.snapshot()
        console.log('RAMP',rise,k,JSON.stringify([f,k===0?rows():rows()[5]]))
      }
    }finally{sim.dispose()}
  })
}
