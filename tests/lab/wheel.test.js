import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWheel,pocketAt,N,PART} from '../../apps/lab/wheel.js'
import {STEP} from '../../apps/lab/physics.js'
await R.init()
test('盤の回転を除いた位置から入賞番号を復元',()=>{
  for(const angle of [0,12.2,60])for(let i=0;i<N;i++){
    const a=angle+PART*(i+.5)
    assert.equal(pocketAt(Math.sin(a),Math.cos(a),angle),i+1)
  }
})
test('24位相で刻みと投出方向を比較、入賞は一回まで',()=>{
  function shoot(dt,phase,direction){
    const sim=makeWheel(R,dt,phase)
    try{
      assert.ok(sim.drop(direction))
      assert.equal(sim.drop(0),false)
      for(let j=0;j<Math.ceil(8/dt);j++){
        sim.step()
        const f=sim.snapshot()
        if(f.pocket||f.timeout){
          assert.ok(f.pocket>=0 && f.pocket<=N)
          for(let k=0;k<20;k++)sim.step()
          assert.equal(sim.snapshot().pocket,f.pocket)
          return f.pocket
        }
      }
      assert.fail('no terminal state')
    }finally{sim.dispose()}
  }
  const series=[[STEP,0],[STEP/2,0],[STEP,3]].map(([dt,x])=>
    Array.from({length:24},(_,i)=>shoot(dt,i*Math.PI/12,x)))
  console.log('WHEEL',JSON.stringify(series))
  for(const row of series)assert.ok(new Set(row.filter(Boolean)).size>1)
})
