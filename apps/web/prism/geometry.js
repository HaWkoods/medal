import { OUTER, INNER, TAU, RADIUS, laneHeight } from './physics.js'
import { RING, INSIDE } from './game.js'

// Mesh positions use the solver's coordinates in metres. Surface IDs correspond
// to moulded resin, polished trim, lamps, ball, ceramic lane and pocket interior.
const RESIN=0, METAL=1, LAMP=2, BALL=3, CERAMIC=4, WELL=5
export const enamel=[0xff2445,0xffb00b,0x03cc85,0x1476ff,0xff43b9,0x24263c,0xffc427,0x27dbf2]
const navy=0x073158, ink=0x08162f, brass=0xffc354, pearl=0xb2d7ed, ice=0x59f3ff
const top=[0,0,1]
const normal=(a,r,z)=>[r*Math.cos(a),r*Math.sin(a),z]
const polar=(r,a,z,x=0,y=0)=>[x+r*Math.cos(a),y+r*Math.sin(a),z]
const tone=(hex,k=1)=>[(hex>>16)*k/255,((hex>>8)&255)*k/255,(hex&255)*k/255]
function mesh(compact) {
  const data=[]
  function vertex(p,n,color,m){
    data.push(p[0],p[1],p[2],n[0],n[1],n[2],color[0],color[1],color[2],m)
  }
  function quad(a,b,c,d,na,nb,nc,nd,ca,cb,m){
    vertex(a,na,ca,m);vertex(b,nb,cb,m);vertex(c,nc,cb,m)
    vertex(a,na,ca,m);vertex(c,nc,cb,m);vertex(d,nd,ca,m)
  }
  // Revolve a profile. Optional tangent angles give smooth normals across fillets.
  function strip(r,z,R,Z,color,mat=RESIN,opts={}) {
    const {x=0,y=0,from=0,to=TAU,steps=compact?64:128,k=1,end=k}=opts
    const a0=opts.n0??Math.atan2(z-Z,R-r),a1=opts.n1??a0
    const c0=tone(color,k),c1=tone(color,end)
    let p,q,np,nq
    for(let i=0;i<=steps;i++){
      const a=opts.angles?.[i]??from+(to-from)*i/steps
      const A=polar(r,a,z,x,y),B=polar(R,a,Z,x,y)
      const N=normal(a,Math.sin(a0),Math.cos(a0)),M=normal(a,Math.sin(a1),Math.cos(a1))
      if(i)quad(p,q,B,A,np,nq,M,N,c0,c1,mat)
      p=A;q=B;np=N;nq=M
    }
  }
  function bead(x,y,z,r,color,mat,steps=12,bands=5,full=false) {
    const limit=full?Math.PI:Math.PI/2
    for(let i=0;i<bands;i++){
      const a=limit*i/bands,b=limit*(i+1)/bands
      strip(r*Math.sin(a),z+r*Math.cos(a),r*Math.sin(b),z+r*Math.cos(b),
        color,mat,{x,y,n0:a,n1:b,steps})
    }
  }
  function rib(track,a) {
    // The inner end meets the hub. The outer end is hemispherical.
    const {divider:r,back,tip}=track
    const c=Math.cos(a),s=Math.sin(a)
    const point=(l,b)=>[l*c-r*s*Math.sin(b),l*s+r*c*Math.sin(b),r*Math.cos(b)]
    let u,v,n
    for(let i=0;i<=8;i++){
      const b=Math.PI*(i/8-.5)
      const A=point(back,b),B=point(tip,b),N=[-s*Math.sin(b),c*Math.sin(b),Math.cos(b)]
      if(i)quad(u,v,B,A,n,n,N,N,tone(pearl),tone(pearl),METAL)
      u=A;v=B;n=N
    }
    bead(tip*c,tip*s,0,r,pearl,METAL,compact?6:12,compact?2:5)
  }
  function pocket(track,angle,color,id) {
    const {orbit,mouth,bevel,back,holes}=track
    const pitch=TAU/holes,half=pitch/2,edge=orbit+mouth
    const x=orbit*Math.cos(angle),y=orbit*Math.sin(angle)
    const throat=mouth-bevel
    // Connect the circular mouth to the four boundaries of its sector,
    // leaving a real hole through the plate. No opaque disk under the opening.
    const side=compact?5:10,facets=4*side
    const options={x,y,steps:facets,angles:[]}
    let previous,lip
    for(let j=0;j<=facets;j++){
      const u=j/side,t=u%1
      const [r,theta]=u<1?[edge,-half+t*pitch]:
        u<2?[edge-(edge-back)*t,half]:
        u<3?[back,half-t*pitch]:[back+(edge-back)*(j===facets?1:t),-half]
      const point=polar(r,angle+theta,0)
      const direction=Math.atan2(point[1]-y,point[0]-x)
      options.angles.push(direction)
      const arc=polar(mouth,direction,0,x,y)
      if(j)quad(previous,lip,arc,point,top,top,top,top,tone(color,.82),tone(color,1.15),RESIN)
      previous=point;lip=arc
    }
    strip(0,-.095,throat,-.095,0x040611,WELL,options)
    if(compact) {
      strip(throat,-.095,throat,-.024,color,WELL,{...options,k:.02,end:.25})
      strip(throat,-.024,throat,-bevel,color,WELL,{...options,k:.25,end:.8})
    }else{
      strip(throat,-.095,throat,-.024,color,WELL,{...options,k:.02,end:.28})
      strip(throat,-.024,throat,-.022,pearl,WELL,{...options,k:.3,end:.48})
      strip(throat,-.022,throat,-.008,color,WELL,{...options,k:.28,end:.84})
      strip(throat,-.008,throat,-bevel,color,WELL,{...options,k:.68,end:.8})
    }
    const fillet=compact?2:5
    for(let j=0;j<fillet;j++){
      const b=j*Math.PI/(2*fillet),a=b+Math.PI/(2*fillet)
      strip(mouth-bevel*Math.cos(b),bevel*(Math.sin(b)-1),
        mouth-bevel*Math.cos(a),bevel*(Math.sin(a)-1),color,RESIN,
        {...options,n0:b-Math.PI/2,n1:a-Math.PI/2,k:.7+.55*j/fillet,end:.7+.55*(j+1)/fillet})
    }
    const sector={from:angle-half,to:angle+half,steps:side}
    // Thick sloping coloured shoulder behind each pocket.
    const z=track===OUTER?.028:.025
    strip(back-.039,z,back-.009,z,color,RESIN,sector)
    strip(back-.009,z,back-.002,z-.005,color,RESIN,{...sector,n0:0,n1:1.15,k:1.12})
    strip(back-.002,z-.005,back,0,color,RESIN,{...sector,k:.94,end:.48})
    strip(back-.003,z-.003,back-.002,z-.005,pearl,METAL,sector)
    rib(track,angle+half)
    // Upright inlaid marks with perspective-scaled lettering.
    const size=track===OUTER?.032:.022
    const pos=polar(track===OUTER?.233:.044,angle,z+.003)
    for(const [u,v] of [[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]])
      vertex(pos,[u,v,id],[id===5?.048:size,size,0],6)
  }
  return {strip,bead,pocket,finish:()=>new Float32Array(data)}
}

