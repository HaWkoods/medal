import { TAU, INNER, OUTER, STEP, RADIUS, roll } from './physics.js'
import { INSIDE, RING, GATE, OUT } from './game.js'

// Top-down enamel textures are baked once. The ball and contact shadows are projected in 3D.
const palette = [
  ['#ff9e89','#ff3353','#ad002c'],['#fff68b','#ffb307','#b95b05'],
  ['#a0ffd6','#06cc8a','#006654'],['#96efff','#179aff','#19349d'],
  ['#ffb1ff','#ed50cd','#971190'],['#5b5f78','#252641','#0a0d25'],
  ['#fffab3','#ffb517','#9f4503'],['#fcfffc','#64eee4','#2457a8']
]
const glass = ['#132642','#5390ac','#23547c','#102543','#7ecef0','#15294f']
const gold = ['#8a390d','#ffbd35','#fffcd1','#feb437','#9b4005','#ffe289']
const silver = ['#384c7a','#a5d1eb','#fff','#6b94bf','#24416e','#ebffff']
const disk = (ctx,x,y,r,fill,stroke,line=1)=>{
  ctx.beginPath()
  ctx.arc(x,y,r,0,TAU)
  ctx.fillStyle=fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle=stroke
    ctx.lineWidth=line
    ctx.stroke()
  }
}
function stops(g,colors){
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
const rings=(c,r,colors,width)=>stops(c.createRadialGradient(0,0,r-width,0,0,r),colors)
const shine=(c,x,y,r,colors)=>stops(c.createRadialGradient(x-r*.35,y-r*.48,0,x,y,r),colors)
function wedge(c,inside,outside,a,b,fill,line){
  c.beginPath()
  c.arc(0,0,outside,a,b)
  c.arc(0,0,inside,b,a,true)
  c.closePath()
  c.fillStyle=fill
  c.fill()
  if(line){
    c.strokeStyle=line
    c.lineWidth=1.55
    c.stroke()
  }
}
function light(c,x,y,r,cold=false) {
  disk(c,x,y,r,shine(c,x,y,r,cold?['#fff','#c2fcff','#0abbff','#0b5397']:['#fff','#fffddd','#ffdc57','#9c3e00']),'#713206',.7)
}
function enamel(c,r,list,pin,sensor,mark) {
  const arc=TAU/list.length
  const outer=list===RING
  disk(c,0,0,r,'#0b193a')
  list.forEach((id,i)=>{
    const a=i*arc
    wedge(c,mark-23,r,a-arc/2,a+arc/2,rings(c,r,[palette[id][2],palette[id][1],palette[id][0],palette[id][1],palette[id][2]],r-mark+20),'#ffe9a8')
    wedge(c,r-5,r-3,a-arc*.47,a+arc*.47,'#ffffff88')
    const x=sensor*Math.cos(a), y=sensor*Math.sin(a)
    const size=outer?29:32
    disk(c,x,y,size+4,'#00082c55')
    disk(c,x,y,size,shine(c,x,y,size,[palette[id][0],'#3c1d39','#0b1230',palette[id][0]]),'#fffbc2',1.8)
    disk(c,x,y,size-4,shine(c,x,y,size-4,['#010216','#0a0b23','#282344',palette[id][2]]))
    if (id===GATE || id===7) {
      c.save()
      c.translate(x,y)
      for (let k=0;k<5;k++){
        wedge(c,10,20,.15,.62,'#ffea65')
        c.rotate(TAU/5)
      }
      c.restore()
    }
    // Raised, reflective dividers on the outer lip.
    const px=pin*Math.cos(a+arc/2),py=pin*Math.sin(a+arc/2)
    disk(c,px+1,py+3,6,'#00122e88')
    disk(c,px,py,5.6,shine(c,px,py,6,['#fff','#eeeaff','#527392','#112a42']))
  })
}
function compass(c,r) {
  c.save()
  disk(c,0,0,r,rings(c,r,gold,9))
  disk(c,0,0,r-9,shine(c,0,0,r-9,['#14c1d5','#015f91','#082449']))
  for(let i=0;i<8;i++){
    const p=i%2===0?r-5:r*.55
    c.beginPath()
    c.moveTo(0,-p)
    c.lineTo(-10,-9)
    c.lineTo(0,0)
    c.fillStyle='#fff6ab'
    c.fill()
    c.beginPath()
    c.moveTo(0,-p)
    c.lineTo(10,-9)
    c.lineTo(0,0)
    c.fillStyle='#ff931a'
    c.fill()
    c.rotate(TAU/8)
  }
  disk(c,0,0,12,shine(c,0,0,12,['white','#ff8454','#cc1334']),'#fff292',2)
  c.restore()
}
function layer(r,ratio,draw) {
  const texture=document.createElement('canvas')
  const extent=Math.ceil((r+2)*ratio)
  texture.width=texture.height=2*extent
  const ctx=texture.getContext('2d')
  ctx.translate(extent,extent)
  ctx.scale(ratio,ratio)
  draw(ctx)
  return (c,angle=0)=>{
    c.save()
    c.rotate(angle)
    const h=extent/ratio
    c.drawImage(texture,-h,-h,2*h,2*h)
    c.restore()
  }
}
function housing(c) {
  disk(c,0,0,461,rings(c,461,gold,12))
  disk(c,0,0,450,rings(c,450,glass,32))
  for(let i=0;i<96;i++) {
    const a=i*TAU/96
    light(c,434*Math.cos(a),434*Math.sin(a),i%4===0?9:6.6,i%4!==0)
  }
  disk(c,0,0,419,rings(c,419,silver,10))
  disk(c,0,0,409,rings(c,409,['#3e6592','#acd9e6','#fcffff','#fff','#ebfbff','#8db1d0','#304b70'],66))
  disk(c,0,0,351,rings(c,351,gold,9))
}
function insideLane(c) {
  disk(c,0,0,219,rings(c,219,gold,10))
  disk(c,0,0,209,rings(c,209,['#245488','#96e3eb','#edffff','#8acadd','#367298','#102852'],56))
  disk(c,0,0,158,rings(c,158,silver,6))
}
function glyphs(c,list,phase,r) {
  for(let i=0;i<list.length;i++){
    const a=i*TAU/list.length+phase
    const x=r*Math.cos(a),y=r*Math.sin(a),id=list[i]
    c.fillStyle='#fff'
    c.strokeStyle=palette[id][2]
    c.lineWidth=3.4
    const label=['♥','◆','♣','●','✿','OUT','★','✦'][id]
    c.font='1000 '+(id===OUT?18:31)+'px Arial,sans-serif'
    c.strokeText(label,x,y+1)
    c.fillText(label,x,y)
  }
}
function sphere(c,x,y,r,inner) {
  c.save()
  c.translate(x,y)
  disk(c,0,0,r,shine(c,0,0,r,inner?['#fff','#fff17a','#ffb41b','#e2650d','#9a2905','#ffd352']:
    ['#fff9d1','#ff8351','#ff4222','#ea1025','#a10a29','#ff6830']),'#fff6c5',1.3)
  c.rotate(-.56)
  c.beginPath()
  c.ellipse(0,-r*.61,r*.44,r*.18,0,0,TAU)
  c.fillStyle='#fffdf0da'
  c.fill()
  disk(c,-r*.28,-r*.42,r*.12,'white')
  c.restore()
}

export function trace(shot,inner,start) {
  const frames=[]
  const check=roll(inner?INNER:OUTER,shot.input,start,frames)
  if (check.hole!==shot.hole || check.duration!==shot.duration) return null
  return frames
}
export function position(frames,t,shot,inner,clock) {
  const i=Math.min(Math.floor(t/STEP),frames.length-1)
  const prev=frames[i],next=frames[i+1]||prev
  const mix=Math.min(1,(t-prev.t)/STEP)
  const lerp=key=>prev[key]+(next[key]-prev[key])*mix
  const x=lerp('x'),y=lerp('y'),z=lerp('z')
  if(t<=shot.duration) return {x,y,z,inner,fall:0}
  const track=inner?INNER:OUTER
  const angle=clock*track.omega+shot.hole*TAU/track.holes
  const dt=t-shot.duration
  const k=Math.min(1,dt/.11)
  return {x:x*(1-k)+k*track.sensor*Math.cos(angle),y:y*(1-k)+k*track.sensor*Math.sin(angle),
    z:z*(1-k)+k*RADIUS,inner,fall:Math.min(1,dt*dt*9.81/.28)}
}

export function createWheel(canvas) {
  const c=canvas.getContext('2d')
  const ratio=Math.min(1.6,Math.max(1.18,devicePixelRatio))
  const base=layer(463,ratio,housing)
  const outside=layer(343,ratio,c=>enamel(c,343,RING,324,302,247))
  const mid=layer(220,ratio,insideLane)
  const inside=layer(154,ratio,c=>enamel(c,153,INSIDE,135,113,78))
  const cap=layer(58,ratio,c=>compass(c,56))
  const drum=layer(518,ratio,c=>{
    // A single cached housing includes the full depth of the lower lip.
    c.save()
    c.translate(0,58)
    c.scale(1,.98)
    disk(c,0,0,494,stops(c.createRadialGradient(0,0,382,0,0,494),['#00142fd9','#0316319c','#01153400']))
    c.restore()
    for(let h=53;h>0;h-=2){
      disk(c,0,h,460,h>43||h<9?'#b96c14':h>36||h<13?'#ffda83':'#123c69')
    }
    for(let i=0;i<120;i++){
      const a=TAU*i/120
      if(Math.sin(a)<0)continue
      const x=459*Math.cos(a),y=459*Math.sin(a)+25
      c.fillStyle=i%4?'#2388a6':'#68ecf0'
      c.fillRect(x,y-8,5*Math.sin(a),16)
    }
  })
  return function draw(clock,ball,winner) {
    const width=Math.min(1680,Math.round(canvas.clientWidth*devicePixelRatio))
    const height=Math.min(1400,Math.round(canvas.clientHeight*devicePixelRatio))
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width
      canvas.height=height
    }
    const tilt=.70
    const s=Math.min(width/949,height/728)
    const outer=clock*OUTER.omega, inner=clock*INNER.omega
    c.setTransform(1,0,0,1,0,0)
    c.clearRect(0,0,width,height)
    c.translate(width/2,height/2-19*s)
    c.scale(s,s)
    c.save()
    c.scale(1,tilt)
    drum(c)
    base(c)
    outside(c,outer)
    mid(c)
    inside(c,inner)
    // Small chasing lights around the rim are driven by the display clock only.
    for(let j=0;j<8;j++){
      const a=(Math.floor(clock*12)+j*12)*TAU/96
      const x=434*Math.cos(a),y=434*Math.sin(a)
      disk(c,x,y,16,stops(c.createRadialGradient(x,y,1,x,y,16),['#fffffa','#fff7a08e','#fffab300']))
    }
    c.textAlign='center'
    c.textBaseline='middle'
    glyphs(c,RING,outer,247)
    glyphs(c,INSIDE,inner,76)
    cap(c)
    if(winner) {
      const a=winner.hole*TAU/(winner.inner?6:24)+(winner.inner?inner:outer)
      const r=winner.inner?113:302
      c.shadowBlur=17
      c.shadowColor='#ffff82'
      disk(c,Math.cos(a)*r,Math.sin(a)*r,32,'#ffff9355','#fff',6)
      c.shadowBlur=0
    }
    const glare=stops(c.createLinearGradient(-355,-235,320,235),[
      '#ffffff00','#fffdf629','#ffffff04','#03204d12','#77cfff11','#ffffff10','#ffffff00'
    ])
    disk(c,0,0,456,glare)
    c.restore()
    if(ball && ball.fall<1) {
      const x=ball.x*1000,y=ball.y*tilt*1000,z=ball.z*1000
      const r=RADIUS*1000*(1-ball.fall)
      // The lane is already painted at its projected height. Offset the center by one ball radius.
      const offset=(z-RADIUS*1000)*.18
      c.save()
      c.translate(x+3,y-offset+3)
      c.scale(1,.55)
      disk(c,0,0,1.5*r,stops(c.createRadialGradient(0,0,0,0,0,1.5*r),['#120c20cc','#20092380','#160f2e00']))
      c.restore()
      sphere(c,x,y-offset-12*(1-ball.fall),r,ball.inner)
    }
  }
}
