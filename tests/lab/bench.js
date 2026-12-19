import R from '../../apps/lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import { makeWorld,STEP } from '../../apps/lab/physics.js'
import { stats } from '../../apps/lab/metrics.js'
import { cpus } from 'node:os'
await R.init()
console.log('BENCH',cpus()[0].model,process.version,process.platform,R.version())
for(const n of [1,90,100,144,500,1000]){
  const sim=makeWorld(R,n)
  try{
    for(let i=0;i<30;i++)sim.step()
    const samples=[]
    for(let i=0;i<180;i++){
      const start=performance.now()
      sim.step()
      samples.push(performance.now()-start)
    }
    const {count,fallen}=sim.snapshot()
    console.log('BENCH',JSON.stringify({n,count,fallen,dt:STEP,...stats(samples)}))
  }finally{sim.dispose()}
}
