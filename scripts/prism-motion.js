// One independent outer-ring launch per sample, including a fresh initial phase.
import { OUTER, RADIUS, TAU, launch, roll } from '../apps/web/prism/physics.js'
const count=10000
let seed=1729
function random(){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  return seed/2**32
}
const times=[]
let hops=0,escapes=0,deep=0,next=0,laps=0,totalTurns=0,seconds=0
for(let i=0;i<count;i++){
  const frames=[]
  const {hole,duration}=roll(OUTER,launch(OUTER,random),random()*10,frames)
  times.push(duration)
  seconds+=duration
  let turns=0,hop=0,startZ=null,depth=0,dip=0,attempt=-1,different=false
  for(let j=1;j<frames.length;j++){
    const p=frames[j],q=frames[j-1]
    turns+=Math.atan2(p.y*q.x-p.x*q.y,p.x*q.x+p.y*q.y)/TAU
    if(p.opening>=0&&RADIUS-p.z>dip){
      dip=RADIUS-p.z
      attempt=p.opening
    }
    if(p.z>=RADIUS){
      if(dip>.002&&attempt!==hole)different=true
      depth=Math.max(depth,dip)
      dip=0
    }
    if(p.kind==='divider')startZ=p.z
    if(startZ!==null){
      hop=Math.max(hop,p.z-startZ)
      if(p.z<q.z)startZ=null
    }
  }
  hops+=Number(hop>.003)
  escapes+=Number(depth>.002)
  deep+=Number(depth>.006)
  next+=Number(different)
  laps+=Number(turns>=1)
  totalTurns+=turns
}
times.sort((a,b)=>a-b)
console.log({count,hops,escapes,deep,next,laps,turns:totalTurns/count,mean:seconds/count,
  min:times[0],p10:times[count/10],median:times[count/2],p90:times[count*9/10],max:times.at(-1)})
if(laps<=count/2||!hops||!escapes||!next)process.exitCode=1
