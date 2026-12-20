// Observations only. Neither the solver nor the portable viewer imports this.
import '../pocket/profile.js'
import '../deck/deck.js'
import '../deck/studio.js'
import './contact.js'
import './solver.js'
import './lacquer.js'
import './assembly.js'

// An opening moves with the carrier. Follow one continuous visit until the
// projection of the centre leaves the bore. Distinguish a flyover from
// a bowl contact followed by a measurable climb or a deep escape.
export function inspect(shot){
  const {inside,phase,azimuth}=shot.input
  const {holes,motor,orbit,throat,lo}=PrismRoll.track(inside)
  const tau=2*Math.PI,pitch=tau/holes,visits=[]
  let visit=null,advance=0,theta=azimuth,contact=false,back=false
  let entry,firstHit,previous=shot.frames[0],bounces=0,rimTime=0
  let minRadius=Infinity,innerCrossing=Infinity,lastSector
  let runAt,longestRide=0
  let strikeAt=-Infinity,descending=false,trough=null,peak=previous.z
  for(const f of shot.frames){
    const angle=Math.atan2(f.x,f.y)
    advance+=(angle-theta+3*Math.PI)%tau-Math.PI
    theta=angle
    const hit=f.kind==='divider'||f.kind==='lip'
    if(hit){
      contact=true
      firstHit??=f.t
      strikeAt=f.t
    }
    const r=Math.hypot(f.x,f.y)
    if(r<=lo)entry??=f.t
    if(f.onRim){
      rimTime+=f.t-previous.t
      runAt??=previous.t
      longestRide=Math.max(longestRide,f.t-runAt)
    }else runAt=undefined
    const base=phase+motor*f.t,i=Math.round((angle-base)/pitch)
    const id=(i%holes+holes)%holes
    // Keep tracking the outgoing leg until a new bore is reached.
    const latest=visits.at(-1)
    if(latest)latest.furthest=Math.max(latest.furthest,r)
    // Measure crossing of the partition in the moving frame. A normal
    // transfer around the low ends of the arms stays outside this band.
    minRadius=Math.min(minRadius,r)
    if(lastSector!==undefined&&lastSector!==id)
      innerCrossing=Math.min(innerCrossing,r,Math.hypot(previous.x,previous.y))
    lastSector=id
    // Count a trough near a real impulse, allowing for hits on either
    // half-step. Require 3 mm of descent and lift to reject contact chatter.
    peak=Math.max(peak,f.z)
    if(f.z<previous.z&&peak-f.z>=3)descending=true
    if(descending&&f.z>previous.z){
      trough=previous
      descending=false
    }
    if(trough&&f.t-trough.t>.09)trough=null
    if(trough&&f.z-trough.z>=3){
      if(trough.z>0&&Math.abs(strikeAt-trough.t)<=.012)bounces++
      peak=f.z
      trough=null
    }
    previous=f
    if(contact&&r>378)back=true
    if(Math.abs(r-orbit)>=throat){visit=null;continue}
    const a=base+i*pitch
    const d=Math.hypot(f.x-orbit*Math.sin(a),f.y-orbit*Math.cos(a))
    if(d>=throat){visit=null;continue}
    if(!visit||visit.id!==id){
      visit={id,start:f.t,low:f.z,lowAt:f.t,riseTo:f.z,impact:0,strike:0,furthest:r,suspended:false}
      visits.push(visit)
    }
    if(f.z<visit.low){
      visit.low=visit.riseTo=f.z
      visit.lowAt=f.t
      visit.furthest=r
    }
    if(d<=throat-23&&f.z>23)visit.suspended=true
    if(hit)visit.strike=Math.max(visit.strike,f.impact)
    if(hit&&f.z<=23)visit.impact=Math.max(visit.impact,f.impact)
    visit.riseTo=Math.max(visit.riseTo,f.z)
  }
  const exits=visits.slice(0,-1),last=exits.at(-1)
  const lifted=v=>v.low<=21&&v.impact>105&&v.riseTo>=26
  const delta=last?Math.abs(last.id-shot.hole):0
  const nearby=delta===1||delta===holes-1
  const adjacent=nearby&&lifted(last)
  const direct=adjacent&&last.furthest<lo
  const returned=exits.some(v=>lifted(v)&&v.furthest>378)
  const overWall=!inside&&(minRadius<=orbit-throat||innerCrossing<=orbit+15)
  const overHole=!inside&&exits.some(v=>v.suspended&&v.low>23)
  const climb=v=>v.strike>105&&v.riseTo-v.low>=6
  const transfer=nearby&&climb(last)
  return {visits,back,adjacent,escaped:exits.some(lifted),laps:Math.abs(advance)/tau,
    approach:shot.duration-entry,fromHit:firstHit===undefined?null:shot.duration-firstHit,
    bounces,rimTime,longestRide,minRadius,innerCrossing,direct,returned,overWall,overHole,
    climbed:exits.some(climb),transfer,
    finish:shot.duration-visits[0].start}
}

