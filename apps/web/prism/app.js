import {RULES,STAKES,COLORS,OUT,GATE,INSIDE,RING,CHOICE,play,initial,advance,score,lit} from './game.js'
import {STEP,HOLD} from './physics.js'
import {createWheel,trace,position} from './wheel.js'
import {enable,ping,soundOn} from './sound.js'

const $=id=>document.getElementById(id)
const draw=createWheel($('wheel'))
const pending='prism-round-v1'
const channel='BroadcastChannel' in window?new BroadcastChannel('medal'):null
const fmt=n=>n.toLocaleString('ja-JP')
const label=c=>COLORS[c]??'OUT'
const motion=()=>localStorage.motion!=='off'&&!matchMedia('(prefers-reduced-motion:reduce)').matches
const sample=[0,8,12,1,14,15,5,3,6,2,9,10,13,4,11,7]
const paths=[
  'M20 35C16 31 2 22 2 13C2 3 14 0 20 9C26 0 38 3 38 13C38 22 24 31 20 35Z',
  'M20 1L37 20 20 39 3 20Z',
  'M18 34l-5 3h14l-5-3-1-9c9 14 22-1 13-9-3-3-7-3-9-2 9-13-19-16-12 0C1 10-3 27 8 30c6 2 9-2 11-5Z',
  'M37 20a17 17 0 1 1-34 0 17 17 0 1 1 34 0',
  'M20 14C11-1 29-1 25 13C37 2 44 20 30 20C45 27 32 38 25 27C30 43 10 43 16 27C6 38-4 23 10 20C-3 17 6 3 16 13Q17 9 20 14M24 20a4 4 0 1 0-8 0 4 4 0 1 0 8 0',
  '', 'M20 1L26 13 39 15 29 25 31 38 20 32 9 38 11 25 1 15 14 13Z'
]
const symbol=c=>c===OUT?'<small>OUT</small>':'<svg class="symbol" viewBox="0 0 40 40" aria-hidden="true"><path fill-rule="evenodd" d="'+paths[c]+'"/></svg>'
let wallet=null,bet=10,pick=0,phase='loading',training=false,speed=1,run=null,result=null
let lastTime=0,idleTime=0,raf=0,resultPocket=null
let deck=sample,game=initial()
const messages={busy:'広場で進行中のゲームを終えてください。',insufficient:'残高が足りません。投入枚数を変更するか、メダルバンクで無料補充できます。',stale:'別の画面で残高が変わりました。最新の残高をご確認ください。',missing:'この口座に抽選記録がありません。広場の履歴をご確認ください。',session:'セッションが切れました。広場から入り直してください。',invalid:'要求が無効です。画面を更新してください。',limit:'残高の上限です。',conflict:'操作の記録が一致しません。'}
function makeButton(parent,content,title,click) {
  const el=document.createElement('button')
  el.innerHTML=content
  el.setAttribute('aria-label',title)
  el.onclick=click
  $(parent).append(el)
  return el
}
const picks=COLORS.map((color,i)=>{
  const el=makeButton('pick',symbol(i)+'<b>0</b>',color+'を選択',()=>{
    enable();ping(i);pick=i;reset()
  })
  el.dataset.c=i
  return el
})
const stakes=STAKES.map(value=>makeButton('bets',String(value),value+'枚',()=>{
  enable();ping();bet=value;reset()
}))
function controls() {
  const running=phase==='running',idle=phase==='idle'
  const retry=phase==='offline'
  const low=wallet && wallet.balance<bet
  $('bets').hidden=running
  $('running').hidden=!running
  $('practice').hidden=running
  $('start').hidden=running
  $('during').hidden=!running
  $('during').textContent=training?'練習中':'抽選中'
  $('start').disabled=!retry&&(!idle||!!wallet?.active||low)
  $('start').textContent=retry?'再接続':!idle?'確認中…':wallet?.active?'他の台で進行中':low?'残高不足':bet+'枚でスタート'
  $('practice').disabled=!idle
  $('stake').textContent=bet
  $('linePay').textContent=bet/5
  $('allPay').textContent='+'+bet
  $('colorPay').textContent='+'+bet*3/10
  $('balance').textContent=running&&!training?'精算済':wallet?fmt(wallet.balance):'…'
  $('unit').hidden=running&&!training
  $('refill').hidden=!idle||!wallet||wallet.balance>=100
  $('audio').setAttribute('aria-pressed',String(soundOn()))
  stakes.forEach((el,i)=>{
    el.setAttribute('aria-pressed',String(STAKES[i]===bet))
    el.disabled=!idle
  })
  picks.forEach((el,i)=>{
    el.setAttribute('aria-pressed',String(i===pick))
    el.disabled=!idle
  })
}
function panel(before=null) {
  const tally=score(deck,game.counts,pick,bet,game.perfect)
  const completed=new Set(tally.lines.flat())
  const descriptions=[]
  $('board').innerHTML=deck.map((tile,i)=>{
    const free=tile===15, c=free?6:tile%5
    const on=lit(tile,game.counts)
    const fresh=on&&before&&!lit(tile,before.counts)
    const desc=free?'フリー':label(c)+(tile>=10?'2回':'')+(on?' 点灯':'')
    descriptions.push(desc)
    return '<div class="tile'+(on?' lit':'')+(free?' free':'')+(fresh?' new':'')+(completed.has(i)?' complete':'')+'" data-c="'+c+'" title="'+desc+'">'+symbol(c)+
      (free?'<span>FREE</span>':on?'<span class="count">✓</span>':tile>=10?'<span class="count">②</span>':'')+'</div>'
  }).join('')
  if(tally.lines.length){
    const linePath=tally.lines.map(line=>{
      const coord=i=>((i%4)*2+1)+' '+(Math.floor(i/4)*2+1)
      return 'M'+coord(line[0])+'L'+coord(line[3])
    }).join(' ')
    $('board').insertAdjacentHTML('beforeend','<svg class="links" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true"><path d="'+linePath+'"/></svg>')
  }
  $('board').setAttribute('aria-label','4行4列、左上から '+descriptions.join('、'))
  $('lines').textContent=tally.lines.length
  $('win').textContent=fmt(tally.prize)
  picks.forEach((el,i)=>{
    el.querySelector('b').textContent=game.counts[i]
    el.setAttribute('aria-label',label(i)+' '+game.counts[i]+'回')
  })
  $('shield').hidden=!game.guard
  return tally
}
function reset() {
  result=null
  $('summary').hidden=true
  run=null
  game=initial()
  deck=sample
  $('number').innerHTML='0<small> 球目</small>'
  $('status').textContent='抽選スタンバイ'
  $('danger').textContent='OUT 無効'
  $('danger').classList.remove('hot')
  $('history').replaceChildren()
  $('flash').hidden=true
  $('note').textContent=wallet?.active?messages.busy:wallet?.balance<bet?messages.insufficient:'色を1つ選んでスタート。②のマスは同じ色が2回出ると点灯します。'
  panel()
  controls()
  requestDraw()
}
function history() {
  const el=document.createElement('i')
  el.dataset.c=game.color
  el.innerHTML=symbol(game.color)
  el.classList.toggle('star',game.gate)
  const text=game.balls+'球目 '+(game.gate?'内周 ':'')+label(game.color)+(game.saved?' ガード':'')
  el.setAttribute('aria-label',text)
  el.title=text
  $('history').append(el)
  $('history').scrollLeft=$('history').scrollWidth
}
function incoming() {
  const n=game.balls+1
  $('number').innerHTML=n+'<small> 球目</small>'
  $('status').textContent=run.inner?'★ 内周チャンス':n<=3?'最初の3球は安全！':game.guard?'ガード発動中':'色に入れば続行！'
  $('danger').textContent=n<=3||run.inner?'OUT 無効':game.guard?'OUT 保護':'OUT 有効'
  $('danger').classList.toggle('hot',n>3&&!game.guard&&!run.inner)
  $('flash').hidden=true
}
function showCallout(text){
  $('status').textContent=text
  $('flash').textContent=text
  $('flash').hidden=false
}
function nextShot() {
  const shot=result.shots[run.index]
  const frames=trace(shot,run.inner,run.clock)
  run.shot=shot
  run.frames=frames
  run.shown=false
  run.impact=-1
  run.t=0
  if(!frames){finish(true);return}
  incoming()
}
function land() {
  run.shown=true
  const h=run.shot.hole
  if(!run.inner&&RING[h]===GATE) {
    showCallout('★ ガード獲得')
    $('shield').hidden=false
    ping('gate')
    return
  }
  const before=game,previous=Number($('lines').textContent)
  game=advance(game,run.inner?result.shots[run.index-1].hole:h,run.inner?h:null,pick)
  history()
  const tally=panel(before)
  const bonus=game.color===pick&&game.counts[pick]>1
  const increase=tally.lines.length-previous
  let text=game.color===OUT?(game.stopped?'OUT':game.saved?'ガードで続行！':'OUT 無効'):
    (run.inner&&INSIDE[h]===CHOICE?'✦ ':'')+label(game.color)+(increase?' ＋'+increase+'ライン':bonus?' ボーナス！':'')
  if(game.perfect)text='40球 完走！'
  showCallout(text)
  ping(game.stopped?'out':increase?'line':game.color)
}
function finish(mismatch=false) {
  // Fast forward from the authoritative pocket log. No additional API call or draw.
  let last=null
  game=initial()
  $('history').replaceChildren()
  for(let i=0;i<result.shots.length;i++){
    const h=result.shots[i].hole
    const inner=RING[h]===GATE
    game=advance(game,h,inner?result.shots[++i].hole:null,pick)
    last={inner,hole:result.shots[i].hole}
    history()
  }
  const tally=panel()
  $('number').innerHTML=game.balls+'<small> 球目</small>'
  $('flash').hidden=true
  $('danger').classList.toggle('hot',!game.perfect)
  $('danger').textContent=game.perfect?'完走':'OUT'
  $('status').textContent=(training?'練習結果':'抽選終了')+'　'+tally.lines.length+'ライン'
  $('win').textContent=fmt(result.prize)
  const diff=result.prize-bet
  $('summaryTitle').textContent=game.perfect?'40球 完走':training?'練習結果':game.balls+'球で終了'
  $('payout').textContent=fmt(result.prize)
  $('difference').textContent='投入 '+bet+'枚　差引 '+(diff>0?'+':'')+fmt(diff)+'枚'
  $('summary').hidden=false
  $('note').innerHTML=(mismatch?'保存結果を表示　':'')+(training?'練習（残高変更なし） ':'')+
    '投入 '+bet+'枚　払出 '+fmt(result.prize)+'枚　<strong>差引 '+(diff>0?'+':'')+fmt(diff)+'枚</strong>　ライン '+tally.grid+'枚 ＋ 選択色 '+tally.bonus+'枚'+(game.perfect?' ＋ 完走 '+bet*5+'枚':'')
  if(!training)sessionStorage.removeItem(pending)
  phase='idle'
  run=null
  idleTime=result.shots.reduce((t,s)=>t+s.duration+HOLD,0)
  resultPocket=last
  draw(idleTime,null,last)
  controls()
  if(!training)refresh()
}
function begin(data,practice) {
  result=data;training=practice
  $('summary').hidden=true
  pick=data.pick;bet=data.stake
  phase='running'
  deck=data.deck
  game=initial()
  $('history').replaceChildren()
  $('note').textContent=training?'練習中です。所持メダルと履歴は変わりません。':'精算済みです。途中で離れても広場のプレイ記録で結果を確認できます。'
  controls()
  panel()
  run={index:0,clock:0,inner:false}
  lastTime=0
  if(!motion()){finish();return}
  nextShot()
  requestDraw()
}
function requestDraw(){
  if(!raf)raf=requestAnimationFrame(frame)
}
function frame(now) {
  raf=0
  const delta=lastTime?Math.max(0,Math.min(.075,(now-lastTime)/1000)):0
  lastTime=now
  if(!run) {
    if(result)return
    if(motion())idleTime+=delta*.27
    const a=-.65-idleTime*.34
    draw(idleTime,{x:.375*Math.cos(a),y:.375*Math.sin(a),z:.058,fall:0,inner:false})
    if(motion())requestDraw()
    return
  }
  if(!motion()){finish();return}
  run.t+=delta*speed
  const {t,shot,clock,frames,inner}=run
  if(t>=shot.duration+HOLD){
    if(!run.shown)land()
    if(game.end){finish();return}
    run.clock+=shot.duration+HOLD
    run.inner=!inner&&RING[shot.hole]===GATE
    run.index++
    nextShot()
  }else{
    const capture=t>=shot.duration
    const step=Math.min(frames.length-1,Math.floor(t/STEP))
    for(let i=run.impact+1;i<=step;i++){
      if(frames[i].impact){ping('peg');break}
    }
    run.impact=step
    draw(clock+t,position(frames,t,shot,inner,clock+t),capture?{inner,hole:shot.hole}:null)
    if(capture&&!run.shown)land()
  }
  if(run)requestDraw()
}
async function post(path,data={}) {
  const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(data),signal:AbortSignal.timeout(12000)})
  const json=await response.json()
  if(!response.ok)throw Error(json.error)
  return json
}
async function refresh(){
  if(phase!=='idle')return
  try{
    const state=await post('state')
    if(phase==='idle'&&state.version>=wallet.version){
      wallet=state
      controls()
      if(!result && (wallet.active||wallet.balance<bet))$('note').textContent=wallet.active?messages.busy:messages.insufficient
    }
  }catch{ /* The next start validates the wallet version as well. */ }
}
async function receive(command) {
  phase='loading'
  controls()
  $('note').textContent='結果を確認中…'
  try{
    const {receipt,state}=command?await post('command',command):await post('prism/receipt',{id:sessionStorage.getItem(pending)})
    wallet=state
    channel?.postMessage('refresh')
    if(receipt.prism.rules!==RULES){
      sessionStorage.removeItem(pending)
      phase='idle';reset()
      $('note').textContent='旧版の結果は広場の記録に保存されています。'
      return
    }
    begin(receipt.prism,false)
  }catch(error){
    const reason=messages[error.message]
    if(reason){
      sessionStorage.removeItem(pending)
      await connect()
      $('note').textContent=reason
    }else{
      phase='offline'
      controls()
      $('note').textContent='通信が途切れました。再接続で結果を照会します。'
    }
  }
}
async function connect() {
  if(sessionStorage.getItem(pending))return receive()
  phase='loading'; controls()
  try{
    const init=()=>post('session')
    wallet=await (navigator.locks?navigator.locks.request('medal-session',init):init())
    phase='idle';reset()
  }catch{
    phase='offline';controls()
    $('note').textContent='接続できません。サーバーを確認して再接続してください。'
  }
}
$('start').onclick=()=>{
  if(phase==='offline')return connect()
  if(phase!=='idle')return
  enable()
  const id=crypto.randomUUID()
  sessionStorage.setItem(pending,id)
  receive({id,kind:'prism',rules:RULES,version:wallet.version,stake:bet,pick})
}
$('practice').onclick=()=>{
  if(phase!=='idle')return
  enable()
  const samples=crypto.getRandomValues(new Uint32Array(175))
  let i=0
  begin(play(()=>samples[i++]/2**32,pick,bet),true)
}
$('speed').onclick=()=>{
  speed=speed===1?2:speed===2?4:1
  $('speed').textContent='速度 ×'+speed
}
$('skip').onclick=()=>{if(run)finish()}
$('audio').onclick=()=>{
  localStorage.sound=soundOn()?'off':'on'
  enable();ping('line');controls()
}
$('help').onclick=()=>$('rules').closest('dialog').showModal()
$('close').onclick=()=>$('rules').closest('dialog').close()
channel?.addEventListener('message',refresh)
window.addEventListener('pageshow',refresh)
window.addEventListener('focus',refresh)
window.addEventListener('resize',()=>{
  if(!run&&result)draw(idleTime,null,resultPocket)
  else requestDraw()
})
connect()