function housing(compact) {
  const {strip,bead,finish}=mesh(compact)
  for(const t of [OUTER,INNER]){
    const min=t.orbit+t.mouth,max=t.wall+RADIUS,z=laneHeight(t,max)
    strip(min,0,max,z,0xcdecf9,CERAMIC,{k:.87,end:1})
    const lip=t===OUTER?z+.031:.021
    strip(max,z,max,lip,0x6898b6,METAL,{k:.68,end:1})
    strip(max,lip,max+.004,lip+.005,pearl,METAL,{n0:-1.45,n1:0})
    strip(max+.004,lip+.005,max+.009,lip+.005,brass,METAL)
    if(t===OUTER) {
      strip(max+.009,lip+.005,.455,.047,navy,METAL)
      strip(.455,.047,.460,.046,brass,METAL)
      strip(.460,.046,.466,.039,brass,METAL,{n0:.2,n1:1.6})
      strip(.466,.039,.466,.024,navy,METAL)
      strip(.466,.024,.465,.020,ice,LAMP)
      strip(.465,.020,.459,-.021,0x0e5580,METAL)
      strip(.459,-.021,.456,-.026,brass,METAL)
      strip(.456,-.026,.443,-.058,navy,METAL)
      strip(.443,-.058,.431,-.066,brass,METAL)
      strip(.431,-.066,.410,-.071,ink,RESIN)
      for(let i=0;i<96;i++){
        const a=i*TAU/96
        bead(.445*Math.cos(a),.445*Math.sin(a),.048,i%4?.0043:.0064,i%4?ice:0xffdf76,LAMP,compact?5:8,compact?1:3)
        strip(.458,-.028,.448,-.053,0x24a4b8,METAL,{from:a,to:a+.024,steps:2})
      }
    }else{
      strip(max+.009,lip+.005,max+.011,.026,navy,METAL)
    }
  }
  // Raised centre boss.
  strip(.001,.034,.026,.028,navy,RESIN)
  strip(.026,.028,.030,.032,brass,METAL)
  strip(.030,.032,.034,.027,brass,METAL)
  bead(0,0,.034,.009,0xff6153,RESIN)
  return finish()
}
function rotor(t,list,compact) {
  const {pocket,finish}=mesh(compact)
  list.forEach((id,i)=>pocket(t,i*TAU/t.holes,enamel[id],id))
  return finish()
}
export function meshes(compact=false) {
  const ball=mesh(compact)
  ball.bead(0,0,0,RADIUS,0xff3921,BALL,compact?24:40,compact?12:24,true)
  return [housing(compact),rotor(OUTER,RING,compact),rotor(INNER,INSIDE,compact),ball.finish()]
}
