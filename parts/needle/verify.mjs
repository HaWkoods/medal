// Fixed seed for verification only. This file is excluded from the offline app.
import './engine.js'
import {performance} from 'node:perf_hooks'
function wilson(k,n){
  const z=1.959964,p=k/n,a=1+z*z/n,b=p+z*z/(2*n),d=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)
  return [(b-d)/a,(b+d)/a]
}
export function measure(n=100000,E=globalThis.NeedleDrop){
  if(!Number.isSafeInteger(n)||n<1)throw RangeError('sample size')
  let state=2137
  const uniform=()=>{
    state=(state+0x6D2B79F5)>>>0
    let t=state
    t=Math.imul(t^(t>>>15),t|1)
    t^=t+Math.imul(t^(t>>>7),t|61)
    return ((t^(t>>>14))>>>0)/4294967296
  }
  const t0=performance.now()
  const {lines,tau}=E,expected=1/lines
  let totalLength=0
  const lengthBins=[0,0,0,0],span=E.maxLength-E.minLength
  let hits=0,bridges=0,moves=0,inward=0,straight=0,candidates=0,seam=0
  let jumping=0,multi=0,skipped=0,longest=0,jumpBridges=0
  const matrix=Array.from({length:lines},()=>Array(lines).fill(0))
  for(let trial=0;trial<n;trial++){
    const board=E.toss(180,uniform)
    for(const {length} of board.throws){
      if(!Number.isFinite(length)||length<E.minLength||length>E.maxLength)throw Error('length '+trial)
      totalLength+=length*E.settings.radius
      if(span)lengthBins[Math.min(3,Math.floor(4*(length-E.minLength)/span))]++
    }
    hits+=Number(board.throws[0].theta>=tau-E.step)
    candidates+=board.candidates
    for(const b of board.bridges){
      if(Math.abs(b.a.rail-b.b.rail)>lines/2)seam++
      if(b.over.length)jumpBridges++
      longest=Math.max(longest,b.over.length)
    }
    bridges+=board.bridges.length
    for(const r of board.rails)for(let p=1;p<r.length;p++){
      if(!(r[p].r-r[p-1].r>=E.clearance))throw Error('crowded pins '+trial)
    }
    let mask=0
    for(let i=0;i<lines;i++){
      const a=E.follow(board,i+1),out=a.exit-1
      if(!Number.isFinite(a.distance)||out<0||out>=lines||mask&(1<<out))
        throw Error('invalid destination '+trial)
      mask|=1<<out
      matrix[i][out]++
      moves+=a.steps
      if(a.jumps)jumping++
      if(a.path.some(p=>p.skip>=2))multi++
      skipped+=a.skipped
      if(!a.steps)straight++
      // Reconstruct the reverse walk from the exit, independently of follow().
      let rail=out,radius=E.rim
      for(let j=a.path.length-2;j>=2;j-=2){
        const hit=board.rails[rail].findLast(p=>p.r<radius)
        const end=a.path[j],start=a.path[j-1]
        if(!hit||hit.id!==end.id||hit.r!==end.r||start.rail!==hit.to||start.r!==hit.end||
          end.rail!==rail||E.pick(end.x,end.y)!==rail+1)
          throw Error('reverse walk '+trial)
        const {a:p,b:q,over}=board.bridges[hit.id]
        if(!(start.rail===p.rail&&end.rail===q.rail&&start.r===p.r&&end.r===q.r||
          start.rail===q.rail&&end.rail===p.rail&&start.r===q.r&&end.r===p.r)||
          end.skip!==over.length)throw Error('endpoints '+trial)
        if(end.r<start.r)inward++
        rail=hit.to;radius=hit.end
      }
      if(rail!==i||board.rails[rail].some(p=>p.r<radius))throw Error('invalid origin '+trial)
    }
    if(mask!==(1<<lines)-1)throw Error('missing exit '+trial)
  }
  return {n,settings:E.settings,seed:2137,expected,hits,rate:hits/n,interval:wilson(hits,n),bridges:bridges/n,
    meanLength:totalLength/n/180,lengthBins,
    candidateRate:candidates/n/180,seam,steps:moves/n/lines,inward,straight,
    jumping,multi,skipped,longest,jumpBridges,
    unchanged:matrix[0][0]/n,unchangedInterval:wilson(matrix[0][0],n),
    msPerBoard:(performance.now()-t0)/n,matrix}
}
if(import.meta.main){
  const {matrix,...stats}=measure()
  console.log(JSON.stringify(stats))
  if(process.argv.includes('--matrix'))console.table(matrix)
  if(Math.abs(stats.rate-stats.expected)>.004||stats.msPerBoard>=5||
    Math.abs(stats.meanLength-72)>=.05||stats.lengthBins.some(k=>Math.abs(k/(stats.n*180)-.25)>=.001))
    process.exitCode=1
}
