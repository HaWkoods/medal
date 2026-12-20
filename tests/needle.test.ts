import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {partBrowser} from './part-browser.ts'
import {bundle} from '../parts/needle/bundle.mjs'
import {measure} from '../parts/needle/verify.mjs'
import '../parts/needle/engine.js'

const E=globalThis.NeedleDrop
const span=(gap:number,left:number,right:number)=>({x:gap+.5,y:(left+right)/2,angle:Math.atan(right-left)})

test('針 • 2線の横断、端の接触、投下範囲と入力の境界',()=>{
  assert.deepEqual(E.candidate(span(0,2,2)),{gap:0,left:2,right:2})
  assert.deepEqual(E.candidate(span(16,4,4)),{gap:16,left:4,right:4})
  for(const x of [0,1-E.length/2,E.length/2,16.99])assert.equal(E.candidate({x,y:1,angle:0}),null)
  assert.equal(E.candidate({x:.5,y:1,angle:-Math.PI/2}),null)
  for(const x of [-1,17,NaN])assert.throws(()=>E.candidate({x,y:5,angle:0}),RangeError)
  for(const input of [1,-.2,NaN,Infinity])assert.throws(()=>E.toss(90,()=>input),RangeError)
  assert.throws(()=>E.toss(0,()=>0),RangeError)
  const empty=E.settle([])
  for(const start of [0,19,.5])assert.throws(()=>E.follow(empty,start),RangeError)
  for(const count of [90,180,270]){
    let calls=0
    const board=E.toss(count,()=>{calls++;return 0})
    assert.equal(calls,3*count)
    assert.equal(board.throws.length,count)
    assert.equal(board.bridges.length,0)
    for(let i=1;i<=18;i++)assert.equal(E.follow(board,i).exit,i)
  }
})

test('針 • 投下順に交差と近接を除外し、接点の離れた橋だけを残す',()=>{
  const board=E.settle([span(0,2,3),span(0,3,2),span(1,3.1,3),span(1,3.3,3),span(0,4,4),span(0,4,4)])
  assert.equal(board.candidates,6)
  assert.deepEqual(board.throws.map(n=>n.bridge),[0,null,null,1,2,null])
  assert.equal(E.follow(board,1).exit,3)
})

test('針 • 上りの橋を渡った先で次の接点を拾い、全入口から別々の出口に達する',()=>{
  const b=E.settle([span(2,4.4,4.4),span(1,2.6,3.6),span(0,3,2)])
  const a=E.follow(b,1)
  assert.deepEqual(a.path.map(p=>p.x),[0,0,1,1,2,2,3,3])
  assert.equal(a.exit,4)
  assert.equal(a.steps,3)
  assert.ok(a.path[2].y<a.path[1].y)
  for(let i=1;i<a.path.length;i++)assert.ok(a.path[i].distance>a.path[i-1].distance)
  const exits=Array.from({length:18},(_,i)=>E.follow(b,i+1).exit)
  assert.deepEqual(exits.slice(0,4),[4,1,2,3])
  assert.equal(new Set(exits).size,18)
  assert.deepEqual(E.follow(b,1),a)
})

test('針 • 固定シードで全経路の到達と入口固定時の偏りを回帰確認',()=>{
  const a=measure(1000)
  assert.ok(a.up>0&&a.straight>0)
  assert.ok(Math.abs(a.rate-a.expected)<.05)
  assert.ok(a.unchanged[0]>a.unchanged[1])
  for(const row of a.matrix)assert.equal(row.reduce((s,v)=>s+v,0),a.n)
  assert.ok(Math.abs(a.steps-a.bridges*2/18)<1e-10)
})

