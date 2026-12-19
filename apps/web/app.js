import {draw} from './art.js'
import {icon} from './icons.js'
const $=s=>document.querySelector(s)
const root=$('#app'), dialog=$('dialog'), status=$('#status')
const routes={home:'ゲーム広場',bank:'メダルバンク',history:'プレイ記録'}
const kinds={stake:'投入',payout:'払出',refill:'無料補充',grant:'初回プレゼント',refund:'返還'}
const errors={insufficient:'メダルが不足しています',busy:'進行中のゲームを再開してください',stale:'別の画面で残高が変わりました。最新の状態を表示します',enough:'100枚以上のため補充できません',missing:'プレイが見つかりません',invalid:'操作を確認してください',conflict:'同じ操作番号が使われています',limit:'残高の上限に達しています'}
const fmt=n=>n.toLocaleString('ja-JP')
const signed=n=>(n>0?'+':'')+fmt(n)
const day=iso=>new Date(iso).toLocaleDateString('sv-SE')
const time=iso=>new Date(iso).toLocaleString('ja-JP',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})
const action=(id,text,cls='primary',extra='')=>`<button type="button" data-do="${id}" class="${cls}" ${extra}>${text}</button>`
const art=(key,w=256,h=108)=>`<canvas data-art="${key}" width="${w}" height="${h}" aria-hidden="true"></canvas>`
const coin=art('coin',27,27)
const title=id=>id==='prism'?'PRISM TIDE':id==='luna'?'LUNA PIER':state.games.find(g=>g.id===id)?.title||'旧筐体'
const soundOn=()=>localStorage.sound==='on'
const favorite=id=>localStorage['fav-'+id]==='yes'
const go=path=>{location.hash=path}
const route=()=>location.hash.slice(1).split('/')
let state,busy=false,offline=false,filter=false,selected='',date='',limit=20,practice='',toastTimer,ctx
const pendingKey='medal-request'
const smooth=()=>localStorage.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
const channel='BroadcastChannel' in window?new BroadcastChannel('medal'):null
let refreshNeeded=false