function compare(count){
  if(!Number.isSafeInteger(count)||count<1)throw new RangeError('sample count')
  const skin=PrismMachine.create().surface()
  let seed=1213
  const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  for(const inside of [false,true]){
    const {low,high,motor,holes,orbit,throat}=PrismRoll.track(inside)
    const results=[1/480,1/960].map(dt=>({dt,exits:0,escaped:0,adjacent:0,returns:0,
      direct:0,returned:0,rides:0,overWall:0,overHole:0,minRadius:Infinity,innerCrossing:Infinity,
      meanApproach:0,contacted:0,meanFromHit:0,meanBounces:0,multiple:0,climbed:0,transfer:0,meanRimTime:0,
      minTime:Infinity,maxTime:0,meanTime:0,meanLaps:0,underOne:0,meanFinish:0,histogram:Array(holes).fill(0)}))
    let complete=0,changed=0
    const start=performance.now()
    for(let j=0;j<count;j++){
      const input={inside,speed:low+(high-low)*uniform(),phase:uniform()*Math.PI*2,azimuth:1.01}
      const shots=results.map(r=>PrismRoll.simulate(skin,input,r.dt))
      if(shots.some(s=>s.hole<0))continue
      complete++
      if(shots[0].hole!==shots[1].hole)changed++
      shots.forEach((shot,index)=>{
        const end=shot.frames.at(-1)
        const theta=shot.hole*Math.PI*2/holes+input.phase+end.t*motor
        const gap=Math.hypot(end.x-Math.sin(theta)*orbit,end.y-Math.cos(theta)*orbit)
        if(gap>throat-23+.001||end.z> -30)throw Error('Invalid passage '+j)
        const r=results[index],m=inspect(shot)
        if(m.visits.at(-1).id!==shot.hole)throw Error('Opening does not match sensor '+j)
        if(m.visits.length>1)r.exits++
        if(m.escaped)r.escaped++
        if(m.adjacent)r.adjacent++
        if(m.back)r.returns++
        if(m.climbed)r.climbed++
        if(m.direct)r.direct++
        if(m.returned)r.returned++
        if(m.longestRide>=.1)r.rides++
        if(m.overWall)r.overWall++
        if(m.overHole)r.overHole++
        r.minRadius=Math.min(r.minRadius,m.minRadius)
        r.innerCrossing=Math.min(r.innerCrossing,m.innerCrossing)
        if(m.transfer)r.transfer++
        if(m.bounces>=2)r.multiple++
        r.meanBounces+=m.bounces
        r.meanApproach+=m.approach
        if(m.fromHit!==null){r.contacted++;r.meanFromHit+=m.fromHit}
        r.meanRimTime+=m.rimTime
        if(m.laps<1)r.underOne++
        r.histogram[shot.hole]++
        r.minTime=Math.min(r.minTime,shot.duration)
        r.maxTime=Math.max(r.maxTime,shot.duration)
        r.meanTime+=shot.duration
        r.meanLaps+=m.laps
        r.meanFinish+=m.finish
      })
    }
    for(const r of results){
      r.meanBounces/=complete
      r.meanApproach/=complete
      r.meanFromHit=r.contacted?r.meanFromHit/r.contacted:null
      r.meanRimTime/=complete
      r.meanTime/=complete
      r.meanLaps/=complete
      r.meanFinish/=complete
    }
    console.log(JSON.stringify({inside,count,complete,changed,results,totalMs:performance.now()-start}))
    if(complete!==count)process.exitCode=1
  }
}
// Reconstruct the support point from recorded poses. A ball centre outside
// the old boundary does not by itself prove contact with the extended nose.
// Use only frames still in contact at the end of the sampled step.
export function outerSupport(shot,skin){
  if(shot.input.inside)return 0
  const {motor,holes}=PrismRoll.track(false)
  const pitch=2*Math.PI/holes,q={}
  let radius=0
  for(const p of shot.frames){
    if(!p.onRim)continue
    const base=shot.input.phase+p.t*motor
    const unit=(Math.atan2(p.x,p.y)-base)/pitch
    const index=Math.round(unit)
    for(const i of [index,index+(unit<index?-1:1)]){
      const angle=base+i*pitch,c=Math.cos(angle),s=Math.sin(angle)
      const x=c*p.x-s*p.y,y=s*p.x+c*p.y
      const a=skin.nearest(x,y,p.z,23.001,q)
      if(a?.collar&&a.z>.55*23&&a.d2>=22.999**2)
        radius=Math.max(radius,Math.hypot(x-a.x,y-a.y))
    }
  }
  return radius
}

// Exercise every slider speed at 100 positions over a full pocket pitch.
function grid(){
  const skin=PrismMachine.create().surface()
  const {low,high,holes}=PrismRoll.track(false)
  const pitch=2*Math.PI/holes
  const stats={count:0,timeouts:0,overWall:0,overHole:0,escaped:0,direct:0,returned:0,rides:0,extended:0,
    maxTime:0,minRadius:Infinity,innerCrossing:Infinity}
  for(let i=0;i<100;i++)for(let speed=low;speed<=high;speed+=10){
    const shot=PrismRoll.simulate(skin,{speed,phase:i*pitch/100})
    stats.count++
    if(shot.hole<0){stats.timeouts++;continue}
    const trace=inspect(shot)
    for(const key of ['overWall','overHole','escaped','direct','returned'])if(trace[key])stats[key]++
    if(trace.longestRide>=.1)stats.rides++
    if(outerSupport(shot,skin)>351)stats.extended++
    stats.maxTime=Math.max(stats.maxTime,shot.duration)
    stats.minRadius=Math.min(stats.minRadius,trace.minRadius)
    stats.innerCrossing=Math.min(stats.innerCrossing,trace.innerCrossing)
  }
  console.log(JSON.stringify(stats))
  if(stats.timeouts||stats.overWall||stats.overHole||!stats.direct||!stats.returned||!stats.rides||!stats.extended)
    process.exitCode=1
}
if(import.meta.main){
  if(process.argv[2]==='--grid')grid()
  else compare(Number(process.argv[2]??1200))
}
