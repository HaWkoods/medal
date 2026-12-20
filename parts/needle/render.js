// The paint layer reads the geometry in rail units. Only the projected
// positions change on a resize; landing order and turn points stay fixed.
globalThis.NeedlePainter=canvas=>{
  'use strict'
  const E=NeedleDrop,ctx=canvas.getContext('2d',{alpha:false})
  const rails=document.createElement('canvas'),base=rails.getContext('2d')
  const {PI,cos,sin,abs,max,min,floor,hypot}=Math
  let W,H,sx,sy,k,dpr,bgKey=''
  const X=x=>(x+.5)*sx,Y=y=>y*sy
  const clamp=t=>min(1,max(0,t))
  const shade=(g,stops)=>{stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));return g}
  function stroke(c,x,y,u,v,color,width){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v)
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function dot(c,x,y,r,fill){
    c.beginPath();c.arc(x,y,r,0,2*PI);c.fillStyle=fill;c.fill()
  }
  function glow(c,x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    dot(c,x,y,r,g)
  }
  function resize(){
    const box=canvas.getBoundingClientRect()
    W=max(1,box.width);H=max(1,box.height)
    sx=W/E.lines;sy=H/E.height;k=min(1.27,max(.53,sx/57))
    dpr=min(devicePixelRatio||1,2)
    canvas.width=rails.width=Math.round(W*dpr)
    canvas.height=rails.height=Math.round(H*dpr)
    for(const c of [ctx,base]){
      c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
      c.lineCap='round';c.lineJoin='round'
    }
    bgKey=''
  }
  function background(start,hover){
    const key=[start,hover].join('/')
    if(key!==bgKey){
      bgKey=key
      const c=base
      c.fillStyle=shade(c.createLinearGradient(0,0,0,H),['#061524','#102b42','#10283e','#0c2237','#061625'])
      c.fillRect(0,0,W,H)
      glow(c,.45*W,.48*H,H*.87,'#12526859')
      // Etched grid, shallow sockets and the light spilling from both ends.
      for(let i=1;i<24;i++){
        const y=i*H/24
        stroke(c,0,y,W,y,i%4?'#99d7ed09':'#a2dcff16',1)
        for(const x of [0,W])stroke(c,x,y,x+(x===0?1:-1)*(i%4?4:9)*k,y,'#87b6d76b',1)
      }
      for(let i=0;i<E.lines;i++){
        const x=X(i),lit=start===i+1,hint=hover===i+1
        c.fillStyle=i%2?'#66bfe605':'#00000009'
        c.fillRect(i*sx,0,sx,H)
        for(let j=1;j<24;j++)dot(c,x-sx*.5,H*j/24,j%4?.75:1.15,'#9ac8dd40')
        if(lit||hint){
          const beam=shade(c.createLinearGradient(x-sx/2,0,x+sx/2,0),['#2dffe000',lit?'#33f5d640':'#33f5d621','#2dffe000'])
          c.fillStyle=beam;c.fillRect(i*sx,0,sx,H)
        }
        const width=max(1.6,3.4*k)
        stroke(c,x,0,x,H,'#0009169e',width+3*k)
        const silver=lit?['#24cdbd','#8dffee','#28dfd2']:hint?['#5595aa','#bbfff8','#73bfc7']:['#456782','#9cbcd0','#436682']
        stroke(c,x,0,x,H,shade(c.createLinearGradient(x-width/2,0,x+width/2,0),silver),width)
        for(const y of [0,H]){
          const dir=y===0?1:-1
          glow(c,x,y,sx*.52,lit?'#37ffe38c':y===0?'#46c9f832':'#498bdf30')
          stroke(c,x,y,x,y+dir*k*8,lit?'#caffef':'#9dbdd0',6*k)
          stroke(c,x,y,x,y+dir*k*6,'#44708b',3*k)
        }
      }
      if(start){
        const x=X(start-1)
        c.fillStyle='#8dfff0';c.beginPath();c.moveTo(x-7*k,2);c.lineTo(x+7*k,2);c.lineTo(x,12*k);c.fill()
      }
    }
    ctx.drawImage(rails,0,0,W,H)
  }
  function pin(x,y,scale){
    const r=4.65*scale
    dot(ctx,x,y+1,r+1,'#07141e')
    dot(ctx,x,y,r,shade(ctx.createLinearGradient(x,y-r,x,y+r),['#fffad1','#ffc561','#92601c']))
    dot(ctx,x,y,r*.52,'#5e390e')
    dot(ctx,x,y-.3*k,r*.27,'#ffeeb1')
  }
  function bridge({gap,left,right},flash){
    const x=X(gap),y=Y(left),u=X(gap+1),v=Y(right)
    const d=hypot(u-x,v-y),h=2.5*k,dx=-(v-y)*h/d,dy=(u-x)*h/d
    const metal=shade(ctx.createLinearGradient(x-dx,y-dy,x+dx,y+dy),['#db8c34','#ffe59a','#fff2c4','#ffc15a','#ac661a'])
    stroke(ctx,x,y+2*k,u,v+2*k,'#010711aa',8*k)
    stroke(ctx,x,y,u,v,'#e9953f26',10*k)
    stroke(ctx,x,y,u,v,metal,5*k)
    pin(x,y,k);pin(u,v,k)
    if(flash>0){
      ctx.save();ctx.globalAlpha=flash
      stroke(ctx,x,y,u,v,'#fffbdb',4*k)
      glow(ctx,x,y,19*k,'#ffc64c');glow(ctx,u,v,19*k,'#ffc64c')
      ctx.restore()
    }
  }
  function needle(n,air,alpha,used=false){
    // The shadow and the needle converge at the sampled centre and angle.
    // Extra rotation vanishes smoothly as it touches the board.
    const a=n.angle+air*(n.y%1>.5?1:-1)*(PI+.6*(n.x%1))
    const z=air**.78,scale=E.length*.5*(1+z*.23)
    const x=X(n.x)+z*sx*sin(n.y*3),y=Y(n.y)-z*H*.32
    const dx=scale*cos(a)*sx,dy=scale*sin(a)*sy
    ctx.save()
    ctx.globalAlpha=alpha
    if(air>0)stroke(ctx,x-dx,y-dy+H*z*.32,x+dx,y+dy+H*z*.32,'#010b1666',3*k)
    stroke(ctx,x-dx,y-dy+1,x+dx,y+dy+1,'#07121d',3.5*k)
    stroke(ctx,x-dx,y-dy,x+dx,y+dy,used?'#ffd78c':'#bdcfdd',2.45*k)
    stroke(ctx,x-dx,y-dy-.55*k,x+dx,y+dy-.55*k,'#f1fcff',.8*k)
    dot(ctx,x-dx,y-dy,2.2*k,used?'#ffd579':'#c6e8fa')
    ctx.restore()
  }
  function tracer(route,fraction,finish){
    const distance=route.distance*clamp(fraction)
    const p=route.path
    let x=X(p[0].x),y=0,crossed=0
    ctx.beginPath();ctx.moveTo(x,y)
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],u=clamp((distance-a.distance)/(b.distance-a.distance))
      x=X(a.x+(b.x-a.x)*u);y=Y(a.y+(b.y-a.y)*u)
      ctx.lineTo(x,y)
      if(u<1)break
      if(b.id!==null)crossed++
    }
    for(const [color,width] of [['#021c29',10],['#16ffdc70',8],['#35ffdf',5.4],['#d7fff1',1.85]]){
      ctx.strokeStyle=color;ctx.lineWidth=k*width;ctx.stroke()
    }
    if(finish){
      glow(ctx,x,H,39*k,'#39fdddaf')
      ctx.fillStyle='#ccfff6';ctx.beginPath()
      ctx.moveTo(x,H-1);ctx.lineTo(x-8*k,H-14*k);ctx.lineTo(x+8*k,H-14*k);ctx.fill()
    }else{
      const r=10*k
      y=min(H-r,max(y,r))
      glow(ctx,x,y,32*k,'#62fae998')
      dot(ctx,x,y+1,r+1.6*k,'#ffd298')
      const bead=ctx.createRadialGradient(x-r*.33,y-r*.4,0,x,y,r)
      dot(ctx,x,y,r,shade(bead,['#fff9cd','#ff7760','#ff3c2c','#b62015','#681021']))
      dot(ctx,x-r*.32,y-r*.42,r*.24,'#fffbd9')
    }
    return crossed
  }
  function draw(state){
    const {board,route,start,hover,elapsed,mode,inspect,dropMs,runMs,reduced}=state
    background(start,mode==='select'?hover:0)
    const demo=mode==='select',finished=mode==='done'
    if(!board)return {landed:0,linked:0,crossed:0}
    const falling=elapsed<dropMs&&!demo&&!finished
    let landed=0,linked=0,crossed=0
    if(demo){
      ctx.save();ctx.globalAlpha=.78
      for(const b of board.bridges)bridge(b,0)
      ctx.restore()
    }else if(falling){
      const total=board.throws.length,flight=dropMs*.27,delay=(dropMs-flight)/(total-1)
      for(let i=0;i<total;i++){
        const t=(elapsed-i*delay)/flight
        if(t<0)break
        const shot=board.throws[i],ok=shot.bridge!==null
        if(t<1){
          if(!reduced)needle(shot,1-t*t,clamp(t*5))
          continue
        }
        landed++
        if(t<1.31&&!reduced)needle(shot,0,clamp((1.31-t)*3.2)*.74,ok)
        if(ok){
          linked++
          bridge(board.bridges[shot.bridge],reduced?0:clamp(1-(t-1)*4))
        }
      }
    }else{
      landed=board.throws.length;linked=board.bridges.length
      if(inspect&&finished)for(const n of board.throws)needle(n,0,n.bridge===null?.36:.78,n.bridge!==null)
      for(const b of board.bridges)bridge(b,0)
      if(route)crossed=tracer(route,finished?1:(elapsed-dropMs)/runMs,finished)
    }
    return {landed,linked,crossed}
  }
  resize()
  return {resize,draw}
}
