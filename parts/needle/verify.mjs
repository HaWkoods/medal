// Fixed seed for verification only. This file is excluded from the offline app.
import './engine.js'
import {performance} from 'node:perf_hooks'
const E=globalThis.NeedleDrop
function wilson(k,n){
  const z=1.959964,p=k/n,a=1+z*z/n,b=p+z*z/(2*n),d=z*Math.sqrt((p*(1-p)+z*z/(4*n))/n)
  return [(b-d)/a,(b+d)/a]
}
export function measure(n=100000){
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
  const {lines,length}=E
  const expected=2*(Math.sqrt(length*length-1)-Math.acos(1/length))/Math.PI
  let hits=0,bridges=0,moves=0,up=0,straight=0
  const matrix=Array.from({length:lines},()=>Array(lines).fill(0))
  for(let trial=0;trial<n;trial++){
    const board=E.toss(180,uniform)
    hits+=Number(E.candidate(board.throws[0])!==null)
    bridges+=board.bridges.length
    for(const r of board.rails)for(let p=1;p<r.length;p++){
      if(!(r[p].y-r[p-1].y>=E.clearance))throw Error('crowded pins '+trial)
    }
    let mask=0
    for(let i=0;i<lines;i++){
      const a=E.follow(board,i+1),out=a.exit-1
      if(!Number.isFinite(a.distance)||out<0||out>=lines||mask&(1<<out))
        throw Error('invalid destination '+trial)
      mask|=1<<out
      matrix[i][out]++
      moves+=a.steps
      if(!a.steps)straight++
      for(let j=2;j<a.path.length;j+=2)if(a.path[j].y<a.path[j-1].y)up++
    }
    if(mask!==(1<<lines)-1)throw Error('missing exit '+trial)
  }
  return {n,seed:2137,expected,hits,rate:hits/n,interval:wilson(hits,n),bridges:bridges/n,
    steps:moves/n/lines,up,straight,unchanged:[0,8].map(i=>matrix[i][i]/n),
    msPerBoard:(performance.now()-t0)/n,matrix}
}
if(import.meta.main){
  const {matrix,...stats}=measure()
  console.log(JSON.stringify(stats))
  if(process.argv.includes('--matrix'))console.table(matrix)
  if(Math.abs(stats.rate-stats.expected)>.008||stats.msPerBoard>=5)process.exitCode=1
}
