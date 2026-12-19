import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,HEIGHT,RAIL,layout} from '../../apps/lab/physics.js'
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
      const heightErrorMm=(apex-HEIGHT/2)*25
      const base=coin.translation()
      const riseMm=(apex-base.y)*25
      coin.setLinvel({x:10,y:0,z:0},true)
      for(let i=0;i<Math.round(.4/dt);i++)sim.step()
      const slideMm=(coin.translation().x-base.x)*25
      const after=coin.linvel()
      const drift=Math.hypot(after.x,after.z)*25
      console.log('WEIGHT',JSON.stringify({dt,hit,heightErrorMm,riseMm,speed,slideMm,drift,mass:coin.mass()}))
      assert.ok(Math.abs(coin.mass()-.008)<1e-6)
      assert.ok(hit>=.09&&hit<=.12)
      assert.ok(Math.abs(heightErrorMm)<1 && riseMm>=0 && riseMm<=1)
      assert.ok(speed*25<65)
      assert.ok(slideMm>=5 && slideMm<=8)
      assert.ok(drift<=1)
    } finally {sim.dispose()}
  })
}

test('初期配置は同じ層で重ならず、上の12枚は下の2枚以上にまたがる',()=>{
  const positions=Array.from({length:100},(_,i)=>layout(i))
  for(const a of positions){
    let supports=0
    for(const b of positions){
      if(a===b)continue
      const d=Math.hypot(a.x-b.x,a.z-b.z)
      if(a.y===b.y)assert.ok(d>1.01)
      else if(a.y>b.y&&d<1)supports++
    }
    if(a.y>.1)assert.ok(supports>=2)
  }
})

for(const dt of [STEP,STEP/2]){
  test('レールで加速して出口を通り、着地で衝撃が出る '+dt,()=>{
    const sim=makeWorld(R,1,dt)
    try{
      for(let i=0;i<Math.round(.5/dt);i++)sim.step()
      assert.ok(sim.drop(-2))
      let prev=sim.snapshot().poses[9],vz=0,hit=0
      const n=Math.round(RAIL.seconds/dt)
      for(let i=0;i<n;i++){
        sim.step()
        const f=sim.snapshot()
        assert.equal(f.count,2)
        assert.equal(f.feedingX,-2)
        assert.equal(f.poses[7],-2)
        const speed=(f.poses[9]-prev)/dt
        assert.ok(speed>vz)
        vz=speed;prev=f.poses[9]
        assert.ok(sim.contact.impact<1)
      }
      assert.ok(Math.abs(prev-RAIL.z)<.001)
      for(let i=1;i<=Math.round(.4/dt);i++){
        const impact=sim.step()
        if(impact>5&&!hit)hit=i*dt
        assert.equal(sim.snapshot().feedingX,undefined)
      }
      assert.ok(hit>.06&&hit<.12,hit)
      assert.equal(sim.snapshot().count,2)
      console.log('RAIL',dt,vz,hit)
    }finally{sim.dispose()}
  })
}

test('最短間隔で中央に連続投入してもレール上の枚数を含めて保存する',()=>{
  const sim=makeWorld(R,100)
  let strikes=0,sliding=0,knocks=0
  try{
    for(let i=0;i<720;i++){
      if(i<420 && i%21===0){
        assert.ok(sim.drop(0))
        assert.equal(sim.drop(1),false)
        const s=sim.snapshot()
        assert.equal(s.feedingX,0)
        assert.equal(s.count+s.fallen,100+s.inserted)
      }
      if(sim.step()>3)strikes++
      if(sim.contact.slide>4)sliding++
      if(sim.contact.edge>1.2)knocks++
    }
    const f=sim.snapshot()
    assert.equal(f.inserted,20)
    assert.equal(f.feedingX,undefined)
    assert.equal(f.count+f.fallen,120)
    assert.ok(strikes>0&&sliding>0&&knocks>0)
    console.log('BURST',f.count,f.fallen,strikes,sliding,knocks)
  }finally{sim.dispose()}
})
