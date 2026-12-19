import { Worker } from 'node:worker_threads'
import { Rejected } from '../../packages/ledger/store.ts'

export type Frame = { count:number, transferred:number, inserted:number, lost:number, fallen:number }
export type Turn = {
  metadata: { inserted:number,fallen:number,lost:number,coins:{id:number}[] }
  bytes: Uint8Array
  frames: Frame[]
  events: { id:number,type:string,tick:number }[]
  shots: { lane:number, tick:number }[]
}
export type Setup = {count:number, balance:number}
export type Live = { owner:string, id:string, send:(event:unknown)=>void }

export function createMachine(){
  let worker:Worker|undefined
  let busy=false
  let stream:(Live & {lanes:number[],limit:number})|undefined
  function feed(owner:string,input:unknown){
    if(!input||typeof input!=='object')throw new Rejected('invalid')
    const {id,index,lane,skip}=input as {id:string,index:number,lane:number,skip:boolean}
    if(!stream||stream.owner!==owner||stream.id!==id)throw new Rejected('ended')
    const {lanes,limit}=stream
    if(skip===true&&Object.keys(input).length===2){
      worker!.postMessage({type:'skip'})
      return {skipping:true}
    }
    if(Object.keys(input).length!==3||!Number.isInteger(index)||index<1||index>lanes.length||
        !Number.isInteger(lane)||Math.abs(lane)>119)throw new Rejected('invalid')
    if(index<lanes.length){
      if(lanes[index]!==lane)throw new Rejected('conflict')
    }else{
      if(index>=limit)throw new Rejected('insufficient')
      lanes.push(lane)
      worker!.postMessage({type:'feed',lane})
    }
    return {index}
  }
  function compute(lane:number,saved:unknown,setup:Setup,live?:Live):Promise<Turn>{
    if(busy)throw new Rejected('working')
    const w=worker??=new Worker(new URL('./luna-worker.js',import.meta.url))
    busy=true
    if(live)stream={...live,lanes:[lane],limit:setup.balance}
    return new Promise<Turn>((resolve,reject)=>{
      const timer=setTimeout(()=>fail(new Error('筐体の計算がタイムアウトしました')),30000)
      function clear(){
        clearTimeout(timer)
        busy=false
        stream=undefined
        w.removeListener('message',receive)
        w.removeListener('error',fail)
        w.removeListener('exit',exit)
      }
      function fail(err:Error){clear();worker=undefined;void w.terminate();reject(err)}
      function exit(){fail(new Error('筐体が終了しました'))}
      function receive(packet:{frame?:Frame,error?:string,turn?:Turn}){
        if(packet.frame){live?.send({frame:packet.frame});return}
        const {turn,error}=packet
        const lanes=stream?.lanes??[lane]
        if(!turn||!turn.shots.length||turn.shots.some((s,i)=>s.lane!==lanes[i]))
          return fail(new Error(error??'投入位置が一致しません'))
        clear()
        resolve(turn)
      }
      w.on('message',receive)
      w.once('error',fail)
      w.once('exit',exit)
      w.postMessage({type:'start',lane,saved,count:setup.count,live:!!live})
      live?.send({ready:true})
    })
  }
  return {compute,feed,close:()=>worker?.terminate()}
}
