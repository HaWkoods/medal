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
const shot=(theta:number,radius:number,angle=0)=>({theta,radius,angle})
const close=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y)

// Independent check in radius space. Intersect the infinite needle line
// with each spiral, then trim by the physical tips and sort by projection.
function byRadius(n:ReturnType<typeof shot>){
  const base=n.theta-n.angle,h=n.radius*Math.cos(n.angle),s0=n.radius*Math.sin(n.angle)
  const hits:{rail:number,r:number,t:number}[]=[]
  for(let rail=0;rail<18;rail++){
    const u=(r:number)=>rail*E.step+E.pitch*Math.log(r/E.rim)-base
    const dist=(r:number)=>r*Math.cos(u(r))-h
    const boundaries=[E.inner,E.outer]
    for(let i=-4;i<=4;i++){
      const critical=Math.atan(1/E.pitch)+i*Math.PI
      const r=E.rim*Math.exp((critical+base-rail*E.step)/E.pitch)
      if(r>E.inner&&r<E.outer)boundaries.push(r)
    }
    boundaries.sort((a,b)=>a-b)
    for(let i=1;i<boundaries.length;i++){
      let a=boundaries[i-1],b=boundaries[i]
      const da=dist(a)
      if(da*dist(b)>=0)continue
      for(let k=0;k<48;k++){
        const m=(a+b)/2
        if(dist(m)*da>0)a=m
        else b=m
      }
      const r=(a+b)/2,t=r*Math.sin(u(r))-s0
      if(Math.abs(t)<E.length/2)hits.push({rail,r,t})
    }
  }
  return hits.sort((a,b)=>a.t-b.t)
}

test('らせん • 真上が1番。中心から120度回り、線上のどこでも同じ番号を選べる',()=>{
  assert.equal(E.lines,18)
  assert.equal(E.pick(0,-.91),1)
  assert.equal(E.pick(0,.91),10)
  const empty=E.settle([])
  for(let i=0;i<18;i++){
    for(const r of [.18,.29,.47,.64,.79,.85]){
      const p=E.point(i,r)
      assert.equal(E.pick(p.x,p.y),i+1)
    }
    const a=E.follow(empty,i+1)
    assert.equal(a.exit,i+1)
    close(a.distance,E.arcScale*(E.rim-E.hub))
    const start=E.point(i,E.hub),end=E.point(i,E.rim)
    close((start.x*end.x+start.y*end.y)/(E.hub*E.rim),-.5)
    close((start.x*end.y-start.y*end.x)/(E.hub*E.rim),Math.sqrt(3)/2)
  }
  assert.equal(E.pick(.03,0),0)
  assert.equal(E.pick(.8,.8),0)
})

test('らせん • 針の最初と最後の線だけがつながり、途中の線からは乗り換えない',()=>{
  for(const [radius,exit] of [[.65,2],[.55,3],[.48,4],[.29,5]]){
    const n=shot(0,radius),b=E.settle([n])
    assert.equal(E.contacts(n).length,exit)
    assert.equal(b.bridges.length,1)
    assert.equal(b.rails.flat().length,2)
    const a=E.follow(b,1),z=E.follow(b,exit)
    assert.deepEqual(a.path.map(p=>p.rail+1),[1,1,exit,exit])
    assert.equal(z.exit,1)
    for(const r of [a,z]){
      assert.equal(r.steps,1)
      assert.equal(r.skipped,exit-2)
      assert.equal(r.jumps,Number(exit>2))
      const [,s,e]=r.path
      close(e.distance-s.distance,Math.hypot(e.x-s.x,e.y-s.y))
    }
    for(let k=2;k<exit;k++){
      assert.equal(b.rails[k-1].length,0)
      assert.equal(E.follow(b,k).exit,k)
    }
  }
})

test('らせん • 針の順序は番号の大小と独立。18、1をまたぐ方向と逆向きを検証',()=>{
  const n=shot(5.5,.29),hits=E.contacts(n)
  assert.deepEqual(hits.map(p=>p.rail+1),[17,18,1,2,3])
  const b=E.settle([n])
  assert.equal(E.follow(b,17).exit,3)
  assert.equal(E.follow(b,3).exit,17)
  assert.deepEqual(b.bridges[0].over,[17,0,1])
  const u=E.contacts(shot(0,.48,Math.PI/2)),v=E.contacts(shot(0,.48,-Math.PI/2))
  assert.deepEqual(u.map(p=>p.rail),v.map(p=>p.rail).reverse())
})

test('らせん • 端の接触と接線は除外。再交差時も両端以外に接点を置かない',()=>{
  const n=shot(0,.36)
  assert.deepEqual(E.contacts(n).map(p=>p.rail+1),[1,2,3,4,5,5])
  close(E.candidate(n).b.r,E.contacts(n).at(-1).r)
  assert.equal(E.contacts(shot(1.2,.5,.8)).length,2)
  assert.equal(E.candidate(shot(1.2,.5,.8)),null)
  const a=Math.atan(1/E.pitch),r=.51
  const tangent=shot(E.step*3+E.pitch*Math.log(r/E.rim),r,a)
  assert.ok(E.contacts(tangent).every(p=>p.rail!==3))
  const x=.55,t=E.length/2,h=Math.hypot(x,t)
  const theta=4*E.step+E.pitch*Math.log(h/E.rim)-Math.atan2(t,x)
  assert.ok(!E.contacts(shot(theta,x)).some(p=>p.rail===4))
  assert.ok(E.contacts(shot(theta,-.0001+x)).some(p=>p.rail===4&&p.t>.359))
})

