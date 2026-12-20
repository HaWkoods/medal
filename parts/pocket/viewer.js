;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const canvas=$('part')
  const rad=Math.PI/180
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
  const initial=()=>({count:innerWidth<650 && innerHeight>innerWidth?1:3,
    yaw:-12*rad,tilt:36*rad,angle:-46*rad,zoom:1,spin:0,turn:false,ball:false})
  const state=initial()
  const modes=Array.from(document.querySelectorAll('[data-count]'))
  const pointers=new Map()
  let render,raf=0,previous=0,settle=0,moving=false
  let lag=0,low=false
  function message(text=''){
    $('error').textContent=text
    $('error').hidden=!text
  }
  function boot(){
    try{
      render=PocketStudio.mount(canvas)
      message()
      request()
    }catch(e){
      console.error(e)
      message('3D表示を開始できません。WebGL 2 を有効にした Chrome または Edge で開いてください。')
    }
  }
  function request(interactive=false){
    if(interactive){
      moving=true
      clearTimeout(settle)
      settle=setTimeout(()=>{moving=false;request()},160)
    }
    if(!raf&&!document.hidden&&render)raf=requestAnimationFrame(tick)
  }
  function tick(t){
    raf=0
    if(!render||document.hidden)return
    if(state.turn){
      const dt=previous?Math.min(.075,(t-previous)*.001):0
      state.spin=(state.spin+dt*.37)%(Math.PI*2)
    }
    // Ignore first paints and long gaps between individual adjustments.
    // An idle frame always returns to the full mesh and resolution.
    const active=moving||state.turn
    const dt=t-previous
    if(previous&&active&&dt>0&&dt<500){
      lag=clamp(lag+(dt>39?1:-1),0,5)
      if(lag>=5)low=true
    }else lag=0
    previous=active?t:0
    render(state,active,low)
    if(state.turn)request()
  }
  function sync(){
    $('angle').value=Math.round(state.angle/rad)
    $('angle').style.setProperty('--value',((state.angle/rad+180)*100/360)+'%')
    $('degrees').textContent=String(Math.round(state.angle/rad)).replace('-','−')+'°'
    $('turn').setAttribute('aria-pressed',String(state.turn))
    $('turn').querySelector('span').textContent=state.turn?'回転停止':'自動回転'
    $('ball').setAttribute('aria-pressed',String(state.ball))
    $('scale').textContent=Math.round(state.zoom*100)+'%'
    $('plus').disabled=state.zoom>=2.4
    $('minus').disabled=state.zoom<=.65
    for(const b of modes)b.setAttribute('aria-pressed',String(+b.dataset.count===state.count))
  }
  function orient(dx,dy){
    state.yaw-=dx
    state.tilt=clamp(state.tilt+dy,rad*9,rad*90)
    request(true)
  }
  function zoom(value){
    state.zoom=clamp(value,.65,2.4)
    sync()
    request(true)
  }
  function reset(){
    Object.assign(state,initial(),{count:state.count})
    sync()
    request()
  }
  for(const b of modes)b.onclick=()=>{
    state.count=+b.dataset.count
    state.yaw=state.count===24?0:-12*rad
    state.tilt=state.count===24?46*rad:36*rad
    state.spin=0
    state.zoom=1
    sync()
    request()
  }
  $('turn').onclick=()=>{
    state.turn=!state.turn
    previous=0
    sync()
    request()
  }
  $('ball').onclick=()=>{state.ball=!state.ball;sync();request()}
  $('angle').oninput=e=>{state.angle=Number(e.target.value)*rad;sync();request(true)}
  $('reset').onclick=reset
  $('scale').onclick=()=>zoom(1)
  $('plus').onclick=()=>zoom(state.zoom+.15)
  $('minus').onclick=()=>zoom(state.zoom-.15)
  $('full').hidden=!document.fullscreenEnabled
  $('full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{$('full').hidden=true}
  }
  document.addEventListener('fullscreenchange',()=>{
    $('full').title=document.fullscreenElement?'全画面を終了':'全画面'
    $('full').setAttribute('aria-label',$('full').title)
    request()
  })
  function span(){
    const [a,b]=pointers.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  canvas.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if(state.turn){state.turn=false;sync();request()}
  }
  canvas.onpointermove=e=>{
    const a=pointers.get(e.pointerId)
    if(!a)return
    const gap=pointers.size===2?span():0
    const dx=e.clientX-a.x,dy=e.clientY-a.y
    a.x=e.clientX
    a.y=e.clientY
    if(gap)zoom(state.zoom*span()/gap)
    else orient(dx*5/canvas.clientWidth,dy*2.8/canvas.clientHeight)
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom(state.zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:1),-130,130)*.0015))
  },{passive:false})
  canvas.ondblclick=()=>zoom(1)
  canvas.onkeydown=e=>{
    const keys={ArrowLeft:()=>orient(-rad*7,0),ArrowRight:()=>orient(rad*7,0),
      ArrowDown:()=>orient(0,-rad*6),ArrowUp:()=>orient(0,rad*6),
      '+':()=>zoom(state.zoom+.1),'=':()=>zoom(state.zoom+.1),'-':()=>zoom(state.zoom-.1),Home:reset}
    if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
  }
  const touch=matchMedia('(pointer:coarse)')
  if(touch.matches)$('hint').lastElementChild.textContent='ピンチで拡大・縮小'
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    render=null
    message('描画を復旧しています…')
  })
  canvas.addEventListener('webglcontextrestored',boot)
  document.addEventListener('visibilitychange',()=>{
    previous=0
    if(document.hidden){cancelAnimationFrame(raf);raf=0}
    else request()
  })
  new ResizeObserver(()=>request()).observe(canvas)
  sync()
  boot()
})()
