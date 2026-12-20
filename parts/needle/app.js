;(()=>{
  'use strict'
  const E=NeedleDrop,$=id=>document.getElementById(id)
  const canvas=$('board'),painter=NeedlePainter(canvas)
  // An illustrative, hand-drawn arrangement. Never used in a draw.
  const sample={bridges:[
    [0,.34,.51],[0,.71,.64],[1,.32,.43],[2,.56,.4],[2,.75,.66],
    [3,.31,.54],[4,.34,.43],[4,.7,.61],[5,.29,.49],[5,.74,.65],
    [6,.33,.4],[7,.69,.59],[7,.29,.34],[8,.49,.37],[8,.77,.66],
    [9,.53,.45],[10,.30,.54],[10,.66,.75],[11,.38,.33],[12,.65,.7],
    [12,.45,.36],[13,.56,.44],[14,.29,.43],[14,.74,.63],[15,.31,.54],
    [16,.67,.75],[16,.30,.35],[17,.53,.46]
  ].map(([gap,left,right])=>({gap,left,right}))}
  const state={mode:'select',board:sample,start:0,hover:0,route:null,count:180,inspect:false,
    elapsed:0,dropMs:0,runMs:0,paused:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches}
  const entries=[],pads=[]
  const num=n=>n?String(n).padStart(2,'0'):'–'
  const running=()=>state.mode==='fall'||state.mode==='trace'
  const text=(node,value)=>{if(node.textContent!==String(value))node.textContent=String(value)}
  const showPressed=(node,on)=>node.setAttribute('aria-pressed',String(on))
  let handle=0,last=null,sound=null,audible=false,lastSteps=0,lastToss=0
  function ping(freq,duration=.09,level=.035){
    if(!audible||!sound||sound.state!=='running')return
    const osc=sound.createOscillator(),gain=sound.createGain(),t=sound.currentTime
    osc.frequency.value=freq
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(level,t+.005)
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
    osc.connect(gain);gain.connect(sound.destination)
    osc.start(t);osc.stop(t+duration+.01)
  }
  $('audio').onclick=()=>{
    audible=!audible
    if(audible){
      try{
        sound??=new AudioContext()
        sound.resume().then(()=>ping(659)).catch(mute)
      }catch{mute()}
    }
    showPressed($('audio'),audible)
  }
  function mute(){audible=false;showPressed($('audio'),false)}
  function setButton(id,symbol,label){
    const b=$(id)
    b.querySelector('use').setAttribute('href','#ic-'+symbol)
    text(b.querySelector('span'),label)
  }
  function controls(){
    const {mode,start,route,paused,count}=state
    const active=running(),done=mode==='done'
    document.body.dataset.mode=mode
    document.body.dataset.ready=mode==='select'&&start?'yes':'no'
    const stage=paused?'一時停止':active?(mode==='fall'?'投下中':'追跡中'):done?'抽選結果':start?'選択中':state.board?'見本':'待機中'
    const guide=paused?'再開すると続きから進みます':mode==='fall'?'針を投げています':mode==='trace'?'中心から外周へ進んでいます':
      done?route.exit+'番に到着　橋を'+route.steps+'回通過':start?start+'番からスタートします':'出発する方向を選んでください'
    text($('stage'),stage);text($('guide'),guide)
    text($('inlet'),num(start));text($('outlet'),done?num(route.exit):'–')
    $('choose').disabled=active
    $('choose').setAttribute('aria-label',start?'入口 '+start+'番を変更':'入口を選ぶ')
    $('inspect').hidden=!done
    showPressed($('inspect'),state.inspect)
    $('secondary').hidden=mode==='select'
    for(const b of $('counts').children){
      b.disabled=active
      showPressed(b,Number(b.dataset.n)===count)
    }
    for(let i=0;i<E.lines;i++){
      entries[i].disabled=active
      showPressed(entries[i],start===i+1);showPressed(pads[i],start===i+1)
      entries[i].classList.toggle('won',done&&route.exit===i+1)
    }
    if(active){
      setButton('secondary','next','結果へ')
      if(paused)setButton('action','play','再開')
      else setButton('action','pause','一時停止')
    }else if(done){
      setButton('secondary','replay','再生')
      setButton('action','arrow','次の抽選')
    }else if(start)setButton('action','toss','針を投げる')
    else setButton('action','list','入口を選ぶ')
    const stops=done?route.path.filter(p=>p.id!==null).map(p=>p.rail+1):[]
    canvas.setAttribute('aria-label',done?'入口'+start+'番。'+(stops.length?'通過順 '+stops.join('、')+'。':'直進。')+'出口'+route.exit+'番。':
      mode==='select'&&!start&&state.board?'中心から伸びる18本の線と針の配置見本':guide)
  }
  function paint(tones=false){
    const {landed,linked,crossed}=painter.draw(state)
    text($('landed'),landed);text($('linked'),state.mode==='select'?'–':linked)
    if(!tones||state.reduced)return
    if(state.mode==='fall'&&linked>lastToss){
      if(landed%4===0)ping(880+110*(linked%3),.042,.014)
      lastToss=linked
    }
    if(crossed>lastSteps){
      ping([523,659,784,880,1046][lastSteps%5],.18)
      lastSteps=crossed
    }
  }
  function stopClock(){
    if(handle)cancelAnimationFrame(handle)
    last=null;handle=0
  }
  function finish(){
    stopClock()
    state.route??=E.follow(state.board,state.start)
    state.mode='done';state.paused=false
    controls();paint()
    ping(523,.42,.029);ping(784,.36,.022);ping(1046,.3,.016)
  }
  function frame(t){
    handle=0
    if(!running()||state.paused)return
    state.elapsed+=last===null?0:Math.max(0,Math.min(t-last,100))
    last=t
    if(state.elapsed>=state.dropMs&&state.mode==='fall'){
      state.mode='trace'
      state.route??=E.follow(state.board,state.start)
      state.runMs=state.reduced?260:Math.min(8200,2100+(state.route.distance-(E.rim-E.hub))*2300)
      controls()
    }
    if(state.mode==='trace'&&state.elapsed>=state.dropMs+state.runMs){finish();return}
    paint(true);handle=requestAnimationFrame(frame)
  }
  function pause(on){
    if(!running()||state.paused===on)return
    stopClock()
    state.paused=on
    controls()
    if(!on)handle=requestAnimationFrame(frame)
  }
  function begin(replay){
    if(running()||!state.start)return
    if(!replay){
      try{
        const values=new Uint32Array(state.count*3)
        crypto.getRandomValues(values)
        let i=0
        state.board=E.toss(state.count,()=>values[i++]/4294967296)
      }catch{
        text($('guide'),'乱数を取得できません。ブラウザをご確認ください。')
        return
      }
      state.route=null
    }
    stopClock()
    Object.assign(state,{mode:'fall',elapsed:0,dropMs:state.reduced?220:1460+state.count*7.2,
      paused:false,hover:0,inspect:false,runMs:0})
    lastSteps=lastToss=0
    controls();paint();ping(440,.13)
    handle=requestAnimationFrame(frame)
  }
  function choose(n){
    if(running())return
    Object.assign(state,{start:n,route:null,board:null,elapsed:0,mode:'select',inspect:false,hover:0})
    controls();paint()
    if(n)ping(320+20*n)
  }
  function picker(){
    if(running())return
    $('chooser').showModal()
    pads[Math.max(0,state.start-1)].focus()
  }
  function newKey(i,holder){
    const b=document.createElement('button')
    b.textContent=String(i)
    b.setAttribute('aria-label','入口 '+i+'番')
    b.onclick=()=>{
      if($('chooser').open)$('chooser').close()
      choose(i)
    }
    $(holder).append(b)
    return b
  }
  for(let i=1;i<=E.lines;i++){
    entries.push(newKey(i,'entries'));pads.push(newKey(i,'pads'))
  }
  for(const b of $('counts').children)b.onclick=()=>{
    if(running())return
    state.count=Number(b.dataset.n)
    if(state.mode==='done')choose(state.start)
    else controls()
  }
  $('choose').onclick=picker
  $('action').onclick=()=>{
    if(running())pause(!state.paused)
    else if(state.mode==='done')choose(0)
    else if(!state.start)picker()
    else begin(false)
  }
  $('secondary').onclick=()=>{
    if(running())finish()
    else if(state.mode==='done')begin(true)
  }
  $('inspect').onclick=()=>{
    if(state.mode!=='done')return
    state.inspect=!state.inspect
    showPressed($('inspect'),state.inspect);paint()
  }
  $('help').onclick=()=>{pause(true);$('rules').showModal()}
  for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
  const full=$('screen')
  full.hidden=!document.fullscreenEnabled
  full.onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{full.hidden=true}
  }
  document.addEventListener('fullscreenchange',()=>{
    full.title=document.fullscreenElement?'全画面を解除':'全画面'
    full.setAttribute('aria-label',full.title)
  })
  function lane(e){
    const r=canvas.getBoundingClientRect()
    return E.pick(2*(e.clientX-r.left)/r.width-1,2*(e.clientY-r.top)/r.height-1)
  }
  canvas.onclick=e=>{
    if(state.mode!=='select')return
    const n=lane(e)
    if(n)choose(n)
  }
  function highlight(n){
    if(state.mode==='select'&&n!==state.hover){state.hover=n;paint()}
  }
  canvas.onpointermove=e=>{if(e.pointerType!=='touch')highlight(lane(e))}
  canvas.onpointerleave=()=>highlight(0)
  for(const [i,b] of entries.entries()){
    b.onpointerenter=()=>highlight(i+1);b.onpointerleave=()=>highlight(0)
  }
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.repeat||$('rules').open||$('chooser').open)return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      if(running())return
      e.preventDefault()
      const sign=e.key==='ArrowLeft'?-1:1
      choose(state.start?(state.start-1+sign+E.lines)%E.lines+1:sign<0?E.lines:1)
      const key=entries[state.start-1]
      if(key.offsetWidth)key.focus({preventScroll:true})
    }else if(e.code==='Space'&&(e.target===document.body||entries.includes(e.target))){
      e.preventDefault()
      if(entries.includes(e.target)&&entries[state.start-1]!==e.target)e.target.click()
      else $('action').click()
    }
  })
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)})
  new ResizeObserver(()=>{painter.resize();paint()}).observe($('field'))
  controls();paint()
})()
