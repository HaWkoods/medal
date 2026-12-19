import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT} from '../../apps/lab/physics.js'
await R.init()

for(const dt of [STEP,STEP/2]){
  test('単体の衝撃・反発と接地後の滑走距離 '+dt,()=>{
    const sim=makeWorld(R,1,dt)
    try {
      let coin
      sim.world.forEachRigidBody(b=>{if(b.isDynamic())coin=b})
      let hit=0,apex=0,speed=0
      for(let i=1;i<=Math.round(.6/dt);i++){
        const before=coin.linvel().y
        sim.step()
        const vy=coin.linvel().y
        if(!hit&&before< -10&&vy>before+10)hit=i*dt
        if(hit){
          apex=Math.max(apex,coin.translation().y)
          speed=Math.max(speed,vy)
        }
      }
      const riseMm=(apex-HEIGHT/2)*25
      const base=coin.translation()
      coin.setLinvel({x:10,y:0,z:0},true)
      for(let i=0;i<Math.round(.4/dt);i++)sim.step()
      const slideMm=(coin.translation().x-base.x)*25
      const after=coin.linvel()
      const drift=Math.hypot(after.x,after.z)*25
      console.log('WEIGHT',JSON.stringify({dt,hit,riseMm,speed,slideMm,drift,mass:coin.mass()}))
      assert.ok(Math.abs(coin.mass()-.008)<1e-6)
      assert.ok(hit>=.09&&hit<=.12)
      assert.ok(slideMm>0)
    } finally {sim.dispose()}
  })
}
