import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {tmpdir} from 'node:os'
import {partBrowser} from './part-browser.ts'
import {bundle} from '../parts/needle/bundle.mjs'
import {measure} from '../parts/needle/verify.mjs'
import '../parts/needle/engine.js'

const Root=globalThis.NeedleDrop
// Keep the previous 120-degree fixtures as regression cases.
const E=Root.create({turns:1/3,minLength:72,maxLength:72})
const shot=(theta:number,radius:number,angle=0)=>({theta,radius,angle,length:.72})
const close=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y)

// Independent check in radius space. Intersect the infinite needle line
// with each spiral, then trim by the physical tips and sort by projection.
function byRadius(n:ReturnType<typeof shot>,M=E){
  const base=n.theta-n.angle,h=n.radius*Math.cos(n.angle),s0=n.radius*Math.sin(n.angle)
  const hits:{rail:number,r:number,t:number}[]=[]
  for(let rail=0;rail<18;rail++){
    const u=(r:number)=>rail*M.step+M.pitch*Math.log(r/M.rim)-base
    const dist=(r:number)=>r*Math.cos(u(r))-h
    const boundaries=[M.inner,M.outer]
    for(let i=-12;M.pitch!==0&&i<=12;i++){
      const critical=Math.atan(1/M.pitch)+i*Math.PI
      const r=M.rim*Math.exp((critical+base-rail*M.step)/M.pitch)
      if(r>M.inner&&r<M.outer)boundaries.push(r)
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
      if(Math.abs(t)<n.length/2)hits.push({rail,r,t})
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
  const x=.55,t=E.minLength/2,h=Math.hypot(x,t)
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

test('盤面設定 • 初期値は1周。半径と針を同率で拡大すると経路は変わらない',()=>{
  assert.deepEqual(Root.settings,{turns:1,radius:100,minLength:48,maxLength:96,width:2.2})
  assert.ok(Root.valid(Root.defaults))
  close(Root.pitch*Math.log(Root.rim/Root.hub),2*Math.PI)
  for(const v of [null,undefined,{},'bad',[]])assert.ok(!Root.valid(v))
  for(const [k,v] of [['turns',-.01],['turns',3.01],['minLength',19],['maxLength',101],['minLength',97],['maxLength',47],
    ['width',.59],['width',4.1],['radius',69],['radius',111],['width','1'],['turns',Infinity]]){
    assert.ok(!Root.valid({...Root.settings,[k]:v}))
    assert.throws(()=>Root.create({[k]:v}),RangeError)
  }
  for(const [k,v] of [['turns',.003],['radius',88.7],['minLength',71.4],['maxLength',94.1],['width',.71]])
    assert.ok(!Root.valid({...Root.settings,[k]:v}))
  const A=Root.create({minLength:40,maxLength:80,width:3}),B=Root.create({radius:75,minLength:30,maxLength:60,width:2.25})
  close(A.minLength,B.minLength);close(A.maxLength,B.maxLength);close(A.width,B.width);close(A.bridgeGap,B.bridgeGap)
  assert.ok(Root.create({radius:75}).maxLength>Root.maxLength)
  assert.ok(Root.create({width:4}).bridgeGap>Root.bridgeGap)
  let seed=31
  const board=A.toss(180,()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296))
  const same=B.settle(board.throws)
  assert.deepEqual(board.bridges,same.bridges)
  for(let i=1;i<=18;i++)assert.deepEqual(A.follow(board,i),B.follow(same,i))
  assert.throws(()=>Root.follow(board,1),/settings/)
})

test('盤面設定 • 直線、1周、3周と寸法の両端で全交点、ピン、入口と出口を照合',()=>{
  let seed=157
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(const turns of [0,.01,1,1.87,3])for(const radius of [70,110])
    for(const [minLength,maxLength] of [[20,20],[100,100],[20,100]])for(const width of [.6,4]){
      const M=Root.create({turns,radius,minLength,maxLength,width})
      assert.ok(Root.valid(M.settings))
      close(M.pitch*Math.log(M.rim/M.hub),2*Math.PI*turns)
      close(M.minLength,minLength/radius);close(M.maxLength,maxLength/radius);close(M.width,width/radius)
      for(let i=0;i<18;i++)for(const r of [.18,.35,.48,.78,.85]){
        const p=M.point(i,r)
        assert.equal(M.pick(p.x,p.y),i+1)
      }
      for(const count of [90,270]){
        const b=M.toss(count,random)
        for(const n of b.throws){
          const hits=M.contacts(n),check=byRadius(n,M)
          assert.equal(hits.length,check.length)
          hits.forEach((h,i)=>{
            assert.equal(h.rail,check[i].rail)
            close(h.r,check[i].r);close(h.t,check[i].t)
          })
          if(n.bridge===null)continue
          const br=b.bridges[n.bridge]
          assert.deepEqual(br.a,hits[0]);assert.deepEqual(br.b,hits.at(-1))
          assert.deepEqual(br.over,[...new Set(hits.map(p=>p.rail))].filter(i=>i!==br.a.rail&&i!==br.b.rail))
        }
        const routes=b.rails.map((_,i)=>M.follow(b,i+1))
        assert.equal(new Set(routes.map(p=>p.exit)).size,18)
        for(const route of routes){
          assert.ok(route.path.every((p,i)=>Number.isFinite(p.distance)&&(!i||p.distance>route.path[i-1].distance)))
          close(route.path.at(-1).r,M.rim)
        }
      }
      measure(5,M) // Independent reverse walk for each combination.
    }
})

test('針の長さ • 1本ごとに独立に決め、同じ位置と向きでも長さに応じて橋が変わる',()=>{
  const M=Root.create({turns:0,radius:80,minLength:20,maxLength:100})
  const fractions=[0,.25,.5,.75,1-2**-32]
  const values=fractions.flatMap(v=>[0,.5,.5,v])
  for(const count of M.counts){
    let i=0
    const b=M.toss(count,()=>values[i++%values.length])
    assert.equal(i,count*4)
    for(const [j,n] of b.throws.entries()){
      close(n.length*80,20+80*fractions[j%fractions.length])
      assert.ok(n.length>=M.minLength&&n.length<=M.maxLength)
      for(const name of ['theta','radius','angle'])assert.equal(n[name],b.throws[0][name])
    }
    assert.equal(M.candidate(b.throws[0]),null)
    assert.ok(M.candidate(b.throws[4]).over.length>=1)
    assert.deepEqual(M.settle(b.throws),b)
    for(const length of [NaN,undefined,M.minLength-.01,M.maxLength+.01])
      assert.throws(()=>M.contacts({...b.throws[0],length}),RangeError)
  }
  let k=0
  assert.throws(()=>M.toss(90,()=>++k===4?NaN:.5),RangeError)
  const stats=measure(500)
  assert.ok(Math.abs(stats.meanLength-72)<.25)
  assert.ok(stats.lengthBins.every(n=>Math.abs(n/90000-.25)<.01))
})

test('針の長さ • 上下限が等しい場合は長さ用の乱数を使わず11版の経路を再現',()=>{
  const M=Root.create({minLength:72,maxLength:72})
  let seed=781,draws=0
  const b=M.toss(180,()=>{draws++;return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296})
  assert.equal(draws,540)
  assert.ok(b.throws.every(n=>n.length===.72))
  const plan=M.follow(b,11)
  assert.deepEqual(plan.path.map(p=>p.rail+1),[11,11,4,4,8,8,9,9])
  assert.equal(plan.skipped,9)
})

test('針 • 配布用HTMLに外部依存、検証用乱数、口座処理を含めない',()=>{
  const page=bundle()
  assert.doesNotMatch(page,/<script src|<link rel="stylesheet"|Math\.random|\bfetch\(|indexedDB|0x6D2B79F5|<iframe/i)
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
    let frameNo=0,now=0,seed=781,stored='{broken',deny=false
    const writes=[]
    Object.defineProperty(window,'localStorage',{value:{
      getItem:()=>{if(deny)throw Error('denied');return stored},
      setItem:(key,value)=>{if(deny)throw Error('denied');writes.push(key);stored=value}
    }})
    function edit(id,value){
      el(id).value=value
      el(id).dispatchEvent(new Event('input',{bubbles:true}))
    }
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
      for(const key of ['entries','board','counts','action','secondary','guide','inspect','tune','settings','width','turnsValue','apply','cancel']){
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
      const before=el('board').toDataURL()
      click('tune');fit()
      check(!el('settings').hidden&&el('game').hidden,'settings open')
      check(+el('turns').value===1&&+el('radius').value===100&&+el('minLength').value===48&&+el('maxLength').value===96&&+el('width').value===2.2,'defaults')
      const screen=el('board').getBoundingClientRect().width
      for(const id of ['turns','radius','minLength','maxLength','width']){
        const a=el(id),b=el(id+'Value')
        check(a.getBoundingClientRect().width>=65&&b.getBoundingClientRect().width>=44,'visible '+id)
        const pixels=el('board').toDataURL()
        edit(id,id==='minLength'?a.min:a.max)
        check(+a.value===+b.value&&pixels!==el('board').toDataURL(),'preview '+id)
      }
      check(Math.abs(el('board').getBoundingClientRect().width/screen-1.1)<.002,'displays radius')
      check(el('degrees').textContent.includes('1080°'),'3 turns')
      edit('maxLengthValue',40);edit('minLength',54)
      check(+el('maxLength').value===54&&el('proportion').textContent.includes('固定'),'fixed upward')
      edit('maxLength',30)
      check(+el('minLengthValue').value===30,'fixed downward')
      edit('maxLengthValue',88)
      check(+el('maxLength').value===88&&el('proportion').textContent.includes('ランダム'),'range again')
      edit('radiusValue',70);edit('turnsValue',.75)
      check(+el('radius').value===70&&+el('turns').value===.75,'typed')
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'}))
      check(el('inlet').textContent==='–'&&!draws.length&&!writes.length,'no selection or toss')
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
      check(el('settings').hidden&&before===el('board').toDataURL()&&!writes.length,'cancel preview')
      click('tune');edit('turns',3);edit('radius',70);edit('minLength',100);edit('width',4)
      click('apply');fit()
      check(writes.length===1&&stored===JSON.stringify({turns:3,radius:70,minLength:100,maxLength:100,width:4}),'settings only')
      check(Math.abs(el('board').getBoundingClientRect().width/rect.width-.7)<.002,'applied radius')
      click('tune');click('reset');click('cancel');click('tune')
      check(+el('turns').value===3,'cancel reset')
      el('minLengthValue').focus();edit('minLengthValue',0);el('minLengthValue').blur()
      check(+el('minLengthValue').value===20,'typed clamp')
      click('reset');click('apply')
      check(stored===JSON.stringify(NeedleDrop.defaults)&&!draws.length,'reset')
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
      check(mode()==='fall'&&draws.length===1&&draws[0].length===720,'toss')
      point(0,-.9);entries[0].click();el('counts').children[2].click()
      check(el('inlet').textContent==='11'&&el('counts').children[1].disabled,'lock')
      tick(14);click('action')
      click('tune')
      check(el('tune').disabled&&el('settings').hidden,'paused settings lock')
      const n=el('landed').textContent
      tick(60)
      check(+n>0&&+n<180&&el('landed').textContent===n&&queue.size===0,'pause')
      click('action');tick(26)
      check(mode()==='trace'&&el('outlet').textContent==='–','trace')
      tick(23)
      check(el('guide').textContent.includes('11番→2番')&&el('guide').textContent.includes('8本越え'),'jump')
      fit()
      click('help')
      check(el('rules').open&&queue.size===0,'help')
      click('ok');click('action');tick(110)
      let index=0
      const board=NeedleDrop.toss(180,()=>draws[0][index++]/4294967296)
      const plan=NeedleDrop.follow(board,11)
      const result=el('board').getAttribute('aria-label')
      check(mode()==='done'&&Number(el('outlet').textContent)===plan.exit,'result')
      check(plan.exit===7&&plan.jumps===2&&result.includes('出口7番')&&el('guide').textContent.includes('計12本越え'),'fixed route')
      const initial=el('board').toDataURL()
      check(el('linked').textContent===String(board.bridges.length)&&el('landed').textContent==='180','counts')
      check(document.querySelectorAll('.won').length===1&&document.querySelector('.won').textContent===String(plan.exit),'highlight')
      fit();click('tune');edit('turns',0);edit('radius',75);click('cancel')
      check(initial===el('board').toDataURL()&&mode()==='done','cancel keeps result')
      click('inspect')
      check(el('inspect').getAttribute('aria-pressed')==='true','overlay')
      check(initial!==el('board').toDataURL(),'visible overlay')
      click('secondary');check(mode()==='fall'&&draws.length===1,'replay')
      tick(5);click('secondary')
      check(mode()==='done'&&el('board').getAttribute('aria-label')===result&&draws.length===1,'skip')
      check(initial===el('board').toDataURL(),'same replay pixels')
      click('action');click('action')
      check(el('chooser').open&&keys[0].getBoundingClientRect().width>=44,'chooser')
      keys[17].click();el('counts').children[0].click();click('action');click('secondary')
      check(mode()==='done'&&draws[1].length===360&&el('inlet').textContent==='18','new draw')
      el('counts').children[2].click();click('action');click('secondary')
      check(mode()==='done'&&draws.length===3&&draws[2].length===1080&&queue.size===0,'large draw')
      fit()
      deny=true
      click('tune');edit('turns',3);edit('radius',70);edit('minLength',100);edit('width',4);click('apply')
      check(mode()==='select'&&el('inlet').textContent==='18'&&draws.length===3,'edit after draw')
      click('action');click('secondary')
      const max=NeedleDrop.create({turns:3,radius:70,minLength:100,maxLength:100,width:4})
      let j=0
      const tuned=max.toss(270,()=>draws[3][j++]/4294967296)
      check(draws[3].length===810&&mode()==='done'&&+el('outlet').textContent===max.follow(tuned,18).exit&&
        +el('linked').textContent===tuned.bridges.length,'tuned draw')
      click('tune');check(+el('turns').value===3&&writes.length===2,'unavailable storage')
      document.title='NEEDLE PASS'
    }catch(e){document.title='ERROR '+e.message}
  </script>`
  const fixture=bundle().replace('<body>','<body>'+before)
  writeFileSync(page,fixture.replace('</body>',after+'</body>'))
  for(const size of ['1440,900','1280,720','768,1024','360,768','390,720','840,460']){
    const title=run(size,'--dump-dom').match(/<title>(.*?)<\/title>/)?.[1]
    assert.equal(title,'NEEDLE PASS',size+' '+title)
  }
  for(const [size,name,body] of [['1440,900','start',''],
    ['1280,800','settings',"<script>click('tune');edit('turns',1.65);edit('minLength',38);edit('maxLength',86);edit('width',3)</script>"],
    ['390,844','mobile',"<script>click('tune');edit('turns',2.25);edit('radius',94)</script>"],
    ['1280,800','trace',
    "<script>el('entries').children[10].click();click('action');tick(62)</script>"],['390,844','done',
    "<script>el('entries').children[10].click();click('action');click('secondary')</script>"]]){
    const file=join(capture,'needle-'+name+'.png')
    writeFileSync(page,fixture.replace('</body>',body+'</body>'))
    run(size,'--screenshot='+file,'--timeout=5000','--run-all-compositor-stages-before-draw')
    assert.ok(statSync(file).size>9000)
  }
})
