;(()=>{
  'use strict'
  const E=NeedleDrop,$=id=>document.getElementById(id)
  const canvas=$('board'),painter=NeedlePainter(canvas)
  // Example throws with a visible skip. Discarded on the first selection.
  const sample=E.settle([
    [3.385,0.3652,0.2409],[3.6295,0.7518,0.2639],
    [0.6976,0.736,-0.7784],[4.3985,0.4956,-1.3888],
    [1.6439,0.4046,0.6844],[6.0906,0.5069,-0.6525],
    [2.9426,0.3843,1.2332],[5.831,0.3177,-0.5013],
    [1.0716,0.6841,-0.8879],[2.4151,0.6513,-0.4751],
    [5.2451,0.7549,-0.5985],[3.0896,0.7605,0.1175],
    [5.0449,0.484,-1.2664],[2.1173,0.676,1.4701],
    [0.132,0.6409,-0.4352],[2.7873,0.5469,0.2874],
    [4.9595,0.293,-0.8511],[1.6529,0.6657,0.0291],
    [0.6001,0.7096,0.2633],[3.849,0.6987,0.159],
  ].map(([theta,radius,angle])=>({theta,radius,angle})))
  const state={mode:'select',board:sample,start:0,hover:0,route:null,count:180,inspect:false,
    elapsed:0,dropMs:0,runMs:0,paused:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches}
  const entries=[],pads=[]
  const num=n=>n?String(n).padStart(2,'0'):'–'
  const tracing='らせんに沿って進んでいます'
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
    const guide=paused?'再開すると続きから進みます':mode==='fall'?'針を投げています':mode==='trace'?tracing:
      done?route.exit+'番に到着　'+(route.skipped?'計'+route.skipped+'本越え':'橋を'+route.steps+'回通過'):start?start+'番からスタートします':'出発する方向を選んでください'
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
    const stops=done?route.path.filter(p=>p.id!==null).map(p=>(p.rail+1)+'番'+(p.skip?'（'+p.skip+'本越え）':'')):[]
    canvas.setAttribute('aria-label',done?'入口'+start+'番。'+(stops.length?'通過順 '+stops.join('、')+'。':'直進。')+'出口'+route.exit+'番。':
      mode==='select'&&!start&&state.board?'18本のらせんと針の配置見本':guide)
  }
  function paint(tones=false){
    const {landed,linked,crossed,jump}=painter.draw(state)
    if(state.mode==='trace'&&!state.paused&&!state.reduced){
      text($('stage'),jump?'飛び越し':'追跡中')
      text($('guide'),jump?jump.from+'番→'+jump.to+'番　'+jump.skip+'本越え':tracing)
    }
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
      state.runMs=state.reduced?260:Math.min(8200,Math.max(2200,state.route.distance*2180))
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
