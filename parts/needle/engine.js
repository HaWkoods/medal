// The physical radius of the dial is 1. Angle zero is 12 o'clock.
globalThis.NeedleDrop=(()=>{
  'use strict'
  const {PI,sin,cos,sqrt,floor,abs,hypot,atan2}=Math
  const lines=18,tau=2*PI,step=tau/lines,inner=.26,outer=.79
  const length=.72,clearance=.06,hub=.146,rim=.85,eps=1e-10
  const counts=Object.freeze([90,180,270])
  const axes=Array.from({length:lines},(_,i)=>[sin(i*step),-cos(i*step)])
  const point=(rail,r)=>({x:r*axes[rail][0],y:r*axes[rail][1]})
  function pick(x,y){
    const r=hypot(x,y)
    if(!Number.isFinite(r)||r<hub||r>1)return 0
    return (Math.round(atan2(x,-y)/step)+lines)%lines+1
  }
  // Use only the two rays bracketing the centre of the needle. A long tip
  // may cross several other rays. It cannot create a fork in the route.
  function candidate({theta,radius,angle}){
    if(!Number.isFinite(theta+radius+angle)||theta<0||theta>=tau||radius<inner||radius>outer||abs(angle)>PI/2)
      throw RangeError('needle')
    const gap=floor(theta/step),a=gap*step-theta,b=a+step
    if(a>=-eps||b<=eps)return null
    const ca=cos(a+angle),cb=cos(b+angle)
    if(ca<=eps||cb<=eps||-radius*sin(a)>=ca*(length/2-eps)||radius*sin(b)>=cb*(length/2-eps))return null
    const h=radius*cos(angle),left=h/ca,right=h/cb
    if(left<inner||left>outer||right<inner||right>outer)return null
    return {gap,left,right}
  }
  function settle(needles){
    const rails=Array.from({length:lines},()=>[]),bridges=[],throws=[]
    let candidates=0
    for(const needle of needles){
      const shot={...needle,bridge:null}
      throws.push(shot)
      const br=candidate(needle)
      if(!br)continue
      candidates++
      const {gap,left,right}=br,to=(gap+1)%lines
      // The rays bounding a sector are straight, so a reversal of radial
      // order at its two boundaries is exactly a crossing of two chords.
      if(rails[gap].some(p=>abs(p.r-left)<clearance||
        (p.to===to&&(left-p.r)*(right-p.end)<0)))continue
      if(rails[to].some(p=>abs(p.r-right)<clearance))continue
      const id=bridges.length
      shot.bridge=id
      bridges.push(br)
      rails[gap].push({r:left,to,end:right,id})
      rails[to].push({r:right,to:gap,end:left,id})
    }
    for(const r of rails)r.sort((a,b)=>a.r-b.r)
    return {throws,bridges,rails,candidates}
  }
  function toss(count,uniform){
    if(!counts.includes(count))throw RangeError('count')
    function sample(){
      const v=uniform()
      if(!(v>=0&&v<1&&Number.isFinite(v)))throw RangeError('sample')
      return v
    }
    return settle(Array.from({length:count},()=>({
      theta:sample()*tau,radius:sqrt(inner*inner+sample()*(outer*outer-inner*inner)),angle:(sample()-.5)*PI
    })))
  }
  function follow(board,start){
    if(!Number.isInteger(start)||start<1||start>lines)throw RangeError('rail')
    let distance=0,steps=0
    const path=[]
    function move(rail,r,id=null){
      const {x,y}=point(rail,r),prev=path.at(-1)
      if(prev)distance+=hypot(x-prev.x,y-prev.y)
      path.push({rail,r,x,y,distance,id})
    }
    let rail=start-1,r=hub
    move(rail,r)
    while(true){
      const next=board.rails[rail].find(p=>p.r>r)
      if(!next)break
      if(++steps>2*board.bridges.length)throw Error('invalid route')
      move(rail,next.r)
      rail=next.to;r=next.end
      move(rail,r,next.id)
    }
    move(rail,rim)
    return {start,exit:rail+1,path,distance,steps}
  }
  return Object.freeze({lines,tau,step,inner,outer,length,clearance,hub,rim,counts,point,pick,candidate,settle,toss,follow})
})()
