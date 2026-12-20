// Compare two step sizes on the same inputs. This diagnostic is not bundled.
import '../pocket/profile.js'
import '../deck/deck.js'
import './contact.js'
import './solver.js'

const count=Number(process.argv[2]??1200)
if(!Number.isSafeInteger(count)||count<1)throw new RangeError('sample count')
const skin=PrismContact.surface(PrismDeck.build(false,true))
let seed=1213
const uniform=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
for(const inside of [false,true]){
  const {low,high,motor,holes,orbit,throat}=PrismRoll.track(inside)
  const histogram=Array(holes).fill(0),half=Array(holes).fill(0)
  let complete=0,changed=0,returns=0,underOne=0,total=0,laps=0,minTime=Infinity,maxTime=0
  const start=performance.now()
  for(let j=0;j<count;j++){
    const input={inside,speed:low+(high-low)*uniform(),phase:uniform()*Math.PI*2,azimuth:1.01}
    const a=PrismRoll.simulate(skin,input),b=PrismRoll.simulate(skin,input,1/960)
    if(a.hole<0||b.hole<0)continue
    for(const shot of [a,b]){
      const end=shot.frames.at(-1)
      const theta=shot.hole*Math.PI*2/holes+input.phase+end.t*motor
      const gap=Math.hypot(end.x-Math.sin(theta)*orbit,end.y-Math.cos(theta)*orbit)
      if(gap>throat-23+.001||end.z> -30)throw Error('Invalid passage '+j)
    }
    complete++
    if(a.hole!==b.hole)changed++
    histogram[a.hole]++;half[b.hole]++
    total+=a.duration
    minTime=Math.min(minTime,a.duration)
    maxTime=Math.max(maxTime,a.duration)
    let advance=0,theta=input.azimuth,contact=false,back=false
    for(const f of a.frames){
      const angle=Math.atan2(f.x,f.y)
      advance+=(angle-theta+Math.PI*3)%(Math.PI*2)-Math.PI
      theta=angle
      if(f.kind==='divider'||f.kind==='lip')contact=true
      if(contact&&Math.hypot(f.x,f.y)>378)back=true
    }
    if(back)returns++
    if(Math.abs(advance)<Math.PI*2)underOne++
    laps+=Math.abs(advance)/(Math.PI*2)
  }
  console.log({inside,count,complete,changed,minTime,maxTime,meanTime:total/complete,
    meanLaps:laps/complete,underOne,returns,histogram,half,totalMs:performance.now()-start})
  if(complete!==count)process.exitCode=1
}
