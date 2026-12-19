import {initialBoard} from './physics.js'
import {enable,playDeck} from './sound.js'

const $=id=>document.getElementById(id)
const canvas=$('view'),aim=$('aim'),pendingKey='luna-turn'
const channel='BroadcastChannel' in window?new BroadcastChannel('medal'):null
const message=text=>{$('status').textContent=text}
let state,scene,frame,raf,film,drag,sound=false,busy=false,refreshNeeded=false,failed=false

function readFrame(wire){
  if(!wire)return initialBoard(90)
  const bytes=Uint8Array.from(atob(wire.poses),c=>c.charCodeAt(0))
  return {...wire,poses:new Float32Array(bytes.buffer)}
}
function controls(){
  const locked=failed||busy||!state||!!film||!!sessionStorage[pendingKey]
  $('drop').disabled=locked||state.active||state.balance<1
  $('drop').textContent=film?'再生中':busy&&sessionStorage[pendingKey]?'計算中…':'1枚投入'
  for(const id of ['left','right','aim'])$(id).disabled=locked
  $('replay').hidden=!film
  $('pause').textContent=film?.paused?'再開':'一時停止'
}
function result(transfer,side,prize){
  $('transferred').textContent=transfer
  $('lost').textContent=side
  $('fallen').textContent=prize
}
function show(next){
  frame=next
  $('count').textContent=frame.count
  invalidate()
}
// No timer or animation loop runs between turns.
function invalidate(){
  if(!raf&&!failed)raf=requestAnimationFrame(draw)
}
function draw(t){
  raf=0
  if(!scene||!frame||failed)return
  if(film&&!film.paused){
    film.start??=t
    film.elapsed=t-film.start
    const i=Math.floor(film.elapsed/25)
    const {frames,before}=film
    if(i>=frames.length)return finish()
    if(i!==film.index){
      const next=readFrame(frames[i])
      if(sound)playDeck(next,next.fallen-frame.fallen)
      frame=next
      $('count').textContent=frame.count
      if(film.index<frames.length/2&&i>=frames.length/2)message('押し板が前進し、下段のメダルを押しています。')
      film.index=i
      result(frame.transferred-before.transferred,frame.lost-before.lost,frame.fallen-before.fallen)
    }else if(!film.repaint)return invalidate()
    film.repaint=false
    invalidate()
  }
  scene.update(frame,Number(aim.value)/20)
  scene.render(0)
}
function repaint(){
  if(film)film.repaint=true
  invalidate()
}
function finish(){
  const {receipt}=film
  film=null
  show(readFrame(state.frame))
  result(receipt.transfer,receipt.side,receipt.prize)
  $('balance').textContent=state.balance.toLocaleString('ja-JP')
  const delta=receipt.prize-1
  message('投入 1枚 ／ 払出 '+receipt.prize+'枚 ／ 差引 '+(delta>0?'+':'')+delta+'枚'+
    (state.balance===0?'　バンクで無料補充できます。':''))
  controls()
  if(refreshNeeded)void sync()
}
$('skip').onclick=finish
$('pause').onclick=()=>{
  if(!film)return
  film.paused=!film.paused
  if(!film.paused)film.start=performance.now()-film.elapsed
  controls()
  repaint()
}
async function post(op,body={}){
  const response=await fetch('/api/luna/'+op,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(35000)})
  const data=await response.json()
  if(!response.ok)throw Object.assign(new Error(data.error),{code:response.status})
  return data
}
function restore(next,note){
  const changed=!state||state.round!==next.round
  const updated=changed||state.version!==next.version
  state=next
  if(changed){
    show(readFrame(state.frame))
    result('–','–','–')
  }
  $('loading').hidden=true
  $('balance').textContent=state.balance.toLocaleString('ja-JP')
  if(state.active)message('広場で進行中のゲームを終えると投入できます。')
  else if(!state.balance)message('バンクで無料補充できます。')
  else if(note)message(note)
  else if(updated)message(state.frame?'保存した盤面から再開します。':'投入位置を選んでください。')
}
async function sync(drop=false){
  if(!scene||failed)return
  if(busy||film){refreshNeeded=true;return}
  busy=true;refreshNeeded=false
  try{
    if(drop&&!sessionStorage[pendingKey]){
      sessionStorage[pendingKey]=JSON.stringify({id:crypto.randomUUID(),lane:Number(aim.value),version:state.version,rules:1})
    }
    const pending=JSON.parse(sessionStorage[pendingKey]||'null')
    controls()
    const messageOnRetry=$('retry').hidden?'':'接続を確認しました。'
    $('retry').hidden=true
    let note=messageOnRetry
    if(pending){
      message('押し出しを計算しています…')
      try{
        const {receipt,state:next,frames}=await post('play',pending)
        sessionStorage.removeItem(pendingKey)
        channel?.postMessage('updated')
        if(!frames.length||!state){
          restore(next,'処理済みの投入を確認しました。')
          if(receipt.round===next.round)result(receipt.transfer,receipt.side,receipt.prize)
        }else{
          film={receipt,frames,before:frame,index:-1,elapsed:0,paused:false}
          state=next
          result(0,0,0)
          $('balance').textContent='…'
          message('上段が後退しています。')
          if(localStorage.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches)finish()
          else invalidate()
        }
        return
      }catch(err){
        if(![400,401,409].includes(err.code)||err.message==='working')throw err
        sessionStorage.removeItem(pendingKey)
        note=err.message==='stale'?'別の画面で更新されたため、最新の盤面を表示しました。':'投入できませんでした。口座を確認してください。'
      }
    }
    const open=()=>post('state')
    restore(await (navigator.locks?navigator.locks.request('medal-session',open):open()),note)
  }catch(err){
    $('retry').hidden=false
    if(!frame)$('loading').textContent='盤面の読み込みを再試行してください。'
    message(err.message==='working'?'計算中です。少し待って再確認してください。':
      '接続または計算の結果を確認できません。「再確認する」で同じ操作を確認します。')
  }finally{
    busy=false
    controls()
    if(refreshNeeded&&!film)void sync()
  }
}
$('retry').onclick=()=>sync()
$('drop').onclick=()=>sync(true)
$('left').onclick=()=>{aim.stepDown(9);repaint()}
$('right').onclick=()=>{aim.stepUp(9);repaint()}
aim.oninput=repaint
function camera(focus){
  scene.resetView(focus)
  $('lip').textContent=focus?'全体を表示':'手前を拡大'
  $('lip').setAttribute('aria-pressed',String(focus))
  repaint()
}
$('center').onclick=()=>camera(false)
$('lip').onclick=()=>camera($('lip').getAttribute('aria-pressed')==='false')
$('quality').onchange=()=>{scene?.quality($('quality').value==='low');repaint()}
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId)
  drag=[e.clientX,e.clientY]
}
canvas.onpointermove=e=>{
  if(!drag)return
  scene.orbit(e.clientX-drag[0],e.clientY-drag[1])
  drag=[e.clientX,e.clientY];repaint()
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onwheel=e=>{
  e.preventDefault()
  scene.zoom(e.deltaY>0?.91:1.1);repaint()
}
canvas.onkeydown=e=>{
  if(e.key.startsWith('Arrow')){
    e.preventDefault()
    scene.orbit(e.key==='ArrowLeft'?-24:e.key==='ArrowRight'?24:0,e.key==='ArrowUp'?-24:e.key==='ArrowDown'?24:0)
  }else if(e.key==='+'||e.key==='-')scene.zoom(e.key==='+'?1.12:.89)
  repaint()
}
$('sound').onclick=()=>{
  try{
    enable(!sound);sound=!sound
    $('sound').textContent=sound?'音 ON':'音 OFF'
    $('sound').setAttribute('aria-pressed',String(sound))
    if(sound)playDeck({peak:26},0)
  }catch{message('この端末では効果音を再生できません。')}
}
$('full').hidden=!document.fullscreenEnabled
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{message('全画面にできませんでした。')}
}
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'元に戻す':'全画面'})
function fail(){
  failed=true
  controls()
  $('loading').hidden=false
  $('loading').textContent='3D表示を開始できません。WebGL 2 と初回セットアップを確認し、再読み込みしてください。'
}
canvas.addEventListener('webglcontextlost',fail)
if(channel)channel.onmessage=()=>sync()
addEventListener('focus',()=>sync())
addEventListener('pageshow',e=>{if(e.persisted)void sync()})
async function boot(){
  try{
    const {display}=await import('./render.js')
    scene=display(canvas,repaint)
    scene.quality($('quality').value==='low')
    await sync()
  }catch(err){console.error(err);fail()}
}
boot()
