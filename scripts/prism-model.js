// Independent finite-state reference. Assume a uniform direction and congruent pockets.
// No solver, live PRNG, payout function or production board generator is imported here.
export function reference() {
  // Given n lit tiles the uniform shuffle makes all n-subsets equiprobable.
  const histogram=Array.from({length:17},()=>Array(11).fill(0))
  const size=Array(17).fill(0)
  const masks=[15,240,3840,61440,0x1111,0x2222,0x4444,0x8888,0x8421,0x1248]
  for(let mask=0;mask<65536;mask++){
    let n=0
    for(let x=mask;x;x&=x-1)n++
    const lines=masks.reduce((v,m)=>v+Number((mask&m)===m),0)
    histogram[n][lines]++
    size[n]++
  }
  let expectedBalls=0,perfect=0
  const prizes=new Map()
  // Exchangeability reduces the other four colors to counts of unseen and once-seen colors.
  let active=new Map([[0,{chosen:0,zero:4,one:0,shield:false,mass:1}]])
  for(let ball=1;ball<=40;ball++){
    const next=new Map()
    function step(chosen,zero,one,shield,mass,out=false){
      if(!mass)return
      if(out||ball===40){
        expectedBalls+=ball*mass
        if(!out)perfect+=mass
        const n=1+(chosen===0?0:chosen===1?2:3)+2*one+3*(4-zero-one)
        histogram[n].forEach((count,l)=>{
          if(!count)return
          const prize=l*2+(l===10?10:0)+3*Math.max(chosen-1,0)+(out?0:50)
          prizes.set(prize,(prizes.get(prize)??0)+mass*count/size[n])
        })
        return
      }
      const key=((chosen*5+zero)*5+one)*2+Number(shield)
      if(!next.has(key))next.set(key,{chosen,zero,one,shield,mass:0})
      next.get(key).mass+=mass
    }
    for(const {chosen,zero,one,shield,mass} of active.values()){
      step(chosen,zero,one,ball<=3&&shield,mass/4,ball>3&&!shield)
      for(const gate of [false,true]){
        const keep=shield||gate
        const p=mass/(gate?48:8)
        step(chosen+1,zero,one,keep,p*(gate?2:1))
        step(chosen,zero-1,one+1,keep,p*zero)
        step(chosen,zero,one-1,keep,p*one)
        step(chosen,zero,one,keep,p*(4-zero-one))
      }
    }
    active=next
  }
  let total=0,mean=0,second=0,hit=0,positive=0
  for(const [prize,p] of prizes){
    total+=p
    mean+=p*(prize-10)
    second+=p*(prize-10)**2
    if(prize>0)hit+=p
    if(prize>10)positive+=p
  }
  return {total,expectedBalls,mean,variance:second-mean**2,rate:1+mean/10,hit,positive,perfect}
}
if(import.meta.main) console.log(reference())
