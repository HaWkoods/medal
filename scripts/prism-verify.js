// Offline fixed-size reference experiment. Never imported by the server.
import {play,advance,initial,RING,GATE} from '../apps/web/prism/game.js'
import {launch,roll,INNER,OUTER,STEP} from '../apps/web/prism/physics.js'
import {cpus} from 'node:os'
const n=100000
const repeat=process.argv.includes('--replicate')
let seed=repeat?482561:121901
function random(){
  seed ^= seed<<13
  seed ^= seed>>>17
  seed ^= seed<<5
  return (seed>>>0)/4294967296
}
function wilson(k,z=1.96) {
  const p=k/n, c=p+z*z/(2*n), d=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))
  return [(c-d)/(1+z*z/n),(c+d)/(1+z*z/n)]
}
let delta=0,sq=0,positive=0,hit=0,perfect=0,balls=0,fail=0
console.log(process.version,cpus()[0].model,{seed,n})
const start=performance.now()
for(let i=0;i<n;i++) {
  let round
  try {round=play(random,0,10)} catch { fail++; continue }
  const {prize,shots}=round
  let state=initial()
  for(let j=0;j<shots.length;j++){
    const h=shots[j].hole
    state=advance(state,h,RING[h]===GATE?shots[++j].hole:null,0)
  }
  if(!state.end || prize<0 || prize>197 || !Number.isInteger(prize)) throw Error('invalid')
  delta+=prize-10
  sq+=(prize-10)**2
  positive+=prize>10
  hit+=prize>0
  perfect+=state.perfect
  balls+=state.balls
}
const variance=(sq-delta**2/n)/(n-1)
const rate=1+delta/n/10, radius=1.96*Math.sqrt(variance/n)/10
console.log({ms:(performance.now()-start)/n,fail,stake:n*10,paid:n*10+delta,mean:delta/n,variance,balls:balls/n,
  rate,ci:[rate-radius,rate+radius],hit,won:wilson(hit),positive,net:wilson(positive),perfect,finish:wilson(perfect)})
if(fail || radius>.02 || rate-radius<.85 || rate+radius>1.05) process.exitCode=1
if(!repeat)for(const track of [OUTER,INNER]){
  const {holes}=track
  const bins=[Array(holes).fill(0),Array(holes).fill(0)]
  let longest=0,changed=0,errors=0
  for(let i=0;i<n;i++){
    const input=launch(track,random),time=random()*10
    try {
      const a=roll(track,input,time),b=roll(track,input,time,null,STEP/2)
      bins[0][a.hole]++
      bins[1][b.hole]++
      changed+=a.hole!==b.hole
      longest=Math.max(longest,a.duration,b.duration)
    }catch {errors++}
  }
  const diff=Math.max(...bins[0].map((a,i)=>Math.abs(a-bins[1][i])))/n
  const bound=Math.max(...bins.flat().flatMap(k=>wilson(k,3.4)).map(q=>Math.abs(q-1/holes)))
  console.log({holes,bins,errors,diff,bound,longest,changed})
  if(errors || diff>.01 || bound>.01)process.exitCode=1
}