test('針 • 配布用HTMLに外部依存、検証用乱数、口座処理を含めない',()=>{
  const page=bundle()
  assert.doesNotMatch(page,/<script src|<link rel="stylesheet"|Math\.random|\bfetch\(|localStorage|indexedDB|0x6D2B79F5|<iframe/i)
  assert.ok(page.includes('crypto.getRandomValues'))
  assert.ok(page.includes('SIL OPEN FONT LICENSE'))
})

const chrome=process.env.NEEDLE_CHROME||(process.env.GITHUB_ACTIONS?'google-chrome':'')
test('NEEDLE DROP • Chromeで選択、投下、停止、経路、再生、別抽選を検証',
 {skip:!chrome,timeout:220000},t=>{
  const dir=mkdtempSync(join(tmpdir(),'needle-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const page=join(dir,'needle.html'),capture=resolve('screenshots')
  mkdirSync(capture,{recursive:true})
  const run=partBrowser(chrome,page)
  const before=`<script>
    const queue=new Map(),draws=[]
    let frameNo=0,now=0,seed=781
    window.requestAnimationFrame=f=>{queue.set(++frameNo,f);return frameNo}
    window.cancelAnimationFrame=id=>queue.delete(id)
    function tick(n){
      for(let i=0;i<n;i++){
        now+=80
        const callbacks=[...queue.values()]
        queue.clear()
        for(const f of callbacks)f(now)
      }
    }
    Object.defineProperty(crypto,'getRandomValues',{value:v=>{
      for(let i=0;i<v.length;i++)v[i]=seed=(Math.imul(seed,1664525)+1013904223)>>>0
      draws.push(Array.from(v))
      return v
    }})
    const el=id=>document.getElementById(id),click=id=>el(id).click(),mode=()=>document.body.dataset.mode
    function check(ok,s){if(!ok)throw new Error(s)}
    function fit(){
      check(document.documentElement.scrollWidth<=innerWidth+1,'scroll '+document.documentElement.scrollWidth+'/'+innerWidth)
      const machine=document.querySelector('.machine').getBoundingClientRect()
      check(machine.top>=0&&machine.bottom<=innerHeight,'vertical fit '+machine.bottom+'/'+innerHeight)
      for(const key of ['entries','exits','counts','action','secondary','guide','inspect']){
        const r=el(key).getBoundingClientRect()
        check(r.left>=-1&&r.right<=innerWidth+1,'overflow '+key)
      }
    }
  </script>`
  const after=`<script>
    try{
      const entries=el('entries').children,keys=el('pads').children
      check(entries.length===18&&keys.length===18&&el('exits').children.length===18,'keys')
      check(!draws.length&&mode()==='select','sample')
      fit()
      entries[8].click()
      check(!draws.length&&el('inlet').textContent==='09','select')
      click('action')
      check(mode()==='fall'&&draws.length===1&&draws[0].length===540,'toss')
      entries[0].click();el('counts').children[2].click()
      check(el('inlet').textContent==='09'&&el('counts').children[1].disabled,'lock')
      tick(14);click('action')
      const n=el('landed').textContent
      tick(60)
      check(+n>0&&+n<180&&el('landed').textContent===n&&queue.size===0,'pause')
      click('action');tick(26)
      check(mode()==='trace'&&el('outlet').textContent==='–','trace')
      click('help')
      check(el('rules').open&&queue.size===0,'help')
      click('ok');click('action');tick(110)
      let index=0
      const board=NeedleDrop.toss(180,()=>draws[0][index++]/4294967296)
      const plan=NeedleDrop.follow(board,9)
      const result=el('board').getAttribute('aria-label')
      check(mode()==='done'&&Number(el('outlet').textContent)===plan.exit,'result')
      check(el('linked').textContent===String(board.bridges.length)&&el('landed').textContent==='180','counts')
      check(document.querySelectorAll('.won').length===1&&document.querySelector('.won').textContent===String(plan.exit),'highlight')
      fit();click('inspect')
      check(el('inspect').getAttribute('aria-pressed')==='true','overlay')
      click('secondary');check(mode()==='fall'&&draws.length===1,'replay')
      tick(5);click('secondary')
      check(mode()==='done'&&el('board').getAttribute('aria-label')===result&&draws.length===1,'skip')
      click('action');click('action')
      check(el('chooser').open&&keys[0].getBoundingClientRect().width>=44,'chooser')
      keys[17].click();el('counts').children[0].click();click('action');click('secondary')
      check(mode()==='done'&&draws[1].length===270&&el('inlet').textContent==='18','new draw')
      el('counts').children[2].click();click('action');click('secondary')
      check(mode()==='done'&&draws.length===3&&draws[2].length===810&&queue.size===0,'large draw')
      fit()
      document.title='NEEDLE PASS'
    }catch(e){document.title='ERROR '+e.message}
  </script>`
  const fixture=bundle().replace('<body>','<body>'+before)
  writeFileSync(page,fixture.replace('</body>',after+'</body>'))
  for(const size of ['1440,900','1280,720','768,1024','360,768','390,720','840,460']){
    const title=run(size,'--dump-dom').match(/<title>(.*?)<\/title>/)?.[1]
    assert.equal(title,'NEEDLE PASS',size+' '+title)
  }
  for(const [size,name,body] of [['1440,900','start',''],['390,844','done',
    "<script>el('entries').children[8].click();click('action');click('secondary')</script>"]]){
    const file=join(capture,'needle-'+name+'.png')
    writeFileSync(page,fixture.replace('</body>',body+'</body>'))
    run(size,'--screenshot='+file,'--timeout=5000','--run-all-compositor-stages-before-draw')
    assert.ok(statSync(file).size>9000)
  }
})
