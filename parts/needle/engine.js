// Radius 1, clockwise from twelve o'clock. Each spiral keeps its exit number.
globalThis.NeedleDrop=(()=>{
  'use strict'
  const {PI,sin,cos,sqrt,floor,ceil,abs,hypot,atan2,log,min,max}=Math
  const lines=18,tau=2*PI,step=tau/lines,inner=.26,outer=.79
  const clearance=.06,hub=.146,rim=.85,eps=1e-10
  const counts=Object.freeze([90,180,270])
  const mod=n=>(n%lines+lines)%lines
  // All physical sizes use the default radius of 100 as a common reference.
  const lengthLimit=Object.freeze({min:20,max:100,step:1})
  const limits=Object.freeze({
    turns:Object.freeze({min:0,max:3,step:.01}),
    radius:Object.freeze({min:70,max:110,step:1}),
    minLength:lengthLimit,maxLength:lengthLimit,
    width:Object.freeze({min:.6,max:4,step:.1})
  })
  const defaults=Object.freeze({turns:1,radius:100,minLength:48,maxLength:96,width:2.2})
  function valid(settings,checkStep=true){
    return !!settings&&settings.minLength<=settings.maxLength&&Object.entries(limits).every(([k,{min,max,step}])=>{
      const value=settings[k]
      return Number.isFinite(value)&&value>=min&&value<=max&&
        (!checkStep||abs(value/step-Math.round(value/step))<1e-8)
    })
  }
  // A fresh instance isolates a settings preview from a draw or its replay.
  function create(values={}){
    const settings=Object.freeze({...defaults,...values})
    if(!valid(settings,false))throw RangeError('settings')
    const minLength=settings.minLength/settings.radius,maxLength=settings.maxLength/settings.radius
    const width=settings.width/settings.radius,randomLength=minLength!==maxLength
    const samplesPerNeedle=randomLength?4:3
    // Store the normalized length on each needle once, including rejected shots.
    const lengthAt=u=>(settings.minLength+(settings.maxLength-settings.minLength)*u)/settings.radius
    const bridgeGap=max(.035,width+.012)
    const pitch=tau*settings.turns/log(rim/hub),arcScale=hypot(1,pitch)
    const turn=r=>pitch*log(r/rim)
    function point(rail,r){
      const a=rail*step+turn(r)
      return {x:r*sin(a),y:-r*cos(a)}
    }
    function pick(x,y){
      const r=hypot(x,y)
      if(!Number.isFinite(r)||r<hub||r>1)return 0
      return mod(Math.round((atan2(x,-y)-turn(min(r,rim)))/step))+1
    }
    // On the needle's line s is measured from its closest point to the origin.
    // Untwisting a spiral leaves the scalar equation F(s) = j * step. Split at
    // the hole and the sole stationary point, then visit roots in needle order.
    function contacts({theta,radius,angle,length}){
      if(!Number.isFinite(length)||length<minLength||length>maxLength)throw RangeError('needle length')
      if(!Number.isFinite(theta+radius+angle)||theta<0||theta>=tau||radius<inner||radius>outer||abs(angle)>PI/2)
        throw RangeError('needle')
      const h=radius*cos(angle),h2=h*h,s0=radius*sin(angle),base=theta-angle
      const bound=sqrt(max(0,outer*outer-h2)),lo=max(-bound,s0-length/2),hi=min(bound,s0+length/2)
      const hits=[],peak=pitch?h/pitch:Infinity
      const phase=s=>base+atan2(s,h)-.5*pitch*log((h2+s*s)/(rim*rim))
      function interval(a,b){
        if(a>=b)return
        if(a<peak&&peak<b){interval(a,peak);interval(peak,b);return}
        const fa=phase(a),fb=phase(b),increasing=fa<fb
        const first=ceil((min(fa,fb)+eps)/step),last=floor((max(fa,fb)-eps)/step)
        for(let m=first;m<=last;m++){
          const j=increasing?m:last-(m-first),target=j*step
          let left=a,right=b,s=a+(target-fa)/(fb-fa)*(b-a)
          // Safeguarded Newton iteration. Bisection handles grazing angles.
          for(let k=0;k<52;k++){
            const diff=phase(s)-target
            if(abs(diff)<1e-13||right-left<1e-13)break
            if((diff<0)===increasing)left=s
            else right=s
            const next=s-diff*(h2+s*s)/(h-pitch*s)
            s=next>left&&next<right?next:(left+right)/2
          }
          const rail=mod(j),r=sqrt(h2+s*s)
          if(r>inner&&r<outer)hits.push({rail,r,t:s-s0,...point(rail,r)})
        }
      }
      if(h<inner){
        const hole=sqrt(inner*inner-h2)
        interval(lo,min(hi,-hole))
        interval(max(lo,hole),hi)
      }else interval(lo,hi)
      return hits
    }
    function candidate(needle){
      const hits=contacts(needle)
      if(hits.length<2)return null
      const a=hits[0],b=hits.at(-1)
      if(a.rail===b.rail)return null
      const over=[]
      for(let i=1;i<hits.length-1;i++){
        const rail=hits[i].rail
        if(rail!==a.rail&&rail!==b.rail&&!over.includes(rail))over.push(rail)
      }
      return {a,b,over}
    }
    // Only the two pins connect to the spirals. Other spirals pass under the
    // bridge. Two actual bridges still cannot cross or hide each other's pins.
    function side(a,b,p){
      return (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x)
    }
    function near(a,b,p){
      const x=b.x-a.x,y=b.y-a.y,u=p.x-a.x,v=p.y-a.y
      const t=max(0,min(1,(u*x+v*y)/(x*x+y*y)))
      return (u-t*x)**2+(v-t*y)**2<bridgeGap**2
    }
    function clash({a,b},{a:c,b:d}){
      if(max(a.x,b.x)+bridgeGap<min(c.x,d.x)||max(c.x,d.x)+bridgeGap<min(a.x,b.x)||
         max(a.y,b.y)+bridgeGap<min(c.y,d.y)||max(c.y,d.y)+bridgeGap<min(a.y,b.y))return false
      return (side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0)||
        near(a,b,c)||near(a,b,d)||near(c,d,a)||near(c,d,b)
    }
    function settle(needles){
      const rails=Array.from({length:lines},()=>[]),bridges=[],throws=[]
      let candidates=0
      const crowded=p=>rails[p.rail].some(q=>abs(q.r-p.r)<clearance)
      function pin(p,q,id){rails[p.rail].push({r:p.r,to:q.rail,end:q.r,id})}
      for(const needle of needles){
        const shot={...needle,bridge:null}
        throws.push(shot)
        const br=candidate(needle)
        if(!br)continue
        candidates++
        if(crowded(br.a)||crowded(br.b)||bridges.some(other=>clash(br,other)))continue
        const id=bridges.length
        shot.bridge=id
        bridges.push(br)
        pin(br.a,br.b,id);pin(br.b,br.a,id)
      }
      for(const r of rails)r.sort((a,b)=>a.r-b.r)
      return {throws,bridges,rails,candidates,settings}
    }
    function toss(count,uniform){
      if(!counts.includes(count))throw RangeError('count')
      function sample(){
        const v=uniform()
        if(!(v>=0&&v<1&&Number.isFinite(v)))throw RangeError('sample')
        return v
      }
      return settle(Array.from({length:count},()=>({
        theta:sample()*tau,radius:sqrt(inner*inner+sample()*(outer*outer-inner*inner)),angle:(sample()-.5)*PI,
        length:randomLength?lengthAt(sample()):minLength
      })))
    }
    function follow(board,start){
      if(board.settings!==settings)throw RangeError('different board settings')
      if(!Number.isInteger(start)||start<1||start>lines)throw RangeError('rail')
      let distance=0,steps=0,jumps=0,skipped=0
      const path=[]
      function move(rail,r,id=null){
        const {x,y}=point(rail,r),prev=path.at(-1)
        if(prev)distance+=id===null?(r-prev.r)*arcScale:hypot(x-prev.x,y-prev.y)
        const skip=id===null?0:board.bridges[id].over.length
        if(skip){jumps++;skipped+=skip}
        path.push({rail,r,x,y,distance,id,skip})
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
      return {start,exit:rail+1,path,distance,steps,jumps,skipped}
    }
    return Object.freeze({lines,tau,step,inner,outer,minLength,maxLength,lengthAt,samplesPerNeedle,clearance,bridgeGap,hub,rim,counts,
      width,settings,pitch,arcScale,point,pick,contacts,candidate,settle,toss,follow})
  }
  return Object.freeze({...create(),create,limits,defaults,valid})
})()
