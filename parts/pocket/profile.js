// Pocket study 01. Millimetres. +Y points towards the outside, +Z is up.
// This model has no game, wallet, physics or rendering dependencies.
globalThis.PrismPocket = (()=>{
  'use strict'
  const turn=2*Math.PI, pitch=turn/24, half=pitch/2
  const orbit=305, throat=31, round=6.8, outer=350, inner=246, base=-31
  const spec=Object.freeze({pitch,orbit,throat,round,outer,inner,base,ballRadius:23})
  const palette=[0x0061ec,0xff9b04,0x06c794,0x4936c5,0xf62759,0x02a0b7,
                 0xff8920,0x9125cb,0x0685ef,0x04bd8e,0xffaf10,0xe40d47]
  const {cos,sin,hypot,abs,sqrt,max,min}=Math
  const clamp=x=>min(1,max(0,x))
  const smooth=x=>clamp(x)**2*(3-2*clamp(x))
  const mix=(a,b,t)=>a+(b-a)*t
  const rgb=hex=>[16,8,0].map(k=>((hex>>k)&255)/255)
  const sub=(a,b)=>a.map((v,i)=>v-b[i])
  function normal(a,b){
    const x=a[1]*b[2]-a[2]*b[1],y=a[2]*b[0]-a[0]*b[2],z=a[0]*b[1]-a[1]*b[0]
    const d=hypot(x,y,z)||1
    return [x/d,y/d,z/d]
  }

  // The entrance is low at the track. Each side rises smoothly to half a
  // divider, so two adjacent sectors together form one rounded bumper.
  function height(x,y){
    const r=hypot(x,y+orbit), inset=(y+orbit)*sin(half)-abs(x)*cos(half)
    const back=smooth((333-r)/61)
    const bed=1.6+16.4*back
    const width=19+6*smooth((r-300)/38)
    const cheek=1-smooth(max(0,inset-2.25)/width)
    return mix(bed,19.5+7.5*smooth((r-278)/58),cheek)
  }
  // A closed series of sections, from the inside of the bore to the outside
  // of the casing. Each row advances clockwise around the local aperture.
  function tile(steps,compact,height,linerDepth,extent) {
    const rows=[]
    function outline(front,rear,angle) {
      const result=[]
      for(let i=0;i<4*steps;i++){
        const s=Math.floor(i/steps),u=(i%steps)/steps
        const r=[front,mix(front,rear,u),rear,mix(rear,front,u)][s]
        const a=angle*[2*u-1,1,1-2*u,-1][s]
        result.push([r*sin(a),r*cos(a)-orbit])
      }
      return result
    }
    const top=outline(extent-4,inner+3.4,half-.0055)
    const directions=top.map(([x,y])=>[x/hypot(x,y),y/hypot(x,y)])
    const bore=fn=>directions.map(([x,y])=>fn(x,y))
    const join=bore((x,y)=>height(throat*x,throat*y)-round)
    // The varying height of the throat leaves an uninterrupted rolled edge.
    // Seat the last straight section below even the deepest entrance.
    // w carries ambient visibility. The mouth is genuinely open.
    for(const [z,r,w] of [[-30,31,.012],[-29,31,.038],[-22,31,.1],[-21,31,.12],[-linerDepth,31,.24]])
      rows.push(bore((x,y)=>[x*r,y*r,z,w]))
    // A pressure-fit liner, with a recessed groove and rolled shoulder.
    for(const [z,r,w] of [[-6,31,.50],[-4,31,.56],[-3.4,31.16,.61],[-2.9,31.7,.43],
      [-2.1,31.7,.33],[-1.6,31.48,.52],[-1.2,31.14,.72],[-.6,31,.77],[0,31,.81]])
      rows.push(directions.map(([x,y],i)=>[x*r,y*r,join[i]+z,w]))
    const bevel=compact?4:steps>=24?14:6
    for(let i=1;i<=bevel;i++){
      const a=i*Math.PI/(2*bevel),r=throat+round*(1-cos(a))
      rows.push(bore((x,y)=>[x*r,y*r,height(x*r,y*r)-round*(1-sin(a)),.81+.19*sin(a)]))
    }
    const crown=compact?5:steps>=24?14:8
    for(let i=1;i<=crown;i++){
      rows.push(top.map(([x,y],j)=>{
        const t=i/crown, r=throat+round
        const a=mix(directions[j][0]*r,x,t),b=mix(directions[j][1]*r,y,t)
        return [a,b,height(a,b),1]
      }))
    }
    for(let i=1;i<=bevel;i++){
      const a=i*Math.PI/(2*bevel),s=sin(a)
      const rim=outline(extent-4+4*s,inner+3.4-3.4*s,half-.0055+.0045*s)
      rows.push(rim.map(([x,y],j)=>{
        const [dx,dy]=top[j]
        const bend=hypot(x-dx,y-dy)/s
        return [x,y,height(x,y)-bend*(1-cos(a)),1]
      }))
    }
    const lip=rows.at(-1)
    for(const [inset,t,w] of [[.015,.086,1],[.12,.15,.96],[.36,.19,.79],[.45,.22,.74],
      [.45,.79,.82],[.29,.83,.88],[.19,.88,.91],[.19,.96,.84],[.44,1,.71]])
      rows.push(outline(extent-inset,inner+inset,half-.001-inset/orbit).map(([x,y],i)=>
        [x,y,mix(lip[i][2],-6.8,t),w]))
    for(const [inset,z,w] of [[1.1,-7.95,.66],[2.1,-8.3,.55]])
      rows.push(outline(extent-inset,inner+inset,half-.001-inset/orbit).map(([x,y])=>[x,y,z,w]))
    if(compact){
      // Keep the groove, lip and front return as actual geometry in motion.
      const skip=[1,3,6,8,10,12,rows.length-2,rows.length-5,rows.length-9]
      return rows.filter((_,i)=>!skip.includes(i))
    }
    return rows
  }

  function build(count=3,withBall=false,compact=false,profile=height,fit={}) {
    if(![1,3,24].includes(count))throw RangeError('sector count')
    const steps=compact?(count===24?8:20):(count===24?14:48)
    const extent=fit.outerRadius??outer
    const rows=tile(steps,compact,profile,fit.linerDepth??13,extent)
    const vertices=[],indices=[]
    const vertex=(p,n,c,m,w=1)=>{
      vertices.push(...p,...n,...c,m,w)
      return vertices.length/11-1
    }
    function connect(a,b,c,d){indices.push(a,b,c,a,c,d)}
    // Rotate about the centre of the full ring, even for a single segment.
    function segment(k){
      const a=k*pitch, s=sin(a),c=cos(a)
      const rot=([x,y,z])=>[c*x+s*y,c*y-s*x,z]
      const paint=rgb(palette[(k+24)%palette.length])
      const shell=fit.collar?paint.map(v=>.55*v):paint
      const width=rows[0].length
      let last
      rows.forEach((row,j)=>{
        const start=vertices.length/11
        const prev=rows[max(0,j-1)],next=rows[min(rows.length-1,j+1)]
        row.forEach(([x,y,z,w],i)=>{
          const tangent=sub(row[(i+1)%width],row[(i+width-1)%width])
          const n=normal(tangent,sub(next[i],prev[i]))
          vertex(rot([x,y+orbit,z]),rot(n),shell,0,w)
          if(j){
            const q=(i+1)%width
            connect(last+i,last+q,start+q,start+i)
          }
        })
        last=start
      })
      // Each U-shaped moulding rotates with its own, open-ended sector.
      if(fit.collar)fit.collar(compact,(p,n,light,ao,trim)=>
        vertex(rot(p),rot(n),paint.map(channel=>mix(channel*light,1,trim)),12,ao),connect)
      // Brushed back strip, separation line and a pair of recessed fasteners.
      const strip=(lo,hi,z,m,tone,range=half-.010)=>{
        let prev
        for(let j=0;j<=steps;j++){
          const u=mix(-range,range,j/steps)
          const start=vertices.length/11
          for(const r of [lo,hi])
            vertex(rot([r*sin(u),r*cos(u),z]),[0,0,1],tone,m)
          if(j)connect(prev,prev+1,start+1,start)
          prev=start
        }
      }
      const rise=fit.stripRise??0
      strip(253,258.4,18.19+rise,1,rgb(0x233248),.077)
      strip(253.5,257.9,18.28+rise,2,rgb(0x93b2ca),.077)
      strip(255.4,256.1,18.32+rise,1,rgb(0x274668),.077)
      for(const side of [-1,1]){
        const x=side*16.1,y=255.1,z=18.32+rise
        revolve([[2.2,z],[1.94,z+.34],[1.72,z+.43],[.94,z+.43],[.84,z+.22]],
          2,rgb(0xabb9c7),count===24?10:24,p=>rot([x+p[0],y+p[1],p[2]]),rot)
        revolve([[.91,z+.24],[.01,z+.24]],1,rgb(0x142538),6,p=>rot([x+p[0],y+p[1],p[2]]),rot)
      }
      // Close the display base below the throat. The bore is never covered
      // at the entrance, even from a vertical view.
      const floor=vertex(rot([0,orbit,-30]),[0,0,1],rgb(0x030611),1,.03)
      for(let i=0;i<width;i++){
        const [x,y]=rows[0][i]
        vertex(rot([x,orbit+y,-30]),[0,0,1],rgb(0x030611),1,.03)
        indices.push(floor,floor+1+i,floor+1+(i+1)%width)
      }
    }
    // A lathed detail with independent smooth normals along the profile.
    function revolve(profile,m,tone,n,pos=p=>p,nrm=p=>p){
      const start=vertices.length/11
      profile.forEach(([r,z],j)=>{
        const [dr,dz]=sub(profile[min(profile.length-1,j+1)],profile[max(0,j-1)])
        const len=hypot(dr,dz)
        for(let i=0;i<n;i++){
          const a=i*turn/n, x=cos(a),y=sin(a)
          const q=start+j*n+i,h=start+j*n+(i+1)%n
          vertex(pos([r*x,r*y,z]),nrm([-dz*x/len,-dz*y/len,dr/len]),tone,m)
          if(j)connect(q-n,h-n,h,q)
        }
      })
    }
    for(let i=0;i<count;i++)segment(i-Math.floor((count-1)/2))
    const end=count*half
    // Lower rail leaves the openings clear.
    function casing(profile,m,hex){
      const n=steps*count
      const tone=rgb(hex)
      for(let j=1;j<profile.length;j++){
        const [r,z]=profile[j-1],[R,Z]=profile[j]
        const d=hypot(r-R,z-Z)*(r<orbit?-1:1)
        let prev
        for(let i=0;i<=n;i++){
          const a=mix(-end,end,i/n),x=sin(a),y=cos(a)
          const norm=[x*(z-Z)/d,y*(z-Z)/d,(R-r)/d]
          const start=vertices.length/11
          vertex([r*x,r*y,z],norm,tone,m)
          vertex([R*x,R*y,Z],norm,tone,m)
          if(i)connect(prev,prev+1,start+1,start)
          prev=start
        }
      }
    }
    const side=[[-4,-8.22],[-1,-8.8],[-2,-11.2],[0,-12],[0,-13.2],
      [1,-13.95],[1,-15.4],[0,-16.4],[-1,-16.8],[-1,-18],[.5,-19.3],
      [.5,-20.3],[.68,-20.6],[.68,-21.65],[.5,-21.9],[.5,-25.1],[-.6,-26.2],
      [-2.7,-26.2],[-2.7,-30],[-4,base]]
    const bands=[[0,4,1,0x172a41],[4,7,2,0xb1bec8],[7,11,1,0x132740],
      [11,14,2,0xffc279],[14,16,1,0x132740],[16,19,1,0x081825]]
    const rail=(r,dir)=>{
      const p=(t,z)=>[r+dir*t,z]
      for(const [i,j,m,hex] of bands)casing(side.slice(i,j+1).map(t=>p(...t)),m,hex)
    }
    rail(extent-1,1);rail(inner+1,-1)
    if(count!==24)for(const sign of [-1,1]){
      const x=sin(sign*end),y=cos(sign*end)
      for(const [i,j,kind,hex] of bands)for(let k=i;k<j;k++){
        const join=vertices.length/11
        for(const [t,z,dir] of [[...side[k],-1],[...side[k],1],[...side[k+1],1],[...side[k+1],-1]]){
          const r=dir<0?inner+1-t:extent-1+t
          vertex([r*x,r*y,z],[sign*y,-sign*x,0],rgb(hex),kind)
        }
        connect(join,join+1,join+2,join+3)
      }
    }
    // An optional stationary 46 mm gauge ball. Find the supporting surface
    // beneath it without changing the reference piece or running a lottery.
    const rad=spec.ballRadius,y=orbit+32
    let z=0
    for(const row of rows)for(const [x,v,h] of row){
      const d=rad**2-x*x-(v-32)**2
      if(d>=0)z=max(z,h+sqrt(d))
    }
    const ball=[0,y,z+.06]
    const part=indices.length
    if(withBall){
      const n=compact?20:40
      const section=Array.from({length:n+1},(_,i)=>[rad*sin(Math.PI*i/n),rad*cos(Math.PI*i/n)])
      revolve(section,3,rgb(0xff3315),compact?36:72,p=>[p[0],p[1]+y,p[2]+ball[2]])
    }
    const solid=indices.length
    const start=vertices.length/11
    for(const [x,y] of [[-6000,-6000],[6000,-6000],[6000,6000],[-6000,6000]])
      vertex([x,y,base],[0,0,1],[1,1,1],4)
    connect(start,start+1,start+2,start+3)
    return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),part,solid,ball}
  }
  return Object.freeze({build,height,spec})
})()
