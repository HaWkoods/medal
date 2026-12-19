import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT,G,LIMIT,initial} from '../../apps/lab/physics.js'
import {stats} from '../../apps/lab/metrics.js'
await R.init()
for(const dt of [STEP,STEP/2]){
  test('落下と静止、摩擦 '+dt,()=>{
    const sim=makeWorld(R,1,dt)
    try {
      for(let i=0;i<Math.round(.05/dt);i++)sim.step()
      const y=sim.snapshot().poses[1]
      assert.ok(Math.abs(y-(2-.5*G*.05**2))<.1,y)
      for(let i=0;i<Math.round(1/dt);i++)sim.step()
      const rest=sim.snapshot().poses[1]
      assert.ok(Math.abs(rest-HEIGHT/2)<.015,rest)
      sim.world.forEachRigidBody(b=>{if(b.isDynamic())b.setLinvel({x:3,y:0,z:0},true)})
      for(let i=0;i<Math.round(.45/dt);i++)sim.step()
      const x=sim.snapshot().poses[0]
      assert.ok(x>0 && x<1,x)
      console.log('DROP',JSON.stringify({dt,y,rest,x}))
    }finally{sim.dispose()}
  })
}
test('左右端から投入・駆動・落下後も枚数が保存される',()=>{
  const sim=makeWorld(R,100)
  try {
    assert.equal(sim.drop(Infinity),false)
    assert.equal(sim.drop(LIMIT+.1),false)
    for(let i=0;i<600;i++){
      if(i%60===0)assert.ok(sim.drop(i%120?LIMIT:-LIMIT))
      if(i%60===0)assert.equal(sim.drop(0),false)
      sim.step()
    }
    const s=sim.snapshot()
    assert.equal(s.count+s.fallen,100+s.inserted)
    assert.ok(s.fallen>0)
    console.log('PUSH',s.inserted,s.count,s.fallen)
  }finally{sim.dispose()}
})
test('1枚の落下は一度だけ記録する',()=>{
  const sim=makeWorld(R,1)
  sim.world.forEachRigidBody(b=>{if(b.isDynamic())b.setTranslation({x:0,y:.5,z:6.2},true)})
  for(let i=0;i<120;i++)sim.step()
  assert.equal(sim.snapshot().fallen,1)
  assert.equal(sim.snapshot().count,0)
  sim.dispose()
})
test('初期配置と集計',()=>{
  assert.equal(new Set(Array.from({length:1000},(_,i)=>JSON.stringify(initial(i)))).size,1000)
  assert.deepEqual(stats([4,1,2,3]),{samples:4,median:2,p95:4,max:4})
  assert.equal(stats([]),null)
})
test('タイミングをずらして中央付近に投入し、板の往復中に追跡',()=>{
  const sim=makeWorld(R,100)
  try{
    for(let i=0;i<3600;i++){
      if(i%173===0)assert.ok(sim.drop(.45))
      sim.step()
    }
    const f=sim.snapshot()
    assert.equal(f.count+f.fallen,100+f.inserted)
    console.log('DURATION',f.count,f.fallen,f.inserted)
  }finally{sim.dispose()}
})
