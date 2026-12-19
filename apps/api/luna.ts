import { Worker } from 'node:worker_threads'
import { Rejected } from '../../packages/ledger/store.ts'

export type Turn = {
  metadata: { inserted:number,fallen:number,lost:number,coins:{id:number}[] }
  bytes: Uint8Array
  frames: { count:number,transferred:number }[]
  events: { id:number,type:string,tick:number }[]
}

export function createMachine(){
  let worker:Worker|undefined
  let busy=false
  function compute(lane:number,saved:unknown):Promise<Turn>{
    if(busy)throw new Rejected('working')
    const w=worker??=new Worker(new URL('./luna-worker.js',import.meta.url))
    busy=true
    return new Promise<Turn>((resolve,reject)=>{
      const timer=setTimeout(()=>{void w.terminate();fail(new Error('筐体の計算がタイムアウトしました'))},30000)
      function clear(){
        clearTimeout(timer)
        busy=false
        w.removeListener('message',done)
        w.removeListener('error',fail)
        w.removeListener('exit',exit)
      }
      function fail(err:Error){clear();worker=undefined;reject(err)}
      function exit(){fail(new Error('筐体が終了しました'))}
      function done(turn:Turn & {error?:string}){
        clear()
        if(turn.error)reject(new Error(turn.error))
        else resolve(turn)
      }
      w.once('error',fail)
      w.once('exit',exit)
      w.once('message',done)
      w.postMessage({lane,saved})
    })
  }
  return {compute,close:()=>worker?.terminate()}
}
