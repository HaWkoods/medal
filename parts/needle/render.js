// Draw in a 1000-unit square. All contact positions come from engine.js.
// A cached back plate and a separate path layer keep replay and resizing cheap.
globalThis.NeedlePainter=canvas=>{
  'use strict'
  const E=NeedleDrop,{step,tau,lines}=E
  const {PI,sin,cos,atan2,min,max,hypot}=Math,R=500
  const c=canvas.getContext('2d')
  const backing=document.createElement('canvas'),b=backing.getContext('2d')
  const complete=document.createElement('canvas'),g=complete.getContext('2d')
  const clamp=x=>min(1,max(0,x))
  const tones=[182,209,256,323,34,157]
  let key='',cached=null
  function resize(){
    const size=Math.max(1,Math.round(canvas.getBoundingClientRect().width*min(devicePixelRatio||1,2)))
    for(const ctx of [b,c,g]){
      ctx.canvas.width=ctx.canvas.height=size
      ctx.setTransform(size/1000,0,0,size/1000,size/2,size/2)
      ctx.lineCap='round';ctx.lineJoin='round'
    }
    key='';cached=null
  }
  function colors(gradient,stops){
    stops.forEach((s,i)=>gradient.addColorStop(i/(stops.length-1),s))
    return gradient
  }
  const linear=(ctx,x,y,u,v,...stops)=>colors(ctx.createLinearGradient(x,y,u,v),stops)
  const radial=(ctx,x,y,r,...stops)=>colors(ctx.createRadialGradient(x,y,0,x,y,r),stops)
  function dot(ctx,x,y,r,fill){
    ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fillStyle=fill;ctx.fill()
  }
  function glow(ctx,x,y,r,col){dot(ctx,x,y,r,radial(ctx,x,y,r,col,'transparent'))}
  function arc(ctx,r,fill,width=1,start=0,end=tau){
    ctx.beginPath();ctx.arc(0,0,r,start,end);ctx.lineWidth=width;ctx.strokeStyle=fill;ctx.stroke()
  }
  function line(ctx,x,y,u,v,col,width){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineWidth=width;ctx.strokeStyle=col;ctx.stroke()
  }
  function triangle(ctx,x,y,u,v,h,k,fill){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.lineTo(h,k);ctx.closePath()
    ctx.fillStyle=fill;ctx.fill()
  }
  function metal(ctx,r){
    return linear(ctx,-r*.58,-r,r*.55,r,'#e8fbff','#51778e','#a8c3d2','#314355','#182838','#667d91','#182c41')
  }
  function trim(ctx,r){
    return linear(ctx,-r*.49,-r,r*.49,r,'#ffd384','#fff8d6','#d99232','#a26629','#fff1aa','#9c5c1c')
  }
  function field(){
    b.clearRect(-R,-R,1000,1000)
    dot(b,0,0,499,metal(b,499));dot(b,0,0,494,'#102032')
    arc(b,491,'#030d19',4);arc(b,487,'#47647c',2)
    dot(b,0,0,482,'#061523')
    dot(b,0,0,421,radial(b,0,-35,466,'#0b2539','#123047','#0a2035','#061526','#061324'))
    glow(b,-118,-242,323,'#257e8d34')
    for(let i=0;i<lines;i++){
      const a=i*step-PI/2
      if(i%2===0){
        b.beginPath();b.moveTo(0,0);b.arc(0,0,416,a,a+step);b.closePath()
        b.fillStyle='#77cdf307';b.fill()
      }
      for(let j=0;j<8;j++){
        const t=a+step*j/8,dx=cos(t),dy=sin(t),l=j%4?4:9
        line(b,dx*(412-l),dy*(412-l),dx*412,dy*412,j%4?'#46708a':'#96bdcc',j%4?1.5:2.1)
      }
      for(let j=1;j<7;j++){
        const t=a+step*j/7
        for(const r of [123,181,239,297,355])dot(b,r*cos(t),r*sin(t),1,'#9bdcf332')
      }
    }
    for(const r of [112,152,192,232,272,312,352,392])arc(b,r,'#81cde817',1.5)
    arc(b,416,'#020a15',9);arc(b,418,metal(b,418),3.5);arc(b,414,'#6f9db3',1)
  }
  function pocket(i,active,won,hint){
    const a=step*i-PI/2,angle=step*.444,lit=active||hint
    const hue=tones[i%tones.length]
    const color=(v,s=82)=>'hsl('+hue+' '+s+'% '+v+'%)'
    const edge=won?'#fff2bd':lit?'#c3fff7':color(62)
    b.save();b.rotate(i*step)
    const panel=won?['#fffada','#ffce6b','#fda62b']:lit?
      ['#b8fff6','#4aeeda','#1caaab']:[color(38,70),color(25,73),color(15,76)]
    const lo=-PI/2-angle,hi=-PI/2+angle
    b.beginPath();b.arc(0,0,477,lo,hi);b.arc(0,0,426,hi,lo,true);b.closePath()
    b.fillStyle=linear(b,0,-478,0,-425,...panel);b.fill()
    b.strokeStyle=won?'#ffd078':lit?'#54fce1':color(48,65);b.lineWidth=2.4;b.stroke()
    arc(b,474,edge,3,lo+.005,hi-.005)
    arc(b,469,'#ffffff23',5,lo+.005,hi-.005)
    arc(b,429,'#03091751',3,lo+.004,hi-.004)
    arc(b,484,edge,4.5,lo+.032,hi-.032)
    arc(b,484,'#ffffffbe',1.8,lo+.066,hi-.066)
    const lx=sin(step/2)*452,ly=-cos(step/2)*452
    dot(b,lx,ly,6.2,'#010712')
    dot(b,lx,ly,4.3,linear(b,lx-3,ly-4,lx,ly+4,'#bad7ea','#415466','#172a39'))
    line(b,lx-1.7,ly+1,lx+2,ly-1,'#142333',1.5)
    b.restore()
    const x=cos(a)*451,y=sin(a)*451
    b.font='900 37px "Trebuchet MS",Arial,sans-serif'
    b.textAlign='center';b.textBaseline='middle'
    b.fillStyle='#02071480'
    if(!won&&!lit)b.fillText(String(i+1),x,y+4)
    b.fillStyle=won?'#522900':lit?'#062e33':'#f5fbff'
    b.fillText(String(i+1),x,y+1.5)
  }
  function rail(i,active,hint){
    b.save();b.rotate(i*step)
    const tint=active?'#54ffe0':hint?'#89f9ff':'#80b9d4'
    if(active||hint){
      const beam=linear(b,-36,0,36,0,'#30fae000','#20e4ca42','#30fae000')
      b.fillStyle=beam;b.fillRect(-36,-414,72,362)
    }
    line(b,0,-71,0,-413,'#000915',9.2)
    line(b,0,-70,0,-413,linear(b,-3,0,3,0,'#38566a',tint,active?'#ebfffa':'#b7d6e6','#4d7594'),5.6)
    for(const r of [92,409]){
      glow(b,0,-r,26,active?'#4dfdebb0':'#47ccff4d')
      line(b,0,-r-6,0,-r+6,tint,9)
      line(b,0,-r-5,0,-r+4,'#e8ffff',3.5)
    }
    if(active||hint)triangle(b,0,-130,-10,-110,10,-110,active?'#99ffea':'#e1f8ff')
    b.restore()
  }
  function plate(start,hover,winner){
    const tag=[start,hover,winner].join('/')
    if(tag===key)return
    key=tag;cached=null
    field()
    for(let i=0;i<lines;i++){
      const hint=hover===i+1,active=start===i+1
      pocket(i,active&&!winner,winner===i+1,hint)
      rail(i,active&&!winner,hint)
    }
  }
  function hub(start,active){
    dot(c,0,0,90,'#02091796')
    dot(c,0,0,84,metal(c,84));dot(c,0,0,80,'#152b3e')
    arc(c,75,trim(c,75),4)
    dot(c,0,0,69,radial(c,-12,-28,88,'#194759','#102f41','#071926','#030f17'))
    arc(c,65,'#416982',1.6)
    for(let i=0;i<36;i++){
      const a=i*tau/36
      line(c,cos(a)*67,sin(a)*67,cos(a)*71,sin(a)*71,i%2?'#6089a6':'#b4d7df',2)
    }
    if(start){
      c.save();c.rotate((start-1)*step)
      triangle(c,-11,-78,11,-78,0,-99,'#73fff1')
      c.restore()
      if(active)glow(c,0,0,66,'#19fcdc3e')
      c.fillStyle='#74ffea';c.textAlign='center';c.textBaseline='middle'
      c.font='bold 22px Arial,sans-serif';c.fillText('IN',0,-28)
      c.font='900 51px Arial,sans-serif';c.fillStyle='#fff';c.fillText(String(start),0,12)
    }else{
      glow(c,0,0,64,'#25fce04a')
      for(let i=0;i<8;i++){
        c.save();c.rotate(i*PI/4)
        const d=i%2?35:56
        triangle(c,-11,-10,0,-d,0,0,i%2?'#72c6c9':'#fff4cb')
        triangle(c,11,-10,0,-d,0,0,i%2?'#2d8ea1':'#f0ab4b')
        c.restore()
      }
      dot(c,0,0,13,'#433c2b');dot(c,0,0,10,radial(c,-3,-3,14,'#edffff','#5effeb','#077677'))
    }
  }
  function pin(ctx,x,y){
    dot(ctx,x,y+2,10.5,'#010716')
    dot(ctx,x,y,9,linear(ctx,x-5,y-9,x+3,y+9,'#fff6ce','#ffce64','#a05d11'))
    dot(ctx,x,y,5,'#6e3810');dot(ctx,x,y-1,3,'#fff3c8')
  }
  function bridge(ctx,{gap,left,right},flash=0){
    const a=E.point(gap,left*R),z=E.point((gap+1)%lines,right*R)
    const x=a.x,y=a.y,u=z.x,v=z.y,ratio=5.7/hypot(u-x,v-y),dx=-(v-y)*ratio,dy=(u-x)*ratio
    const gold=linear(ctx,x-dx,y-dy,x+dx,y+dy,'#ba6a15','#ffbc44','#fff6c5','#ffcc71','#d88823')
    line(ctx,x,y+3,u,v+3,'#010713d9',16)
    line(ctx,x,y,u,v,'#ffc75927',18)
    line(ctx,x,y,u,v,gold,11.4)
    pin(ctx,x,y);pin(ctx,u,v)
    if(flash>0){
      ctx.save();ctx.globalAlpha=flash
      line(ctx,x,y,u,v,'#fffbd2',7)
      glow(ctx,x,y,33,'#fbac44');glow(ctx,u,v,33,'#fbac44')
      ctx.restore()
    }
  }
  // The projection of the settled needle is the exact segment sampled in
  // the engine. Its eye, tip, rotation and height above the plate are visual.
  function needle(n,air,alpha,used=false,ghost=false){
    const sign=n.angle<0?-1:1
    const theta=n.theta+sign*air*.32,r=n.radius*R*(1-.94*air)
    const x=sin(theta)*r,y=-cos(theta)*r
    const a=theta-n.angle+sign*air*2.5,d=E.length*R*.5*(1-.82*air*air)
    const h=ghost?2.7:5.6
    c.save();c.globalAlpha=alpha
    c.translate(x,y)
    if(air>0){c.save();c.translate(0,air*73+6);c.rotate(a);line(c,-d,0,d,0,'#00051285',h*2.6);c.restore()}
    c.rotate(a)
    const coat=ghost?(used?'#ffce73':'#c0d6ed'):used?
      linear(c,0,-h,0,h,'#f09b32','#fff9d0','#ffc669','#be610b'):
      linear(c,0,-h,0,h,'#79a4c2','#faffff','#c8e5f5','#628ca4')
    const end=d-min(38,d*.32)
    c.fillStyle=coat;c.beginPath();c.moveTo(-d+h,-h);c.lineTo(end,-h)
    c.lineTo(d,0);c.lineTo(end,h);c.lineTo(-d+h,h);c.arc(-d+h,0,h,PI/2,1.5*PI);c.fill()
    line(c,-d+h*1.65,0,-d+h*3.7,0,'#233d55',h*.89)
    c.restore()
  }
  function clip(){
    c.save();c.beginPath();c.arc(0,0,413,0,tau);c.clip()
  }
  function fall(board,elapsed,dropMs,reduced){
    const total=board.throws.length,intro=reduced?0:235,flight=reduced?50:225
    const delay=(dropMs-intro-flight)/(total-1)
    let landed=0,linked=0
    clip()
    if(!reduced&&elapsed<490){
      const t=clamp(elapsed/490)
      c.save();c.globalAlpha=sin(PI*t)*.85
      for(let i=0;i<lines;i++){
        const p=E.point(i,75+337*t)
        line(c,p.x*.7,p.y*.7,p.x,p.y,'#38e8dc75',9)
        glow(c,p.x,p.y,29,'#78fff1')
        dot(c,p.x,p.y,4.3,'#e4ffff')
      }
      c.restore()
    }
    for(let i=0;i<total;i++){
      const t=(elapsed-intro-i*delay)/flight
      if(t<0)break
      const shot=board.throws[i],ok=shot.bridge!==null
      if(t<1){
        if(!reduced)needle(shot,(1-t)**1.35,.85*clamp(t*3))
        continue
      }
      landed++
      if(t<1.46&&!reduced)needle(shot,0,clamp((1.46-t)*2.2)*.75,ok)
      if(ok){
        linked++
        bridge(c,board.bridges[shot.bridge],reduced?0:clamp(1-(t-1)*2.2))
      }
    }
    c.restore()
    return {landed,linked,crossed:0}
  }
  function tracer(route,fraction,finish){
    const distance=route.distance*clamp(fraction),p=route.path
    let x=p[0].x*R,y=p[0].y*R,crossed=0
    c.beginPath();c.moveTo(x,y)
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],u=clamp((distance-a.distance)/(b.distance-a.distance))
      x=R*(a.x+(b.x-a.x)*u);y=R*(a.y+(b.y-a.y)*u)
      c.lineTo(x,y)
      if(u<1)break
      if(b.id!==null)crossed++
    }
    for(const [col,w] of [['#001d28',17],['#00dcb597',14],['#23ffdb',9],['#e2fffb',3.4]]){
      c.strokeStyle=col;c.lineWidth=w;c.stroke()
    }
    if(finish){
      c.save();c.rotate(atan2(x,-y))
      glow(c,0,-413,45,'#ffdb7dac')
      triangle(c,0,-428,-14,-403,14,-403,'#fff2aa')
      c.restore()
    }else{
      glow(c,x,y,51,'#47ffeab9')
      dot(c,x,y,16,'#ffdb9c')
      dot(c,x,y,14,radial(c,x-5,y-6,22,'#fffce8','#ff8b64','#fb342a','#b01912','#5a0e17'))
      dot(c,x-5,y-6,3.6,'#fffef3')
    }
    return crossed
  }
  function draw({board,route,start,hover,elapsed,mode,inspect,dropMs,runMs,reduced}){
    const demo=mode==='select',done=mode==='done'
    plate(start,demo?hover:0,done?route.exit:0)
    c.clearRect(-R,-R,1000,1000)
    const tally={landed:0,linked:0,crossed:0}
    if(mode==='fall'){
      c.drawImage(backing,-R,-R,1000,1000)
      const count=fall(board,elapsed,dropMs,reduced)
      hub(start,true)
      return count
    }
    if(done&&inspect){
      c.drawImage(backing,-R,-R,1000,1000)
      clip()
      for(const n of board.throws)needle(n,0,n.bridge===null?.16:.42,n.bridge!==null,true)
      c.restore()
      for(const br of board.bridges)bridge(c,br)
    }else if(board){
      if(cached!==board){
        g.clearRect(-R,-R,1000,1000)
        g.drawImage(backing,-R,-R,1000,1000)
        for(const br of board.bridges)bridge(g,br)
        cached=board
      }
      c.drawImage(complete,-R,-R,1000,1000)
    }else c.drawImage(backing,-R,-R,1000,1000)
    if(!demo){
      tally.landed=board.throws.length;tally.linked=board.bridges.length
      tally.crossed=tracer(route,done?1:(elapsed-dropMs)/runMs,done)
    }
    hub(start,mode==='trace')
    return tally
  }
  resize()
  return {resize,draw}
}
