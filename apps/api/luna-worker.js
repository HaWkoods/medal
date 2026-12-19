// One world per stroke. Only the authoritative end pose and the Rapier snapshot are persisted.
import {parentPort} from 'node:worker_threads'
import R from '../lab/node_modules/@dimforge/rapier3d-compat/rapier.mjs'
import {makeWorld,STEP,CYCLE_TICKS,FEED_TICKS} from '../lab/physics.js'
await R.init()
let running
parentPort.on('message',message=>{
  if(message.type==='feed'){running?.queue.push(message.lane);return}
  if(message.type==='skip'){if(running)running.skip=true;return}
  if(message.type==='start')void play(message)
})
function encode(poses,compact){
  // Drawing only. Positions have 1/1024 diameter resolution. Keep outliers and final poses lossless.
  if(compact){
    const short=new Int16Array(poses.length)
    for(let i=0;i<short.length;i++){
      const n=Math.round(poses[i]*(i%7<3?1024:32767))
      if(Math.abs(n)>32767)return encode(poses,false)
      short[i]=n
    }
    return {packed:Buffer.from(short.buffer).toString('base64')}
  }
  return {poses:Buffer.from(poses.buffer).toString('base64')}
}
async function play({lane,saved,count,live}){
  let sim
  const run=running={queue:[lane],skip:false}
  try{
    sim=makeWorld(R,count,STEP,{saved})
    const frames=[],shots=[]
    let peak=0,knock=0,slide=0,lastSent=-Infinity
    const start=performance.now()
    for(let i=0;i<CYCLE_TICKS;i++){
      if(run.queue.length&&i+FEED_TICKS<=CYCLE_TICKS&&sim.drop(run.queue[0]/20))
        shots.push({lane:run.queue.shift(),tick:i})
      if(!shots.length)throw Error('投入できません')
      peak=Math.max(peak,sim.step())
      knock=Math.max(knock,sim.contact.edge)
      slide=Math.max(slide,sim.contact.slide)
      const done=i+1===CYCLE_TICKS
      if(!done&&(run.skip||(i+1)%3!==0))continue
      if(live&&!run.skip&&!done){
        // Yield even on a slow machine so new input is accepted between batches.
        const delay=start+(i+1)*STEP*1000-performance.now()
        await new Promise(resolve=>delay>1?setTimeout(resolve,delay):setImmediate(resolve))
        if(run.skip||performance.now()-lastSent<15)continue
        lastSent=performance.now()
      }
      const {poses,...s}=sim.snapshot()
      const frame={...s,...encode(poses,live&&!done),peak,knock,slide}
      if(!live||done)frames.push(frame)
      else parentPort.postMessage({frame})
      peak=knock=slide=0
    }
    const {bytes,...metadata}=sim.save()
    parentPort.postMessage({turn:{bytes,metadata,frames,events:sim.events,shots}},[bytes.buffer])
  }catch(error){parentPort.postMessage({error:String(error.message)})}
  finally{running=null;sim?.dispose()}
}
