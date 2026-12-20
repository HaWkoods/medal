;(()=>{
  'use strict'
  const $=id=>document.getElementById(id)
  const canvas=$('part'),M=PrismMachine,kit=M.create(),state=M.initial(),audio=PrismAudio()
  const modes=Array.from(document.querySelectorAll('[data-mode]'))
  const routes=Array.from(document.querySelectorAll('[data-track]'))
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
  const pointers=new Map()
  const rad=Math.PI/180
  let render,raf=0,previous=null,lag=0,low=false,settle=0,gesture=false
  function message(text=''){
    $('error').textContent=text
    $('error').hidden=!text
  }
  function request(moving=false){
    if(moving){
      gesture=true
      clearTimeout(settle)
      settle=setTimeout(()=>{gesture=false;request()},160)
    }
    if(!raf&&!document.hidden&&render)raf=requestAnimationFrame(tick)
  }
  function range(el,current,lo,hi){
    el.min=lo;el.max=hi;el.value=current
    el.style.setProperty('--value',(100*(current-lo)/(hi-lo))+'%')
  }
  function updateHUD(){
    const {shot,t,duration,status,inside}=state
    const p=M.current(state),won=M.result(state)
    const label=inside?'内周':'外周'
    let text='発射待ち'
    if(won>=0)text=label+' '+String(won+1).padStart(2,'0')+' 番に入球'
    else if(status==='playing')text=label+'を走行中'
    else if(status==='paused')text='一時停止中'
    else if(status==='done')text='時間切れ'
    if($('status').textContent!==text)$('status').textContent=text
    $('velocity').textContent=(p.speed/1000).toFixed(2)
    $('elapsed').textContent=t.toFixed(2)+' s'
    $('length').textContent=shot?duration.toFixed(2)+' s':'—'
    range($('seek'),t,0,duration||1)
  }
  function sync(){
    const {mode,status,inside,shot}=state
    const playing=status==='playing',locked=playing||status==='paused'
    document.body.dataset.state=status
    document.body.dataset.mode=mode
    for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.mode===mode))
    for(const b of routes){
      b.setAttribute('aria-pressed',String((b.dataset.track==='inner')===inside))
      b.disabled=playing
    }
    const {low,high}=PrismRoll.track(inside)
    const initialSpeed=locked?shot.input.speed:state.speed
    range($('speed'),initialSpeed,low,high)
    $('power').firstChild.nodeValue=(initialSpeed/1000).toFixed(2)+' '
    $('speed').disabled=locked
    $('speed').setAttribute('aria-valuetext',(initialSpeed/1000).toFixed(2)+' m/s')
    $('action').disabled=!render
    $('action').classList.toggle('playing',playing)
    $('action').querySelector('span').textContent=
      ({ready:'1球発射',playing:'一時停止',paused:'再開',done:'次の球'})[status]
    $('review').hidden=status!=='done'||M.result(state)<0
    $('replay').disabled=!shot
    $('seek').disabled=!shot
    $('rate').value=state.rate
    $('scale').textContent=Math.round(state.zoom*100)+'%'
    $('plus').disabled=state.zoom>=2.7
    $('minus').disabled=state.zoom<=.65
    updateHUD()
  }
  function tick(now){
    raf=0
    if(!render||document.hidden)return
    const play=state.status==='playing'
    const dt=previous===null?0:Math.max(0,now-previous)
    if(play&&dt){
      const before=state.t
      M.seek(state,before+Math.min(.25,dt*.001)*state.rate,true)
      audio.update(state.shot,before,state.t,state.rate)
      if(state.status==='done'){audio.quiet();sync()}
      else updateHUD()
    }
    const moving=gesture||state.status==='playing'
    if(moving&&dt>0&&dt<600){
      lag=clamp(lag+(dt>37?1:-1),0,4)
      if(lag===4)low=true
    }
    previous=moving?now:null
    render(state,moving,low)
    if(state.status==='playing')request()
  }
  function refresh(){
    previous=null
    if(state.status!=='playing')audio.quiet()
    sync()
    request()
  }
  function action(){
    if(!render)return
    if(state.status==='playing')M.seek(state,state.t,false)
    else if(state.status==='paused')M.seek(state,state.t,true)
    else{
      try{
        M.launch(state,kit.surface())
        message()
      }catch(e){
        console.error(e)
        message('軌道を計算できませんでした。リセットして再度お試しください。')
        return
      }
    }
    refresh()
  }
  function boot(){
    try{
      render=DeckStudio.mount(canvas,kit)
      kit.surface()
      message()
      refresh()
    }catch(e){
      console.error(e)
      render=null
      sync()
      message('3D表示を開始できません。WebGL 2 を有効にした Chrome または Edge で開いてください。')
    }
  }
  function reset(){
    clearTimeout(settle)
    gesture=false;lag=0
    Object.assign(state,M.initial())
    message()
    refresh()
  }
  function zoom(value){
    state.zoom=clamp(value,.65,2.7)
    sync()
    request(true)
  }
  function orient(dx,dy){
    state.yaw-=dx
    state.tilt=clamp(state.tilt+dy,rad*12,rad*90)
    request(true)
  }
  for(const b of modes)b.onclick=()=>{
    M.camera(state,b.dataset.mode)
    sync();request()
  }
  for(const b of routes)b.onclick=()=>{
    if(state.status==='playing')return
    M.route(state,b.dataset.track==='inner')
    refresh()
  }
  $('speed').oninput=e=>{state.speed=+e.target.value;sync()}
  $('rate').onchange=e=>{state.rate=+e.target.value;previous=null}
  $('seek').oninput=e=>{
    const t=Number(e.target.value)
    M.seek(state,state.duration-t<.001?state.duration:t,false)
    audio.quiet()
    previous=null
    sync()
    request(true)
  }
  $('action').onclick=action
  $('review').onclick=()=>{audio.quiet();M.review(state);refresh()}
  $('replay').onclick=()=>{audio.quiet();M.replay(state);refresh()}
  $('sound').onclick=()=>{
    try{$('sound').setAttribute('aria-pressed',String(audio.toggle()))}
    catch{$('sound').disabled=true;$('sound').title='効果音を利用できません'}
  }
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
  }
  canvas.onpointermove=e=>{
    const a=pointers.get(e.pointerId)
    if(!a)return
    const gap=pointers.size===2?span():0
    const dx=e.clientX-a.x,dy=e.clientY-a.y
    a.x=e.clientX;a.y=e.clientY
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
      '+':()=>zoom(state.zoom+.1),'=':()=>zoom(state.zoom+.1),'-':()=>zoom(state.zoom-.1),
      Home:()=>{M.camera(state,state.mode);sync();request()}}
    if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
  }
  document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.target.matches('input,select,button'))return
    e.preventDefault()
    if(!e.repeat)action()
  })
  if(matchMedia('(pointer:coarse)').matches)$('hint').children[2].textContent='ピンチで拡大・縮小'
  function suspend(){
    if(state.status==='playing')M.seek(state,state.t,false)
    audio.quiet()
    cancelAnimationFrame(raf)
    previous=null;raf=0
    sync()
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    render=null
    suspend()
    message('描画を復旧しています…')
  })
  canvas.addEventListener('webglcontextrestored',boot)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)suspend()
    else request()
  })
  new ResizeObserver(()=>request()).observe(canvas)
  boot()
})()
