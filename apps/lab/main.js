import {bindDrop} from './input.js'
import {stats} from './metrics.js'
import {enable,clink,playDeck} from './sound.js'
import {STEP,isTier} from './physics.js'

const $=id=>document.getElementById(id)
const canvas=$('view')
let closeView=false,wheel=false,scene,worker,frame,epoch=0,ready=false,halt=false,inspect=false,sound=false,failed=false
let mark=0,lastTime=0,lastTick=0,samples=[],intervals=[],bench=null,result=null,engine
let dirty=true,painted,lastPaint=0
let spin=!matchMedia('(prefers-reduced-motion: reduce)').matches
const message=s=>{$('status').textContent=s}
const send=(kind,payload={})=>worker?.postMessage({kind,epoch,...payload})
const stopped=()=>halt||inspect||document.hidden
const preset=()=>Number($('preset').value)
function controls(){
  const locked=!!bench||!ready||failed
  for(const name of ['pause','drop','aim','left','right','reset','preset','quality','inspect','board','center','wheel','lip'])
    $(name).disabled=locked
  for(const name of ['drop','aim','left','right'])$(name).disabled=locked||inspect||halt
  const ended=wheel&&(frame?.pocket||frame?.timeout)
  if(wheel&&frame?.inserted){
    for(const name of ['aim','left','right'])$(name).disabled=true
    $('drop').disabled=locked||!ended
  }
  $('pause').disabled=locked||inspect||!!ended
  $('wheel').setAttribute('aria-pressed',String(wheel))
  $('lip').hidden=wheel||inspect
  $('lip').setAttribute('aria-pressed',String(closeView))
  $('lip').textContent=closeView?'全体を表示':'手前を拡大'
  $('tiers').hidden=!isTier(preset())
  $('deck-options').hidden=wheel
  $('wheel-state').hidden=!wheel
  $('settings').textContent=wheel?'ボール抽選':'盤面設定'
  $('aim-label').textContent=wheel?'投出方向':'投入位置'
  $('drop').textContent=wheel?(ended?'もう一度':frame?.inserted?'抽選中':'ボール投下'):'1枚投入'
  $('bench').hidden=$('help').hidden=wheel
  $('report').hidden=wheel||!result
  $('pause').textContent=halt?'再開':'一時停止'
  $('bench').disabled=!ready||failed||inspect
  $('bench').textContent=bench?'計測を中止':'10秒間 計測する'
  $('board').setAttribute('aria-pressed',String(!inspect&&!wheel))
  $('inspect').setAttribute('aria-pressed',String(inspect))
  $('hint').textContent=inspect?'直径 25 mm　厚さ 2.4 mm　質量 8 g':'ドラッグで回転・ホイールで拡大'
}
function fail(error){
  if(failed)return
  console.error(error)
  failed=true
  worker?.terminate()
  $('loading').hidden=false
  $('loading').textContent=error
  controls()
}
function clearWindow(){
  samples=[];intervals=[];lastTick=0
  mark=performance.now();lastTime=frame?.time??0
  for(const name of ['fps','cost','ratio'])$(name).textContent='–'
}
function reset(){
  stopHold()
  epoch++
  frame=null
  halt=false;ready=false
  message('')
  clearWindow()
  controls()
  send('reset',{count:preset(),wheel,paused:stopped()})
}
function pause(){
  clearWindow()
  send('pause',{value:stopped()})
  controls()
}
function mode(kind){
  stopHold()
  dirty=true
  const wasWheel=wheel
  wheel=kind==='wheel'
  inspect=kind==='inspect'
  closeView=false
  scene.mode(kind)
  if(wasWheel!==wheel){
    epoch++;ready=false;frame=null;halt=false
    clearWindow();message('')
    $('pocket').textContent='投下待ち'
    controls()
    send('reset',{count:preset(),wheel,resume:!wheel,paused:stopped()})
    return
  }
  spin=!matchMedia('(prefers-reduced-motion: reduce)').matches
  pause()
}
function input(x){
  if($('aim').disabled)return
  dirty=true;$('aim').value=String(x)
}
function drop(repeating=false){
  if(wheel&&(frame?.pocket||frame?.timeout)){
    $('pocket').textContent='投下待ち'
    reset()
    return
  }
  if(!ready||stopped()||bench||wheel&&frame?.inserted)return
  message('')
  send('drop',{x:Number($('aim').value),repeating})
}
function stopBench(note){
  bench=null
  $('help').textContent='選択中の初期枚数から再開し、操作なしで計測します。'
  message(note)
  controls()
}
function complete(t){
  const elapsed=(t-bench.start)/1000
  const ratio=(frame.time-bench.time)/elapsed
  const render=stats(bench.frames),physics=stats(bench.samples)
  const settings={drawCalls:scene.calls(),width:canvas.width,height:canvas.height,quality:$('quality').value}
  result={version:'0.5.0',engine,measuredAt:new Date().toISOString(),initial:preset(),
    seconds:elapsed,simulatedSeconds:frame.time-bench.time,stepSeconds:STEP,realTimeRatio:ratio,
    framesPerSecond:bench.frames.length/elapsed,frameMs:render,physicsStepMs:physics,
    remaining:frame.count,inserted:frame.inserted,fallen:frame.fallen,...settings,
    browser:navigator.userAgent,logicalCores:navigator.hardwareConcurrency}
  $('report').hidden=false
  $('result').textContent=preset()+'枚 ／ '+result.framesPerSecond.toFixed(1)+' fps ／ 実時間比 '+ratio.toFixed(2)+'倍 ／ 描画 p95 '+(render?.p95??'–')+' ms ／ 物理 p95 '+(physics?.p95??'–')+' ms'
  stopBench('計測が完了しました。')
}
function animate(t){
  if(failed)return
  if(frame && !document.hidden){
    if(!dirty && (stopped() ? !(inspect&&spin&&t-lastPaint>32) : painted===frame)){
      requestAnimationFrame(animate)
      return
    }
    const delta=lastTick?t-lastTick:0
    if(lastTick && !stopped()) intervals.push(delta)
    lastTick=t
    dirty=false;painted=frame;lastPaint=t
    scene.moving?.(!stopped())
    scene.update(frame,Number($('aim').value))
    scene.render(spin?Math.min(delta/1000,.05):0)
    if(bench){
      if(!bench.start){
        bench.start=t;bench.time=frame.time;bench.samples=[]
      }else{
        bench.frames.push(delta)
        $('help').textContent='計測中　残り '+Math.max(0,Math.ceil(10-(t-bench.start)/1000))+' 秒'
        if(t-bench.start>=10000)complete(t)
      }
    }
    if(!stopped() && t-mark>=750){
      $('fps').textContent=(intervals.length*1000/(t-mark)).toFixed(1)+' fps'
      $('ratio').textContent=((frame.time-lastTime)*1000/(t-mark)).toFixed(2)+' 倍'
      $('cost').textContent=samples.length?stats(samples).median.toFixed(2)+' ms':'–'
      samples=[];intervals=[];mark=t;lastTime=frame.time
    }
  }
  requestAnimationFrame(animate)
}
function receive({data}){
  if(data.type==='ready'){engine=data.version;reset();return}
  if(data.type==='error')return fail(data.message+'。初期化するにはページを再読み込みしてください。')
  if(data.epoch!==epoch)return
  if(data.type==='blocked')return message('盤面上限の1,100枚に達しています。')
  if(data.type!=='frame')return
  $('pending').hidden=!data.waiting
  $('waiting').textContent=String(data.waiting??0)
  const fallen=frame?Math.max(0,data.fallen-frame.fallen):0
  const wheelChanged=wheel&&(!frame||data.inserted!==frame.inserted||data.pocket!==frame.pocket||data.timeout!==frame.timeout)
  frame=data
  dirty=true
  if(wheelChanged){
    $('pocket').textContent=data.pocket?'入賞　'+data.pocket+' 番':data.timeout?'時間切れ':data.inserted?'抽選中':'投下待ち'
    if(data.pocket||data.timeout){halt=true;send('pause',{value:true})}
    controls()
  }
  if(!ready){
    ready=true
    $('loading').hidden=true
    controls()
    clearWindow()
  }
  if(!stopped()){
    if(sound && !bench){
      if(!wheel)playDeck(data,fallen)
      else if(fallen||data.peak>3)clink(fallen?32:data.peak,!!fallen)
    }
    samples.push(...data.samples)
    if(bench?.start)bench.samples.push(...data.samples)
  }
  for(const name of ['count','inserted','fallen','transferred','lost']){
    const txt=String(data[name]??0)
    if($(name).textContent!==txt)$(name).textContent=txt
  }
}
$('aim').oninput=()=>{dirty=true}
$('board').onclick=()=>mode('board')
$('inspect').onclick=()=>mode('inspect')
$('wheel').onclick=()=>mode('wheel')
$('pause').onclick=()=>{stopHold();halt=!halt;pause()}
$('preset').onchange=$('reset').onclick=()=>{if(inspect)mode('board');reset()}
const stopHold=bindDrop($('drop'),drop,()=>!wheel&&!stopped()&&!bench)
$('left').onclick=()=>input(Number($('aim').value)-.45)
$('right').onclick=()=>input(Number($('aim').value)+.45)
$('quality').onchange=()=>{localStorage.lunaQuality=$('quality').value;scene.quality($('quality').value!=='fine',$('quality').value==='fast');clearWindow()}
function camera(focus){
  dirty=true
  closeView=focus
  scene.resetView(focus)
  controls()
}
$('lip').onclick=()=>camera(!closeView)
$('center').onclick=()=>{camera(false);spin=!matchMedia('(prefers-reduced-motion: reduce)').matches}
$('sound').onclick=()=>{
  try{
    enable(!sound);sound=!sound
    $('sound').textContent=sound?'音 ON':'音 OFF'
    $('sound').setAttribute('aria-pressed',String(sound))
    if(sound)wheel?clink(20):playDeck({peak:26,knock:0,slide:0},0)
  }catch{message('この端末では効果音を再生できません。')}
}
if(!document.fullscreenEnabled)$('full').hidden=true
$('full').onclick=async()=>{
  try {
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{message('この画面では全画面表示を使用できません。')}
}
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'元に戻す':'全画面'})
$('bench').onclick=()=>{
  if(bench)return stopBench('計測を中止しました。')
  result=null;$('report').hidden=true
  bench={start:0,samples:[],frames:[]}
  camera(false)
  reset()
}
$('save').onclick=()=>{
  if(!result)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}))
  a.download='luna-pier-'+result.initial+'-'+Date.now()+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
