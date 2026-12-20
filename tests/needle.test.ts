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
const span=(gap:number,left:number,right:number)=>{
  const p=E.point(gap,left),q=E.point((gap+1)%18,right)
  const x=(p.x+q.x)/2,y=(p.y+q.y)/2,dx=q.x-p.x,dy=q.y-p.y
  const radius=Math.hypot(x,y),theta=(Math.atan2(x,-y)+E.tau)%E.tau
  const angle=Math.atan2(dx*x+dy*y,dy*x-dx*y)
  return {theta,radius,angle}
}

test('放射盤 • 真上から時計回りに18方向を選べる。中心と円の外は選択不可',()=>{
  assert.equal(E.lines,18)
  assert.equal(E.pick(0,-.91),1)
  assert.equal(E.pick(0,.91),10)
  for(let i=0;i<18;i++)for(const r of [.18,.5,.91]){
    const p=E.point(i,r)
    assert.equal(E.pick(p.x,p.y),i+1)
  }
  assert.equal(E.pick(.03,0),0)
  assert.equal(E.pick(.8,.8),0)
})

test('放射盤 • 直径の36%の針。4線以上に届いても中央を挟む1組だけが橋になる',()=>{
  assert.equal(E.length/2,.36)
  const n={theta:E.step/2,radius:.42,angle:0}
  assert.ok(n.radius*Math.tan(E.step*1.5)<E.length/2)
  const board=E.settle([n])
  assert.equal(board.bridges.length,1)
  const br=board.bridges[0]
  assert.equal(br.gap,0)
  assert.ok(Math.abs(br.left-.42/Math.cos(E.step/2))<1e-10)
  assert.equal(br.left,br.right)
  // A tip just touching ray 2 cannot form a bridge.
  const at=(d:number)=>({...n,angle:Math.acos(n.radius*Math.sin(n.theta)/d)-n.theta})
  assert.equal(E.candidate(at(.36)),null)
  assert.equal(E.candidate(at(.36001)),null)
  assert.equal(E.candidate(at(.35999)).gap,0)
  assert.equal(E.candidate({...n,theta:0}),null)
  assert.equal(E.candidate({...n,angle:Math.PI/2}),null)
  assert.equal(E.candidate({...n,radius:.78}),null)
  for(const theta of [-.01,E.tau,NaN])assert.throws(()=>E.candidate({...n,theta}),RangeError)
  for(const input of [1,-.2,NaN,Infinity])assert.throws(()=>E.toss(90,()=>input),RangeError)
  assert.throws(()=>E.toss(0,()=>0),RangeError)
  for(const start of [0,19,.5])assert.throws(()=>E.follow(board,start),RangeError)
  for(const count of [90,180,270]){
    let calls=0
    const empty=E.toss(count,()=>{calls++;return 0})
    assert.equal(calls,3*count)
    assert.equal(empty.throws.length,count)
    assert.equal(empty.bridges.length,0)
    for(let i=1;i<=18;i++)assert.equal(E.follow(empty,i).exit,i)
  }
})

test('放射盤 • 18番と1番をつなぎ、境界をまたぐ交差・近接も先着優先',()=>{
  const seam=E.settle([span(17,.38,.56)])
  assert.equal(E.follow(seam,1).exit,18)
  assert.equal(E.follow(seam,18).exit,1)
  const b=E.settle([span(17,.38,.56),span(17,.56,.38),span(0,.58,.42),span(0,.65,.41),span(17,.73,.74),span(17,.73,.74)])
  assert.equal(b.candidates,6)
  assert.deepEqual(b.throws.map(n=>n.bridge),[0,null,null,1,2,null])
  assert.equal(E.follow(b,18).exit,2)
})

test('放射盤 • 内向きの橋の端から次の接点へ進み、4番に到達する',()=>{
  const b=E.settle([span(2,.71,.71),span(1,.45,.61),span(0,.54,.34)])
  const a=E.follow(b,1)
  assert.deepEqual(a.path.map(p=>p.rail),[0,0,1,1,2,2,3,3])
  assert.equal(a.exit,4)
  assert.equal(a.steps,3)
  assert.ok(a.path[2].r<a.path[1].r)
  for(let i=1;i<a.path.length;i++)assert.ok(a.path[i].distance>a.path[i-1].distance)
  const exits=Array.from({length:18},(_,i)=>E.follow(b,i+1).exit)
  assert.deepEqual(exits.slice(0,4),[4,1,2,3])
  assert.equal(new Set(exits).size,18)
  assert.deepEqual(E.follow(b,1),a)
})

