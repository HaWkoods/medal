import {initialBoard,TIER,CAP} from './physics.js'
import {enable,playDeck} from './sound.js'
import {bindDrop} from './input.js'

const $=id=>document.getElementById(id)
const canvas=$('view'),aim=$('aim'),pendingKey='luna-turn',selector=$('board-type')
const channel='BroadcastChannel' in window?new BroadcastChannel('medal'):null
const message=text=>{$('status').textContent=text}
let state,scene,frame,raf,turn,drag,sound=false,busy=false,refreshNeeded=false,failed=false
const pending=()=>JSON.parse(sessionStorage.getItem(pendingKey)||'null')
selector.value=String(pending()?.rules??(localStorage.lunaBoard==='1'?1:2))

function readFrame(wire){
  if(!wire)return initialBoard(state.rules===2?TIER.dense:TIER.count)
  const raw=atob(wire.packed??wire.poses)
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  if(!wire.packed)return {...wire,poses:new Float32Array(bytes.buffer)}
  const ints=new Int16Array(bytes.buffer),poses=new Float32Array(ints.length)
  for(let i=0;i<ints.length;i++)poses[i]=ints[i]/(i%7<3?1024:32767)
  return {...wire,poses}
}
function controls(){
  const locked=failed||busy||!state||turn?.paused||turn?.skip||(!turn&&!!pending())
  const reserved=turn?.lanes.length??0
  $('drop').disabled=locked||state.active||state.balance<=reserved||frame?.count>=CAP
  selector.disabled=!!turn||busy||failed||!!pending()
  for(const id of ['left','right','aim'])$(id).disabled=!!locked
  $('replay').hidden=!turn
  $('pause').textContent=turn?.paused?'再開':'表示を一時停止'
  $('pause').disabled=$('skip').disabled=!!turn?.skip
  const waiting=reserved-(turn?.spent??0)
  $('pending').hidden=waiting<=0
  $('waiting').textContent=String(waiting)
  if(state)$('balance').textContent=(state.balance-reserved).toLocaleString('ja-JP')
}
function result(spent,transfer,side,prize){
  $('spent').textContent=spent
  $('transferred').textContent=transfer
  $('lost').textContent=side
  $('fallen').textContent=prize
}
function show(next){
  if(sound&&turn&&next.peak!=null)playDeck(next,Math.max(0,next.fallen-frame.fallen))
  frame=next
  $('count').textContent=frame.count
  repaint()
}
function repaint(){
  if(!raf&&!failed)raf=requestAnimationFrame(()=>{
    raf=0
    if(!scene||!frame||failed)return
    scene.moving(Boolean(turn&&!turn.paused))
    scene.update(frame,Number(aim.value)/20)
    scene.render(0)
  })
}
async function post(op,body={},stream=false){
  const response=await fetch('/api/luna/'+op,{method:'POST',headers:{'Content-Type':'application/json',
    Accept:stream?'application/x-ndjson':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(35000)})
  if(response.ok&&stream)return response.body.pipeThrough(new TextDecoderStream()).getReader()
  const data=await response.json()
  if(!response.ok)throw Object.assign(new Error(data.error),{code:response.status})
  return data
}
function restore(next,note){
  const changed=!state||state.rules!==next.rules||state.round!==next.round
  state=next
  if(changed){
    show(readFrame(state.frame))
    result(0,'–','–','–')
  }
  $('loading').hidden=true
  if(state.active)message('広場で進行中のゲームを終えると投入できます。')
  else if(!state.balance)message('バンクで無料補充できます。')
  else if(note)message(note)
  else if(changed)message(state.frame?'保存した盤面から再開します。':'投入位置を選んでください。')
}
async function sync(){
  if(!scene||failed)return
  if(busy||turn){refreshNeeded=true;return}
  busy=true;refreshNeeded=false
  controls()
  try{
    const command=pending()
    const open=()=>post('state',{rules:Number(selector.value)})
    const current=await (navigator.locks?navigator.locks.request('medal-session',open):open())
    // A page reload only reconciles the original ID. Never resend queued extra clicks on recovery.
    if(command){
      const saved=await post('play',command)
      sessionStorage.removeItem(pendingKey)
      restore(saved.state,'確定した投入を確認しました。未送信の操作は取り消しました。')
      const r=saved.receipt
      if(r.round===state.round)result(r.stake??1,r.transfer,r.side,r.prize)
      channel?.postMessage('updated')
    }else restore(current)
    $('retry').hidden=true
  }catch(err){handleError(err)}
  finally{
    busy=false
    controls()
    if(refreshNeeded&&state&&!pending())void sync()
  }
}
function handleError(err){
  stopHold()
  if([400,401,409].includes(err.code)&&err.message!=='working'){
    sessionStorage.removeItem(pendingKey)
    refreshNeeded=true
  }
  state=null
  $('retry').hidden=false
  $('loading').hidden=true
  message(err.message==='working'?'計算中です。少し待って再確認してください。':
    err.message==='stale'?'別の画面で更新されたため、盤面を読み直します。':
    '投入結果を確認できません。「再確認する」で口座と盤面を確認できます。')
}
async function sendInputs(t){
  if(!t.ready||t.sending||turn!==t)return
  t.sending=true
  try{
    while(turn===t&&t.sent<t.lanes.length){
      const index=t.sent
      await post('feed',{id:t.id,index,lane:t.lanes[index]})
      t.sent++
    }
    if(turn===t&&t.skip)await post('feed',{id:t.id,skip:true})
  }catch(err){
    // A late click belongs to the next stroke. Only the receipt determines how many were used.
    if(turn===t&&err.message!=='ended')message('未投入分は精算後に確認します。')
  }finally{t.sending=false}
}
function present(t){
  if(turn!==t||t.paused)return
  if(t.done)return finish(t)
  if(!t.latest||t.skip)return
  const next=readFrame(t.latest)
  t.latest=null
  show(next)
  const counters=[t.spent,next.transferred-t.before.transferred,next.lost-t.before.lost,next.fallen-t.before.fallen]
  if(counters.some((n,i)=>n!==t.counters?.[i])){
    t.counters=counters
    result(...counters)
    controls()
  }
}
async function play(lanes){
  const command={id:crypto.randomUUID(),lane:lanes[0],version:state.version,rules:state.rules}
  const t=turn={id:command.id,lanes,sent:1,spent:0,before:frame,paused:false,skip:false}
  sessionStorage[pendingKey]=JSON.stringify(command)
  result(0,0,0,0)
  controls()
  message('往復中も位置を変えて追加できます。')
  try{
    const reader=await post('play',command,true)
    let buffer=''
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      buffer+=value
      let end
      while((end=buffer.indexOf('\n'))!==-1){
        const packet=JSON.parse(buffer.slice(0,end))
        buffer=buffer.slice(end+1)
        if(packet.error)throw Object.assign(new Error(packet.error),{code:packet.error==='server'?500:409})
        if(packet.ready){
          t.ready=true
          void sendInputs(t)
        }else if(packet.frame){
          t.spent=packet.frame.inserted-t.before.inserted
          t.latest=packet.frame
          if(!t.paint&&!t.paused&&!t.skip){
            t.paint=requestAnimationFrame(()=>{t.paint=0;present(t)})
          }
        }else if(packet.receipt){
          sessionStorage.removeItem(pendingKey)
          channel?.postMessage('updated')
          t.done=packet
          t.ready=false
          present(t)
          return
        }
      }
    }
    throw Error('incomplete')
  }catch(err){
    if(turn!==t)return
    turn=null
    show(t.before)
    handleError(err)
    controls()
    if(refreshNeeded)void sync()
  }
}
function finish(t){
  const {receipt:r,state:next}=t.done
  turn=null
  state=next
  show(readFrame(state.frame))
  result(r.stake,r.transfer,r.side,r.prize)
  const delta=r.prize-r.stake
  message('投入 '+r.stake+'枚 ／ 払出 '+r.prize+'枚 ／ 差引 '+(delta>0?'+':'')+delta+'枚'+
    (state.balance===0?'　バンクで無料補充できます。':''))
  controls()
  const left=t.lanes.slice(r.stake)
  if(left.length&&frame.count<CAP&&!document.hidden&&!failed)return void play(left)
  if(left.length)message('未投入の'+left.length+'枚は取り消しました。')
  if(refreshNeeded)void sync()
}
function drop(repeating){
  if($('drop').disabled||!state)return
  const lane=Number(aim.value)
  if(!turn)return void play([lane])
  if(repeating&&turn.lanes.length-turn.spent>=2)return
  turn.lanes.push(lane)
  controls()
  void sendInputs(turn)
}
const stopHold=bindDrop($('drop'),drop,()=>!turn?.paused&&!turn?.skip)
$('pause').onclick=()=>{
  if(!turn)return
  stopHold()
  turn.paused=!turn.paused
  if(!turn.paused)present(turn)
  repaint()
  controls()
}
$('skip').onclick=()=>{
  if(!turn)return
  stopHold()
  turn.skip=true
  turn.paused=false
  void sendInputs(turn)
  present(turn)
  controls()
}
selector.onchange=()=>{
  stopHold()
  localStorage.lunaBoard=selector.value
  void sync()
}
$('retry').onclick=()=>sync()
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
$('quality').onchange=()=>{localStorage.lunaQuality=$('quality').value;scene?.quality($('quality').value!=='fine',$('quality').value==='fast');repaint()}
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
    if(['fine','low','fast'].includes(localStorage.lunaQuality))$('quality').value=localStorage.lunaQuality
    scene.quality($('quality').value!=='fine',$('quality').value==='fast')
    await sync()
  }catch(err){console.error(err);fail()}
}
boot()