let drag
canvas.onpointerdown=e=>{
  if(!ready||bench)return
  canvas.setPointerCapture(e.pointerId)
  drag=[e.clientX,e.clientY];spin=false
}
canvas.onpointermove=e=>{
  if(!drag||bench)return
  dirty=true;scene.orbit(e.clientX-drag[0],e.clientY-drag[1])
  drag=[e.clientX,e.clientY]
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onwheel=e=>{
  if(!ready||bench)return
  e.preventDefault()
  dirty=true;scene.zoom(e.deltaY>0?.91:1.1)
}
canvas.onkeydown=e=>{
  if(!ready||bench)return
  dirty=true
  if(e.key.startsWith('Arrow')){
    e.preventDefault();spin=false
    dirty=true;scene.orbit(e.key==='ArrowLeft'?-24:e.key==='ArrowRight'?24:0,e.key==='ArrowUp'?-24:e.key==='ArrowDown'?24:0)
  }else if(e.key==='+'||e.key==='-')scene.zoom(e.key==='+'?1.12:.89)
  else if(e.key===' '&&!e.repeat){e.preventDefault();drop()}
}
document.addEventListener('visibilitychange',()=>{
  if(bench&&document.hidden)stopBench('画面が非表示になったため、計測を中止しました。')
  if(frame)pause()
})
addEventListener('resize',()=>{if(bench)stopBench('画面サイズが変わったため、計測を中止しました。')})
canvas.addEventListener('webglcontextlost',()=>fail('3D描画が中断されました。ページを再読み込みしてください。'))
async function boot(){
  controls()
  try {
    const {display}=await import('./render.js')
    if(!canvas.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'high-performance'}))
      return fail('WebGL 2 が使えるブラウザとグラフィック設定で開いてください。')
    scene=display(canvas,()=>{dirty=true})
    if(['fine','low','fast'].includes(localStorage.lunaQuality))$('quality').value=localStorage.lunaQuality
    scene.quality($('quality').value!=='fine',$('quality').value==='fast')
    worker=new Worker('./worker.js',{type:'module'})
    worker.onmessage=receive
    worker.onerror=()=>fail('物理エンジンを読み込めません。npm run setup:lab を実行して再読み込みしてください。')
    requestAnimationFrame(animate)
  } catch(err){
    console.error(err)
    fail('3D画面を開始できません。\n初回はプロジェクトのフォルダで npm run setup:lab を実行し、再読み込みしてください。')
  }
}
boot()