test('放射盤 • 全交点が針上にあり、20度ずつ回すと経路、入口、出口が一緒に回る',()=>{
  let seed=781
  for(const count of E.counts){
    const b=E.toss(count,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
    for(const n of b.throws){
      if(n.bridge===null)continue
      const {gap,left,right}=b.bridges[n.bridge]
      const a=n.theta-n.angle
      const dx=Math.cos(a),dy=Math.sin(a)
      for(const [i,r] of [[gap,left],[(gap+1)%18,right]]){
        const p=E.point(i,r),x=p.x-n.radius*Math.sin(n.theta),y=p.y+n.radius*Math.cos(n.theta)
        assert.ok(Math.abs(x*dy-y*dx)<1e-10)
        assert.ok(Math.hypot(x,y)<E.length/2)
      }
    }
    for(let k=1;k<18;k++){
      const rot=E.settle(b.throws.map(n=>({...n,theta:(n.theta+k*E.step)%E.tau})))
      for(let i=0;i<18;i++){
        const orig=E.follow(b,i+1),a=E.follow(rot,(i+k)%18+1)
        assert.equal(a.exit,(orig.exit-1+k)%18+1)
        assert.deepEqual(a.path.map(p=>p.id),orig.path.map(p=>p.id))
        assert.ok(Math.abs(a.distance-orig.distance)<1e-9)
      }
    }
  }
})

test('放射盤 • 固定シードで全経路を逆引きし、境界をまたぐ橋と直進を確認',()=>{
  const a=measure(1000)
  assert.ok(a.inward>0&&a.straight>0&&a.seam>0)
  assert.ok(Math.abs(a.rate-a.expected)<.04)
  assert.ok(a.unchanged>1/18)
  for(const row of a.matrix)assert.equal(row.reduce((s,v)=>s+v,0),a.n)
  assert.ok(a.steps<=a.bridges*2/18+1e-9)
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
      for(const key of ['entries','board','counts','action','secondary','guide','inspect']){
        const r=el(key).getBoundingClientRect()
        check(r.left>=-1&&r.right<=innerWidth+1,'overflow '+key)
      }
    }
  </script>`
  const after=`<script>
    try{
      const entries=el('entries').children,keys=el('pads').children
      check(entries.length===18&&keys.length===18,'keys')
      check(!draws.length&&mode()==='select','sample')
      fit()
      const rect=el('board').getBoundingClientRect()
      check(rect.width>220&&Math.abs(rect.width-rect.height)<1,'square '+rect.width+'/'+rect.height)
      function point(x,y){
        el('board').dispatchEvent(new MouseEvent('click',{
          clientX:rect.left+(x+1)*rect.width/2,clientY:rect.top+(y+1)*rect.height/2
        }))
      }
      point(0,0)
      check(el('inlet').textContent==='–','centre')
      point(0,-.9)
      check(el('inlet').textContent==='01','top')
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))
      check(el('inlet').textContent==='18','wrap')
      for(let i=0;i<18;i++){
        const p=NeedleDrop.point(i,.91)
        point(p.x,p.y)
        check(Number(el('inlet').textContent)===i+1,'radial select '+i)
      }
      entries[8].click()
      check(!draws.length&&el('inlet').textContent==='09','select')
      click('action')
      check(mode()==='fall'&&draws.length===1&&draws[0].length===540,'toss')
      point(0,-.9);entries[0].click();el('counts').children[2].click()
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
      check(plan.exit===13&&result.includes('出口13番'),'fixed route')
      const initial=el('board').toDataURL()
      check(el('linked').textContent===String(board.bridges.length)&&el('landed').textContent==='180','counts')
      check(document.querySelectorAll('.won').length===1&&document.querySelector('.won').textContent===String(plan.exit),'highlight')
      fit();click('inspect')
      check(el('inspect').getAttribute('aria-pressed')==='true','overlay')
      check(initial!==el('board').toDataURL(),'visible overlay')
      click('secondary');check(mode()==='fall'&&draws.length===1,'replay')
      tick(5);click('secondary')
      check(mode()==='done'&&el('board').getAttribute('aria-label')===result&&draws.length===1,'skip')
      check(initial===el('board').toDataURL(),'same replay pixels')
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
  for(const [size,name,body] of [['1440,900','start',''],['1280,800','trace',
    "<script>el('entries').children[8].click();click('action');tick(70)</script>"],['390,844','done',
    "<script>el('entries').children[8].click();click('action');click('secondary')</script>"]]){
    const file=join(capture,'needle-'+name+'.png')
    writeFileSync(page,fixture.replace('</body>',body+'</body>'))
    run(size,'--screenshot='+file,'--timeout=5000','--run-all-compositor-stages-before-draw')
    assert.ok(statSync(file).size>9000)
  }
})