test('らせん • 橋の交差は先着優先。近いピンと重なる候補の代替接続は作らない',()=>{
  const a=shot(0,.48),b=shot(0,.48,Math.PI/2)
  for(const [first,second] of [[a,b],[b,a]]){
    const c=E.settle([first,second,{...first,radius:.481}])
    assert.equal(c.candidates,3)
    assert.deepEqual(c.throws.map(n=>n.bridge),[0,null,null])
    assert.deepEqual(c.bridges[0],E.candidate(first))
  }
})

test('らせん • 独立に求めた全交点と一致し、盤を20度回すと進路も回る',()=>{
  let seed=781
  for(const count of E.counts){
    const b=E.toss(count,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
    for(const n of b.throws){
      const actual=E.contacts(n),expected=byRadius(n)
      assert.deepEqual(actual.map(p=>p.rail),expected.map(p=>p.rail))
      for(const [k,p] of actual.entries()){
        close(p.t,expected[k].t);close(p.r,expected[k].r)
        close(p.x,n.radius*Math.sin(n.theta)+p.t*Math.cos(n.theta-n.angle))
        close(p.y,-n.radius*Math.cos(n.theta)+p.t*Math.sin(n.theta-n.angle))
      }
      if(n.bridge===null)continue
      const br=b.bridges[n.bridge]
      assert.deepEqual(br.a,actual[0])
      assert.deepEqual(br.b,actual.at(-1))
    }
    for(let k=1;k<18;k++){
      const rot=E.settle(b.throws.map(n=>({...n,theta:(n.theta+k*E.step)%E.tau})))
      for(let i=0;i<18;i++){
        const orig=E.follow(b,i+1),a=E.follow(rot,(i+k)%18+1)
        assert.equal(a.exit,(orig.exit-1+k)%18+1)
        assert.deepEqual(a.path.map(p=>p.id),orig.path.map(p=>p.id))
        assert.equal(a.skipped,orig.skipped)
        close(a.distance,orig.distance)
      }
    }
  }
})

test('らせん • 無効な入力を拒否し、両端の設定本数でも投げ直さない',()=>{
  for(const theta of [-.01,E.tau,NaN])assert.throws(()=>E.contacts(shot(theta,.46)),RangeError)
  for(const input of [1,-.2,NaN,Infinity])assert.throws(()=>E.toss(90,()=>input),RangeError)
  assert.throws(()=>E.toss(0,()=>0),RangeError)
  for(const start of [0,19,.5])assert.throws(()=>E.follow(E.settle([]),start),RangeError)
  for(const count of [90,180,270]){
    let calls=0
    const b=E.toss(count,()=>{calls++;return .5})
    assert.equal(calls,3*count)
    assert.equal(b.throws.length,count)
  }
})

test('らせん • 固定シードで全経路を逆引きし、境界をまたぐ橋と直進を確認',()=>{
  const a=measure(1000)
  assert.ok(a.inward>0&&a.straight>0&&a.seam>0)
  assert.ok(Math.abs(a.rate-a.expected)<.04)
  assert.ok(a.jumping>a.multi&&a.multi>0&&a.longest>=3)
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
        const p=NeedleDrop.point(i,.26+.03*i)
        point(p.x,p.y)
        check(Number(el('inlet').textContent)===i+1,'spiral select '+i)
      }
      entries[10].click()
      check(!draws.length&&el('inlet').textContent==='11','select')
      click('action')
      check(mode()==='fall'&&draws.length===1&&draws[0].length===540,'toss')
      point(0,-.9);entries[0].click();el('counts').children[2].click()
      check(el('inlet').textContent==='11'&&el('counts').children[1].disabled,'lock')
      tick(14);click('action')
      const n=el('landed').textContent
      tick(60)
      check(+n>0&&+n<180&&el('landed').textContent===n&&queue.size===0,'pause')
      click('action');tick(26)
      check(mode()==='trace'&&el('outlet').textContent==='–','trace')
      tick(14)
      check(el('guide').textContent.includes('11番→14番')&&el('guide').textContent.includes('2本越え'),'jump')
      fit()
      click('help')
      check(el('rules').open&&queue.size===0,'help')
      click('ok');click('action');tick(110)
      let index=0
      const board=NeedleDrop.toss(180,()=>draws[0][index++]/4294967296)
      const plan=NeedleDrop.follow(board,11)
      const result=el('board').getAttribute('aria-label')
      check(mode()==='done'&&Number(el('outlet').textContent)===plan.exit,'result')
      check(plan.exit===6&&plan.jumps===3&&result.includes('出口6番')&&el('guide').textContent.includes('計10本越え'),'fixed route')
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
    "<script>el('entries').children[10].click();click('action');tick(101)</script>"],['390,844','done',
    "<script>el('entries').children[10].click();click('action');click('secondary')</script>"]]){
    const file=join(capture,'needle-'+name+'.png')
    writeFileSync(page,fixture.replace('</body>',body+'</body>'))
    run(size,'--screenshot='+file,'--timeout=5000','--run-all-compositor-stages-before-draw')
    assert.ok(statSync(file).size>9000)
  }
})
