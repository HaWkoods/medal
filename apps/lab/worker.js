import {makeWheel} from './wheel.js'
import R from './rapier.mjs'
import {makeWorld,STEP} from './physics.js'

let sim,deck,rotor,epoch,paused=true,previous=0,carry=0,timer,peak=0,knock=0,slide=0,samples=[],lastPost=0
function fail(error){
  paused=true
  clearTimeout(timer)
  postMessage({type:'error',message:String(error.message||error)})
}
function report(){
  const state=sim.snapshot()
  if(sim.events)sim.events.length=0
  postMessage({type:'frame',epoch,...state,peak,knock,slide,samples},[state.poses.buffer])
  peak=knock=slide=0
  samples=[]
  lastPost=performance.now()
}
function pump(){
  if(paused)return
  try {
    const t=performance.now()
    // Slow down under sustained load. Never lengthen a physics step.
    carry=Math.min(carry+(t-previous)/1000,STEP*5)
    previous=t
    while(carry>=STEP){
      const start=performance.now()
      peak=Math.max(peak,sim.step())
      if(sim.contact){
        knock=Math.max(knock,sim.contact.edge)
        slide=Math.max(slide,sim.contact.slide)
      }
      samples.push(performance.now()-start)
      carry-=STEP
    }
    if(samples.length && performance.now()-lastPost>=14)report()
    timer=setTimeout(pump,Math.max(1,(STEP-carry)*1000-(performance.now()-t)))
  }catch(err){fail(err)}
}
function pause(value){
  clearTimeout(timer)
  paused=value
  previous=performance.now()
  if(paused)report()
  else pump()
}
function handle({data:m}){
  try {
    if(m.kind==='reset'){
      clearTimeout(timer)
      if(m.wheel){
        rotor?.dispose()
        rotor=makeWheel(R)
        sim=rotor
      }else{
        if(!m.resume||!deck){
          deck?.dispose()
          deck=makeWorld(R,m.count)
        }
        sim=deck
      }
      epoch=m.epoch
      carry=0;peak=knock=slide=0;samples=[]
      report()
      pause(m.paused)
    }else if(m.epoch===epoch){
      if(m.kind==='pause')pause(m.value)
      if(m.kind==='drop'){
        const ok=!paused && sim.drop(m.x)
        if(ok)report()
        else postMessage({type:'blocked',epoch})
      }
    }
  }catch(err){fail(err)}
}
R.init().then(()=>{self.onmessage=handle;postMessage({type:'ready',version:R.version()})}).catch(fail)
