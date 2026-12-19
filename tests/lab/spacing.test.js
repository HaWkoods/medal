import test from 'node:test'
import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,TIER,CYCLE_TICKS,tierLayout} from '../../apps/lab/physics.js'
await R.init()
for(const [dx,dz,supports,offset] of [
  [1.065,.893,[6,13,28,31,45],0],
  [1.065,.893,[6,13,28,51,56],.36],
  [1.045,.905,[6,13,28,31,45],0],
  [1.045,.905,[6,13,28,51,56],.29],
  [1.1,.88,[6,13,28,31,45],0],
  [1.1,.88,[6,13,28,51,56],.29]
]){
  test('盤面の間隔 '+[dx,dz,offset],()=>{
    let saved
    const history=[]
    for(const lane of [0,-4,4,-5.95,5.95,1,0,0,-1,2,-2,0]){
      const sim=makeWorld(R,TIER.count,STEP,{saved})
      try{
        if(!saved){
          const list=sim.trace()
          for(let i=0;i<65;i++){
            const j=i<60?i:supports[i-60]
            const row=Math.floor(j/10)
            const p=tierLayout(j)
            const x=p.x+(dx-1.065)*(j%10-4.5)+(i<60?0:.535)
            const z=p.z+(dz-.893)*row+(i<60?0:j>=50?offset:.06)
            const y=i<60?p.y:j>=50?.325:.16
            list[i].body.setTranslation({x,y,z},true)
          }
        }
        sim.drop(lane)
        for(let i=0;i<CYCLE_TICKS;i++)sim.step()
        saved=sim.save()
        history.push([saved.fallen,saved.lost,saved.transferred])
      }finally{sim.dispose()}
    }
    console.log('SPACING',dx,dz,offset,JSON.stringify(history))
  })
}
