// PRISM TIDE 02. All lengths are in mm. The positive y axis faces the player.
globalThis.PrismDeck=(()=>{
  'use strict'
  const {cos,sin,hypot,min,max,PI}=Math, tau=PI*2
  const spec=Object.freeze({outer:466,wall:425,innerWall:210,edge:351,innerEdge:156,
    slope:.19,base:-112,seat:-31,lamps:96,ballRadius:23})
  const lane=(r,inner=false)=>spec.slope*(r-(inner?156:340))
  // The radius supplied here is the radius of the ball centre. Its contact
  // point on the cone is slightly further out, not directly below the centre.
  function gauge(angle){
    const r=398
    return [r*sin(angle),r*cos(angle),lane(r)+spec.ballRadius*hypot(1,spec.slope)]
  }
  const metal=2, enamel=1, bulb=5, track=6, ivory=7, vent=8, liner=9, dial=10, lens=11
  const navy=0x0b2444,black=0x071426,blue=0x134c81,steel=0xbad1dc,gold=0xffb953
  const rgb=c=>[(c>>16)/255,(c>>8&255)/255,(c&255)/255]
  const xy=(r,a)=>[r*sin(a),r*cos(a)]
  const origin=[0,0]
  function build(compact=false,split=false,fit={}){
    // The standalone deck keeps the original gauge and display cartridge.
    const surface=fit.lane??lane,edge=fit.edge??spec.edge
    const N=compact?144:384
    // Keep the staging buffers typed. In particular, avoid expanding the
    // reference cartridge into an intermediate array of JS numbers.
    const groups={}
    let v=new Float32Array((compact?86000:200000)*11)
    let idx=new Uint32Array(compact?390000:940000)
    let cursor=0,next=0,first=0
    const grow=(buf,required)=>{
      const larger=new buf.constructor(max(required,2*buf.length))
      larger.set(buf)
      return larger
    }
    function end(name){
      groups[name]={start:first,count:next-first}
      first=next
    }
    function point(x,y,z,nx,ny,nz,c,m,ao){
      if(cursor+11>v.length)v=grow(v,cursor+11)
      v[cursor++]=x;v[cursor++]=y;v[cursor++]=z
      v[cursor++]=nx;v[cursor++]=ny;v[cursor++]=nz
      v[cursor++]=c[0];v[cursor++]=c[1];v[cursor++]=c[2]
      v[cursor++]=m;v[cursor++]=ao
      return cursor/11-1
    }
    function tri(a,b,c){
      if(next+3>idx.length)idx=grow(idx,next+3)
      idx[next++]=a;idx[next++]=b;idx[next++]=c
    }
    const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d)}
    // Each row is [radius, height, ambient visibility, optional normal angle].
    // A lathe from inside to outside has an upward-facing top. Profile seams
    // are split on purpose so that the machined edges stay sharp.
    function lathe(m,hex,rows,n=N,center=origin){
      const tone=rgb(hex),[x,y]=center,step=tau/n
      let last
      for(let i=0;i<rows.length;i++){
        const [r,z,ao=1,angle]=rows[i]
        const [a,b]=rows[max(i-1,0)],[c,d]=rows[min(i+1,rows.length-1)]
        const theta=angle??Math.atan2(b-d,c-a)
        const nr=sin(theta),nz=cos(theta),at=cursor/11
        for(let j=0;j<n;j++){
          const s=sin(step*j),t=cos(step*j)
          point(x+r*s,y+r*t,z,s*nr,t*nr,nz,tone,m,ao)
          if(i)quad(last+j,at+j,at+(j+1)%n,last+(j+1)%n)
        }
        last=at
      }
    }
    function screw(pos,z,r=3.3){
      const n=compact?8:16
      lathe(enamel,black,[[.01,z],[r*1.22,z]],n,pos)
      lathe(metal,steel,[[r*.44,z+.43],[r*.72,z+.5],[r*.91,z+.33],[r,z+.04]],n,pos)
      lathe(enamel,black,[[.01,z+.44],[r*.49,z+.44]],6,pos)
    }

    // Rubber foot, recessed plinth, cooling slots and main two-piece shell.
    lathe(enamel,black,[[380,-95],[394,-98],[394,-108],[391,-111],[386,spec.base]],N)
    lathe(metal,steel,[[398,-88],[412,-91],[412,-95],[408,-98],[396,-98]])
    lathe(enamel,navy,[[431,-63],[431,-77],[428,-82],[420,-89],[405,-91]])
    lathe(metal,gold,[[431,-70],[432,-71],[431,-74],[430,-75]])
    lathe(vent,blue,[[455,-27],[454,-36],[446,-60],[442,-66]])
    lathe(metal,steel,[[447,-58],[447,-61],[444,-67],[440,-69],[429,-69]])
    lathe(enamel,black,[[459,-23],[459,-27],[457,-31],[452,-33]])
    lathe(metal,gold,[[460,-18],[460,-23],[459,-25],[455,-26]])
    lathe(enamel,blue,[[451,-1],[464,-3],[463,-11],[460,-20],[453,-23]])
    lathe(lens,0x57edff,[[462,-5],[464,-5],[464,-8],[462,-9]])
    lathe(metal,steel,[[424,-.4],[458,-.4],[464,-1],[465,-3],[462,-5]])
    lathe(enamel,black,[[424,-34],[424,-1],[427,-.4]])
    // The stationary carrier underneath the removable modules.
    lathe(enamel,navy,[[.01,-45,.48],[240,-45,.5],[248,-39,.8],[251,-33],[264,-33],
      [268,-36,.8],[269,-47,.43],[341,-47,.43],[342,-36,.75],[346,-33],[359,-33],
      [373,-37,.7],[400,-37,.7],[418,-24],[424,-24]])
    lathe(metal,steel,[[246,-38,.6],[248,-32],[249,-31],[259,-31],[262,-32],[263,-35,.7]])
    lathe(metal,steel,[[edge-9,-36],[edge-8,-32],[edge-7,-31],[edge-2,-31],[edge,-32],[edge+1,-34]])
    lathe(enamel,black,[[270,-46],[340,-46]])
    lathe(metal,gold,[[272,-45],[274,-45]])
    lathe(metal,gold,[[335,-45],[337,-45]])
    for(let k=0;k<24;k++){
      const a=tau*(k+.5)/24
      screw(xy(254,a),-30.92,2.4)
      // A support boss under each radial joint in the removable cartridge.
      const pos=xy(305,a)
      lathe(metal,steel,[[.01,-32],[9,-32],[11,-34],[11,-46,.28]],compact?8:18,pos)
      lathe(enamel,black,[[.01,-31.8],[6.5,-31.8]],8,pos)
    }
    // Retaining posts for the two separate lane modules.
    for(let k=0;k<12;k++)for(const r of [226,383]){
      const pos=xy(r,tau*(k+.5)/12)
      lathe(metal,steel,[[.01,-13],[10,-13],[11,-16],[11,r>300?-37:-45,.43]],compact?8:16,pos)
    }
    end('base')

    // The two inclined running surfaces have no raised ornamental geometry.
    for(const inner of [false,true]){
      const lo=inner?spec.innerEdge:edge,hi=inner?spec.innerWall:spec.wall
      const z=surface(lo,inner),top=surface(hi,inner)
      lathe(inner?ivory:track,0xffffff,[lo,lo+3,lo+8,hi-9,hi-3,hi].map((r,i)=>
        [r,surface(r,inner),[.84,.94,1,1,.87,.7][i]]))
      lathe(enamel,navy,[[lo,-13,.62],[lo,z-1],[lo,z]])
      lathe(metal,steel,[[hi,top],[hi,-10],[hi-4,-13],[lo,-13]])
    }
    // The raised inner bumper and its two stepped metal inlays.
    lathe(liner,0x6b96ad,[[210,lane(210,true),.55],[210,16,.86],[210,24.5]])
    lathe(metal,steel,[[210,24],[210.3,26],[212,28],[215,28.6],[217,28.6]])
    lathe(enamel,navy,[[217,28.6],[240,28.6],[243,27],[244.7,23],[244.7,-13]])
    if(fit.guard){
      // Fixed return rail. The face points towards the outside of the deck.
      const h=fit.guard
      lathe(liner,0x86c3df,[[240,28.6],[240,h],[241,h+1.2],[243.7,h+1.2],[244.7,h],[244.7,23]])
      lathe(metal,steel,[[241,h+1.23],[243.7,h+1.23]])
    }
    lathe(metal,gold,[[218,28.7],[219,29],[221,29],[222,28.7]])
    lathe(lens,0x6eeeff,[[236,28.72],[239,28.72]])
    lathe(metal,steel,[[244.7,-13],[210,-13]])
    for(let k=0;k<24;k++){
      const pos=xy(229,tau*k/24)
      if(k%2===0)screw(pos,28.68)
      else lathe(bulb,0xffd580,[[.01,30],[3.1,29.8],[4,28.7]],compact?8:16,pos)
    }

    if(split)end('bed')
    // Six open receiver collars in the inner carrier. They are not scored
    // pockets. Radial sections meet the circular rim of each true aperture.
    const steps=compact?6:16
    for(let k=0;k<6;k++){
      const a=k*tau/6,center=xy(115,a),[x,y]=center
      const tone=rgb(0x16517e)
      let prev
      for(let i=0;i<=steps*4;i++){
        const side=Math.floor(i/steps)%4,t=(i%steps)/steps
        const r=[155.6,155.6-99.6*t,56,56+99.6*t][side]
        const b=a+[2*t-1,1,1-2*t,-1][side]*PI/6
        const [X,Y]=xy(r,b),dx=X-x,dy=Y-y,f=37.5/hypot(dx,dy)
        const j=point(X,Y,0,0,0,1,tone,dial,1)
        point(x+dx*f,y+dy*f,0,0,0,1,tone,dial,.86)
        if(i)quad(prev,j,j+1,prev+1)
        prev=j
      }
      const n=4*steps
      lathe(enamel,black,[[.01,-29,.07],[36,-29,.08]],n,center)
      lathe(enamel,blue,[[36,-29,.09],[36,-14,.25],[36,-4,.65]],n,center)
      lathe(metal,steel,[[36,-4,.58],[36,-2,.8],[36.6,-.6],[38.25,.3],[39.1,.13],[39.5,0]],n,center)
      screw(xy(122,a+PI/6),.12)
    }
    if(split)end('rotor')
    // Raised centre cap, with a separate machined brass bezel.
    lathe(metal,gold,[[45,26],[48,26],[51,24],[55,20],[56,15],[56,-6]],N/2)
    lathe(enamel,navy,[[.01,33],[28,31.8],[40,29.8],[46,27.7],[47,25.4]],N/2)
    lathe(lens,0x68f4ff,[[40,29.9],[42,29.45]],N/2)
    const triangle=(hex,points)=>{
      const start=cursor/11
      for(const [x,y] of points)point(x,y,33.18,0,0,1,rgb(hex),bulb,1)
      tri(start,start+1,start+2)
    }
    triangle(0x72faff,[[-1,-24],[-24,14],[-4,4]])
    triangle(0x499fff,[[1,-24],[1,4],[24,14]])
    triangle(0x956bff,[[-20,17],[0,7],[20,17]])
    end(split?'hub':'bed')

    // Removable outer guard with recessed, individually lensed lamps.
    lathe(liner,0x82aec8,[[425,0,.6],[425,16,.64],[425,23,.86],[425,43]])
    lathe(metal,steel,[[425,42],[425.5,45],[427,47],[429,48],[432,48]])
    lathe(enamel,navy,[[432,48],[454,48],[458,47.5],[462,44],[465,40],[466,34],[466,22]])
    lathe(metal,gold,[[433,48],[434,48.6],[436,48.6],[437,48]])
    lathe(metal,gold,[[454,48],[456,48.4],[459,47.6],[463,44],[465,41],[465.6,39]])
    lathe(metal,steel,[[465.8,36],[466,35],[466,33],[465.9,32]])
    lathe(lens,0x48eaff,[[466,24],[466,19],[465,18]])
    const bottom=fit.railLift?-fit.railLift:0
    lathe(enamel,navy,[[465,18],[465,10],[463,4+bottom],[458,bottom],[425,bottom]])
    for(let k=0;k<spec.lamps;k++){
      const a=tau*k/spec.lamps
      const pos=xy(445,a),key=k%4===0,r=key?6.4:4.35,n=compact?8:16
      lathe(metal,key?gold:steel,[[r-.15,48.4],[r+.7,49.3],[r+1.3,49.1],[r+2.1,48]],n,pos)
      lathe(bulb,key?0xffcc63:0x6cffff,[[.01,48+r*.71],[.55*r,48+r*.59],[.88*r,48+r*.35],[r,48.5]],n,pos)
      if(k%4===2)screw(xy(445,a+PI/spec.lamps),48.12,2.75)
    }
    end('rail')
    // Reuse the moulding from part 01 with the specified crown profile.
    if(globalThis.PrismPocket){
      const pocket=PrismPocket.build(24,false,compact,fit.pocketHeight,fit)
      const offset=cursor/11
      const body=pocket.vertices.subarray(0,-4*11)
      if(cursor+body.length>v.length)v=grow(v,cursor+body.length)
      v.set(body,cursor)
      cursor+=body.length
      if(next+pocket.part>idx.length)idx=grow(idx,next+pocket.part)
      for(let i=0;i<pocket.part;i++)idx[next++]=offset+pocket.indices[i]
    }
    end('pockets')
    const ballSteps=compact?20:40
    lathe(3,0xff351a,Array.from({length:ballSteps+1},(_,i)=>{
      const a=i*PI/ballSteps
      return [23*sin(a),23*cos(a),1,a]
    }),ballSteps*2)
    end('ball')
    const f=cursor/11
    for(const [x,y] of [[-9000,-9000],[9000,-9000],[9000,9000],[-9000,9000]])
      point(x,y,spec.base,0,0,1,[1,1,1],4,1)
    quad(f,f+1,f+2,f+3)
    end('floor')
    return {vertices:v.subarray(0,cursor),indices:idx.subarray(0,next),groups}
  }
  return Object.freeze({spec,lane,gauge,build})
})()