function notify(message) {
  clearTimeout(toastTimer)
  status.textContent=message
  toastTimer=setTimeout(()=>{status.textContent=''},3500)
}
function tone(){
  if (!soundOn())return
  ctx??=new AudioContext()
  const oscillator=ctx.createOscillator(),gain=ctx.createGain()
  oscillator.type='triangle'
  oscillator.frequency.value=680
  gain.gain.setValueAtTime(.065,ctx.currentTime)
  gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.14)
  oscillator.connect(gain).connect(ctx.destination)
  oscillator.start();oscillator.stop(ctx.currentTime+.15)
}
function header(view){
  const current=routes[view]?view:'home'
  return `<header><div class="wrap bar">
    <a class="brand" href="#home" aria-label="MEDAL PARK ホーム">${coin}${art('logo',111,15)}</a>
    <nav aria-label="メイン">${Object.entries(routes).map(([k,v])=>`<a href="#${k}" ${k===current?'aria-current="page"':''}>${icon(k==='home'?'game':k,21)}${v}</a>`).join('')}</nav>
    <div class="options">${action('audio',icon(soundOn()?'sound':'mute',21),'circle','aria-label="効果音を'+(soundOn()?'オフ':'オン')+'にする"')}${action('settings',icon('settings',22),'circle','aria-label="設定"')}</div>
  </div></header>`
}
function hero() {
  return `<section class="hero" aria-label="メダル残高">${art('park',528,112)}
    <div class="hero-content"><div class="label">所持メダル</div>
    <div class="balance">${coin}<strong>${fmt(state.balance)}</strong> 枚</div>
    <a href="#bank">メダルバンクへ ${icon('next',15)}</a></div></section>`
}
function resume(){
  const r=state.active
  return r?`<a class="resume" href="#game/${r.game}">${icon('play',16)}${title(r.game)}を再開する ${icon('next',16)}</a>`:''
}
function tile(g) {
  const fav=favorite(g.id),another=state.active&&state.active.game!==g.id
  return `<article class="tile">
    <a class="picture" href="#game/${g.id}" tabindex="-1" aria-hidden="true">${art(g.id)}</a>
    ${action('fav-'+g.id,icon('heart',21),'favorite','aria-label="'+g.title+'をお気に入り'+(fav?'から削除':'に追加')+'" aria-pressed="'+fav+'"')}
    <div class="tile-info"><div><h2>${g.title}</h2><div class="cost">${coin}${g.stake}枚 <span>/ 1プレイ</span></div></div>
    <a class="primary" aria-label="${g.title}を開く" href="#game/${g.id}">${icon('play',15)}${another?'見る':state.active?'再開':'遊ぶ'}</a></div></article>`
}
function home(){
  const list=state.games.filter(g=>!filter||favorite(g.id))
  return hero()+resume()+
    `<a class="luna-entry prism-entry" href="/prism/"><span class="tide-orb" aria-hidden="true">✦</span><span>PRISM TIDE <small>カラー抽選 ＆ ライン　10枚から</small></span><span class="launch">遊ぶ${icon('next',16)}</span></a>`+`<div class="pier">
    <a class="luna-entry" href="/luna/"><span class="lab-orb">☾</span><span>LUNA PIER <small>二段式プッシャー　連続投入可</small></span><span class="launch">遊ぶ${icon('next',16)}</span></a>
    <a class="lab-entry" href="/lab/">3Dメダル実験場 <small>練習・動作計測</small></a>
  </div><div class="section"><h1>${icon('game',28)}ゲーム広場</h1>
  <div class="filters">${action('all','すべて','pill','aria-pressed="'+!filter+'"')}${action('favorites',icon('heart',16)+'お気に入り','pill','aria-pressed="'+filter+'"')}</div></div>
  <div class="games">${list.map(tile).join('')||'<p class="empty">ハートを押すと、お気に入りのゲームをここに表示できます。</p>'}</div>
  <div class="section"><h2>${icon('history',24)}最近の履歴</h2><a href="#bank" class="quiet">すべて見る${icon('next',15)}</a></div>
  ${rows(state.history.slice(0,3))}`
}
function rows(list,plays=false) {
  return '<ol class="rows">'+(list.map(r=>{
    const n=plays?r.delta-r.stake:r.delta
    return `<li><span class="mark">${r.game?icon('game'):coin}</span>
    <div class="text"><b>${r.game?title(r.game)+' ':''}${plays?'':kinds[r.kind]}</b><small>${time(r.ts)}${plays?'　投入 '+r.stake+' / 払出 '+r.delta:''}</small></div>
    <div class="right"><b class="${n>0?'pos':''}">${signed(n)} 枚</b>${plays?'':'<small>残高 '+fmt(r.balance)+' 枚</small>'}</div>
    </li>`
  }).join('')||'<li class="empty">該当する履歴はありません。</li>')+'</ol>'
}
function records(plays){
  const list=state.history.filter(r=>(!plays||r.kind==='payout')&&(!selected||selected===r.game)&&(!date||day(r.ts)===date))
  const available=state.balance<100&&!state.active
  const cost=list.reduce((n,r)=>n+r.stake,0),paid=list.reduce((n,r)=>n+r.delta,0)
  const cards=[['完了回数',fmt(list.length)+' 回'],['総投入',fmt(cost)+' 枚'],['総払出',fmt(paid)+' 枚'],['実測払出率',cost?(paid/cost*100).toFixed(1)+'%':'未集計']]
  return `<h1>${icon(plays?'history':'bank',28)}${plays?routes.history:routes.bank}</h1>
    ${resume()}${plays?`<div class="stats">${cards.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')}</div><p>決済済みのプレイを集計しています。練習と無料補充は含みません。</p>`:
      `<div class="panel refill"><div><div class="label">所持メダル</div><div class="balance">${coin}<strong>${fmt(state.balance)}</strong> 枚</div>
      <p>残高が100枚未満でプレイ中でないときに、100枚まで無料で補充できます。</p></div>
      ${action('refill',icon('plus',16)+'無料補充','primary',available?'':'disabled')}</div>`}
    <div class="section tools"><h2>${plays?'プレイ一覧':'取引履歴'}</h2>
    <div><select aria-label="ゲームで絞り込む"><option value="">すべて</option>${[...state.games,{id:'prism',title:'PRISM TIDE'},{id:'luna',title:'LUNA PIER'}].map(g=>`<option value="${g.id}" ${g.id===selected?'selected':''}>${g.title}</option>`).join('')}</select>
    <input type="date" aria-label="日付で絞り込む" value="${date}">${date||selected?action('clear','解除','link'):''}</div></div>
    ${rows(list.slice(0,limit),plays)}${list.length>limit?action('more','さらに表示','secondary'):''}`
}
function game(id,resultId) {
  const g=state.games.find(x=>x.id===id)
  if(!g)return home()
  const active=state.active?.game===id
  const result=state.history.find(x=>x.game===id&&x.round===resultId&&x.kind==='payout')
  const done=!!result||practice==='done', playing=practice==='active'||(!practice&&active&&!done)
  const prize=result?.delta??g.payout, stake=result?.stake??g.stake
  const delta=prize-stake
  let controls
  if(done)controls=action('again',practice?'もう一度練習':'ゲームに戻る')
  else if(playing)controls=action(practice?'practice-end':'finish',g.action)
  else if(state.active)controls=resume()
  else if(state.balance<g.stake)controls='<p>メダルが不足しています。</p><a class="primary" href="#bank">無料補充へ</a>'
  else controls=action('start',g.stake+'枚で開始')
  return `<a class="back" href="#home">${icon('back',18)}広場に戻る</a>
  <section class="machine panel"><div class="picture">${art(g.id)}</div>
  <div class="pad"><div class="machine-top"><h1>${g.title}</h1><b>${coin}${fmt(state.balance)} 枚</b></div>
    <p>${practice?'練習モード · メダルと記録は変わりません':'試験用の筐体です。抽選はなく、配当は固定です。'}</p>
    ${done?`<div class="result" role="status"><strong>${practice?'練習結果':'プレイ結果'}　差引 <span class="${delta>0?'pos':''}">${signed(delta)} 枚</span></strong><p>投入 ${stake}枚　／　払出 ${prize}枚</p></div>`:
    `<div class="result">${playing?'準備完了。'+(practice?'':stake+'枚を投入しました。'):'1プレイ '+stake+'枚'}　払出 ${prize}枚</div>`}
    <div class="buttons">${controls}${practice?action('exit','練習を終了','secondary'):!playing&&!done?action('practice','無料で練習','secondary'):''}</div>
    <details><summary>遊び方と配当</summary><p>${stake}枚で開始し、「${g.action}」を押すと必ず${prize}枚が戻ります。差引は${signed(delta)}枚です。開始後は広場に戻っても同じプレイを再開できます。練習中の進行は保存されません。</p></details>
  </div></section>`
}
function render(){
  const [view,id,result]=route()
  const focus=document.activeElement?.dataset?.do
  const error='<div class="offline" role="alert">接続を確認できません。'+(sessionStorage[pendingKey]?'処理結果は未確認です。':'')+action('retry','再接続','secondary')+'</div>'
  if(!state){if(offline)root.innerHTML='<main>'+error+'</main>';return}
  document.title=(routes[view]||(view==='game'?title(id):routes.home))+' | MEDAL PARK'
  root.innerHTML=header(view)+'<main class="wrap">'+(offline?error:'')+'<div id="content">'+
    (view==='game'?game(id,result):view==='bank'||view==='history'?records(view==='history'):home())+
    '</div></main><footer>無料の仮想メダル専用　·　換金・景品交換はできません</footer>'
  root.querySelectorAll('canvas').forEach(draw)
  document.body.classList.toggle('still',!smooth())
  if(focus)root.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
  lock()
}
function lock(){
  const content=$('#content')
  if(content)content.inert=offline||busy
  root.setAttribute('aria-busy',busy?'true':'false')
}
function settings(){
  dialog.innerHTML=`<div class="machine-top"><h2 id="settings-title">設定</h2>${action('close',icon('close'),'circle','aria-label="閉じる"')}</div>
  <label>効果音<input type="checkbox" name="sound" ${soundOn()?'checked':''}></label>
  <label>動きを減らす<input type="checkbox" name="motion" ${!smooth()?'checked':''} ${matchMedia('(prefers-reduced-motion: reduce)').matches?'disabled':''}></label>
  <p>ゲストとして利用中です。このブラウザのCookieを削除すると、保存した口座にアクセスできなくなります。</p>`
  dialog.showModal()
}

async function post(op,payload={}) {
  const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(9000)})
  const json=await res.json()
  if(!res.ok)throw Object.assign(new Error(json.error),{code:res.status})
  return json
}
async function sync(change) {
  if(busy){refreshNeeded=true;return}
  busy=true;lock()
  const prev=state
  const before=location.hash
  let navigate
  try {
    if(change)sessionStorage[pendingKey]=JSON.stringify({id:crypto.randomUUID(),version:state.version,...change})
    const pending=JSON.parse(sessionStorage[pendingKey]||'null')
    if(pending){
      try{
        const {receipt,state:updated}=await post('command',pending)
        state=updated
        if(pending.kind==='finish'){
          const r=state.history.find(h=>h.round===receipt.round&&h.kind==='payout')
          if(r)navigate='game/'+r.game+'/'+r.round
        }else if(pending.kind==='refill')notify('100枚まで補充しました')
        channel?.postMessage('updated')
        sessionStorage.removeItem(pendingKey)
      }catch(e){
        if(e.code!==409&&e.code!==401)throw e
        sessionStorage.removeItem(pendingKey)
        notify(errors[e.message]||'口座を再確認してください')
        state=await post('state')
      }
    }else if(!state){
      const open=()=>post('session')
      state=await (navigator.locks?navigator.locks.request('medal-session',open):open())
    }else state=await post('state')
    const changed=prev?.version!==state.version||offline||pending
    offline=false
    if(navigate&&before===location.hash)go(navigate)
    if(changed)render()
  }catch(e){
    if(e.code===401){state=undefined;notify('セッションが切れました。再接続してください。')}
    offline=true;render()
  }finally{
    busy=false;lock()
    if(refreshNeeded){refreshNeeded=false;void sync()}
  }
}
document.addEventListener('click',e=>{
  const key=e.target.closest('[data-do]')?.dataset.do
  if(!key)return
  if(key==='close')return dialog.close()
  if(key==='settings')return settings()
  if(key==='retry')return sync()
  if(busy||offline)return
  if(key==='audio')localStorage.sound=soundOn()?'off':'on'
  tone()
  const g=state.games.find(g=>g.id===route()[1])
  if(key==='start')return sync({kind:'start',game:g.id,rules:g.version})
  if(key==='finish'&&state.active?.game===g.id)return sync({kind:'finish',round:state.active.id})
  if(key==='refill')return sync({kind:'refill'})
  if(key==='practice')practice='active'
  if(key==='practice-end')practice='done'
  if(key==='exit')practice=''
  if(key==='again'){
    if(!practice)return go('game/'+g.id)
    practice='active'
  }
  if(key==='all'||key==='favorites')filter=key==='favorites'
  if(key.startsWith('fav-')){
    const id=key.slice(4)
    localStorage[key]=favorite(id)?'no':'yes'
  }
  if(key==='clear'){date='';selected='';limit=20}
  if(key==='more')limit+=20
  render()
})
document.addEventListener('change',e=>{
  const el=e.target
  if(el.name==='sound'){localStorage.sound=el.checked?'on':'off';tone()}
  if(el.name==='motion')localStorage.motion=el.checked?'off':'on'
  if(el.type==='date'){date=el.value;limit=20}
  if(el.tagName==='SELECT'){selected=el.value;limit=20}
  render()
})
if(channel)channel.onmessage=()=>sync()
addEventListener('hashchange',()=>{
  date=selected=practice='';limit=20
  render();scrollTo(0,0);void sync()
})
addEventListener('online',()=>sync())
addEventListener('focus',()=>sync())
addEventListener('offline',()=>{offline=true;render()})
addEventListener('storage',()=>render())
void sync()
