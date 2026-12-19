// Isolate the fixed-step simulation from the HTTP loop. The browser never submits a result.
import {parentPort} from 'node:worker_threads'
import R from '../lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,TIER,CYCLE_TICKS} from '../lab/physics.js'
await R.init()
parentPort.on('message',({lane,saved})=>{
  let sim
  try{
    sim=makeWorld(R,TIER.count,STEP,{saved})
    if(!sim.drop(lane/20))throw Error('投入できません')
    const frames=[]
    let peak=0,knock=0,slide=0
    // Record 40 Hz for presentation. All contacts still run at 120 Hz or faster.
    for(let i=1;i<=CYCLE_TICKS;i++){
      peak=Math.max(peak,sim.step())
      knock=Math.max(knock,sim.contact.edge)
      slide=Math.max(slide,sim.contact.slide)
      if(i%3===0){
        const {poses,...s}=sim.snapshot()
        frames.push({...s,poses:Buffer.from(poses.buffer).toString('base64'),peak,knock,slide})
        peak=knock=slide=0
      }
    }
    const {bytes,...metadata}=sim.save()
    parentPort.postMessage({bytes,metadata,frames,events:sim.events})
  }catch(error){parentPort.postMessage({error:String(error.message)})}
  finally{sim?.dispose()}
})
