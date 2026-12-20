import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partBrowser} from './part-browser.ts'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import '../parts/pocket/profile.js'
import '../parts/deck/deck.js'
import '../parts/deck/studio.js'
import '../parts/machine/contact.js'
import '../parts/machine/solver.js'
import '../parts/machine/lacquer.js'
import '../parts/machine/assembly.js'
import {bundle} from '../parts/machine/bundle.mjs'
import {inspect,outerSupport} from '../parts/machine/verify.mjs'

const M=globalThis.PrismMachine,R=globalThis.PrismRoll,kit=M.create()
const close=(x:number,y:number,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y)
const tau=2*Math.PI

test('単体抽選機 • コの字の背と奥の壁は高く、両腕の手前と開口部は低い',()=>{
  const skin=kit.surface()
  assert.ok(skin.triangles>4000)
  assert.equal(skin.nearest(0,305,0,23),null)
  close(skin.top,46)
  const near=skin.nearest(0,345,29,23)
  assert.ok(near&&!near.collar&&near.z>19&&near.z<23)
  const a=Math.PI/24
  for(const sign of [1,-1]){
    const seam=(r:number,z:number)=>skin.nearest(sign*r*Math.sin(a),r*Math.cos(a),z,23)
    assert.ok(seam(302,67)?.collar)
    assert.equal(seam(302,70),null)
    // Both arms now continue past the former 351 mm edge of the lane.
    assert.ok(seam(338,28)?.collar)
    assert.ok(seam(361,33)?.collar)
    assert.equal(seam(361,36),null)
  }
  assert.ok(skin.nearest(0,265,68,23)?.collar)
  assert.equal(skin.nearest(0,265,70,23),null)
  assert.equal(skin.nearest(0,329,30,23),null)
  close(R.lane(351),9.89)
  close(R.lane(R.track(false).lo),14.03)
  close(R.lane(156,true),0)
  close(globalThis.PrismDeck.lane(351),2.09)
  for(const compact of [true,false]){
    const mesh=kit.model(compact)
    let end=0
    for(const name of ['base','bed','rotor','hub','rail','pockets','ball','floor']){
      const g=mesh.groups[name]
      assert.ok(g.count>0&&g.count%3===0)
      assert.equal(g.start,end)
      end+=g.count
    }
    assert.equal(end,mesh.indices.length)
  }
  assert.equal(kit.surface(),skin)
  assert.doesNotMatch(bundle(),/\bsrc=|rel="stylesheet"|fetch\(|WebSocket|localStorage|sessionStorage|\/api\/|\/apps\//)
})

test('単体抽選機 • 走路側へ張り出した縁は精細・軽量表示と衝突面で一致する',()=>{
  const {lo,orbit,throat}=R.track(false)
  assert.deepEqual([lo,orbit,throat],[369,305,31])
  assert.equal(kit.laneEdge,lo)
  const half=Math.PI/24,s=Math.sin(half),c=Math.cos(half)
  for(const compact of [false,true]){
    const v=kit.model(compact).vertices
    let nose=0,base=0,lane=Infinity,left=0,right=0
    for(let i=0;i<v.length;i+=11){
      const x=v[i],y=v[i+1],kind=v[i+9],r=Math.hypot(x,y)
      if(kind===6)lane=Math.min(lane,r)
      if(kind===0)base=Math.max(base,r)
      if(kind!==12)continue
      nose=Math.max(nose,r)
      const along=x*s+y*c,across=x*c-y*s
      if(Math.abs(along-346)<.01&&Math.abs(across)<35){
        left=Math.min(left,across)
        right=Math.max(right,across)
      }
    }
    close(lane,lo,.001)
    close(base,lo-1,.001)
    close(nose,lo-2,.001)
    close(left,-21,.001)
    close(right,21,.001)
  }
  // Touch the new tip from the lane. A query just beyond its radius
  // excludes both the underlying apron and the original short nose.
  const r=lo-2,z=R.lane(r)-2.6
  const q=kit.surface().nearest((r+.3)*s,(r+.3)*c,z,.4)
  assert.ok(q?.collar)
  close(Math.sqrt(q.d2),.3,.001)
  assert.equal(kit.surface().nearest((r+1)*s,(r+1)*c,z,.4),null)
})

test('単体抽選機 • 初速の両端と途中での接触、回転、入球、刻みの比較',()=>{
  const skin=kit.surface()
  const count=24
  for(const inside of [false,true]){
    const ring=R.track(inside)
    let changed=0,rebounds=0,slowest=0
    for(let j=0;j<count;j++){
      const input={phase:j*2.4567,speed:ring.low+(ring.high-ring.low)*j/(count-1),inside}
      const a=R.simulate(skin,input),b=R.simulate(skin,input,R.step/2)
      if(a.hole!==b.hole)changed++
      for(const shot of [a,b]){
        assert.ok(shot.hole>=0&&shot.hole<ring.holes)
        assert.ok(shot.duration>1&&shot.duration<R.limit)
        slowest=Math.max(slowest,shot.duration)
        const end=shot.frames.at(-1),theta=input.phase+shot.duration*ring.motor+tau*shot.hole/ring.holes
        const gap=Math.hypot(end.x-ring.orbit*Math.sin(theta),end.y-ring.orbit*Math.cos(theta))
        assert.ok(end.z<=-30&&gap<=ring.throat-23+1e-5)
        assert.ok(shot.frames.at(-2).z> -30)
        close(shot.frames[0].speed,input.speed)
        const axis=shot.frames[0]
        assert.ok(shot.frames.slice(1,56).some(p=>Math.hypot(
          p.ax-axis.ax,p.ay-axis.ay,p.az-axis.az)>.25))
        for(let f=0;f<shot.frames.length;f+=13){
          const {x,y,z,ax,ay,az}=shot.frames[f]
          assert.ok(Math.hypot(x,y)<=ring.wall-23+.001&&Number.isFinite(z))
          close(Math.hypot(ax,ay,az),1)
        }
        if(!inside){
          const m=inspect(shot)
          assert.ok(!m.overWall&&!m.overHole)
          if(shot===a&&m.bounces>=2)rebounds++
        }
      }
    }
    if(!inside)assert.ok(rebounds>=6)
    console.log('machine',inside?'inner':'outer',{count,changed,rebounds,slowest})
  }
  assert.throws(()=>R.simulate(skin,{speed:NaN}),RangeError)
  assert.throws(()=>R.simulate(skin,{speed:1550},.25),RangeError)
})

test('単体抽選機 • 入口に深く沈んだ球が縁に当たり、走路に戻らず隣の筒へ落ちる',()=>{
  const s=M.initial(),skin=kit.surface()
  M.launch(s,skin)
  const shot=s.shot,trace=inspect(shot)
  assert.ok(trace.escaped&&trace.adjacent&&trace.direct&&!trace.returned)
  assert.ok(trace.fromHit>.75&&trace.finish>.7&&trace.bounces>=2)
  assert.ok(trace.longestRide>.4)
  const before=trace.visits.at(-2),after=trace.visits.at(-1)
  assert.equal(before.id,11)
  assert.equal(after.id,10)
  assert.ok(before.impact>500&&before.low<18&&before.riseTo>32)
  assert.ok(before.furthest<R.track(false).lo)
  assert.ok(before.start<before.lowAt&&before.lowAt<after.start)
  M.seek(s,before.lowAt)
  close(M.current(s).z,before.low)
  assert.equal(M.result(s),-1)
  M.seek(s,after.start)
  assert.equal(M.result(s),-1)
  M.seek(s,s.duration)
  assert.equal(M.result(s),after.id)
  // Rotate the same launch so the transfer crosses the 24/1 seam.
  const rotated=R.simulate(skin,{...shot.input,azimuth:shot.input.azimuth+13*tau/24})
  assert.equal(rotated.hole,23)
  assert.ok(inspect(rotated).direct)
  close(rotated.duration,shot.duration)
})

test('単体抽選機 • 縁の上で支えられたまま転がる球と、走路まで戻る球を分ける',()=>{
  const skin=kit.surface()
  const shot=R.simulate(skin,{speed:1570})
  const trace=inspect(shot)
  assert.ok(trace.longestRide>.85&&trace.finish>1.3&&trace.transfer)
  const phase=shot.input.phase,motor=R.track(false).motor
  let first,span=0
  for(const p of shot.frames){
    if(!p.onRim){first=undefined;continue}
    const t=phase+motor*p.t,c=Math.cos(t),s=Math.sin(t)
    const x=c*p.x-s*p.y,y=s*p.x+c*p.y
    first??={t:p.t,x,y}
    if(p.t-first.t>.12)span=Math.max(span,Math.hypot(x-first.x,y-first.y))
  }
  assert.ok(span>30)
  assert.ok(outerSupport(shot,skin)>355)
  assert.equal(trace.back,false)
  const back=R.simulate(skin,{speed:1600})
  const m=inspect(back),v=m.visits[0]
  assert.ok(m.escaped&&m.returned&&!m.direct)
  assert.ok(v.low<21&&v.riseTo>55&&v.furthest>385)
  assert.ok(back.frames.some(p=>p.t>v.lowAt&&p.t<m.visits[1].start&&Math.hypot(p.x,p.y)>385))
  assert.equal(v.id,9)
  assert.equal(back.hole,7)
  const adjacent=inspect(R.simulate(skin,{speed:1560,phase:13*(tau/24)/100}))
  assert.ok(adjacent.returned&&adjacent.adjacent&&!adjacent.direct)
  assert.ok(adjacent.visits[0].low<18&&adjacent.visits[0].furthest>400)
  // A return can also bring the same mouth back under the ball.
  const same=inspect(R.simulate(skin,{speed:1540,phase:(tau/24)/100}))
  assert.ok(same.returned&&!same.adjacent)
  assert.equal(same.visits[0].id,same.visits.at(-1).id)
})

test('単体抽選機 • 壁と先端に同時に触れる位置で成形面にめり込まない',()=>{
  const skin=kit.surface(),phase=tau*(11*.0639773%1)
  const shot=R.simulate(skin,{speed:1295,phase})
  const pitch=tau/24
  let contacts=0
  for(const p of shot.frames){
    if(Math.hypot(p.x,p.y)>R.track(false).lo+23||p.z< -8)continue
    const angle=phase+p.t*R.track(false).motor
    const i=Math.round((Math.atan2(p.x,p.y)-angle)/pitch)
    for(const j of [i-1,i,i+1]){
      const t=angle+j*pitch,c=Math.cos(t),s=Math.sin(t)
      const q=skin.nearest(c*p.x-s*p.y,s*p.x+c*p.y,p.z,23.001)
      if(!q)continue
      assert.ok(Math.sqrt(q.d2)>22.999)
      if(q.collar)contacts++
    }
  }
  assert.ok(contacts>0)
})

test('単体抽選機 • 縁のスロー再生では記録だけを読み、次の投球で元の表示に戻す',()=>{
  for(const inside of [false,true]){
    const s=M.initial()
    M.route(s,inside)
    M.camera(s,'overhead')
    s.rate=.5
    M.launch(s,kit.surface())
    const original=s.shot
    M.seek(s,s.duration)
    const end=M.frame(s,1000,600)
    M.review(s)
    assert.equal(s.mode,'follow')
    assert.equal(s.rate,.25)
    assert.equal(s.status,'playing')
    assert.ok(s.t>0&&s.t<inspect(original).visits[0].start)
    assert.equal(s.shot,original)
    assert.equal(M.result(s),-1)
    M.seek(s,s.duration)
    assert.equal(M.result(s),original.hole)
    M.review(s)
    M.seek(s,s.duration)
    M.launch(s,kit.surface())
    assert.equal(s.rate,.5)
    assert.equal(s.mode,'overhead')
    assert.deepEqual(M.frame(s,1000,600).phases,end.phases)
  }
})

test('単体抽選機 • 追尾と速度変更は軌道に影響せず、再生・巻き戻し・次の球で位相が合う',()=>{
  const s=M.initial()
  for(const inside of [false,true]){
    M.route(s,inside)
    M.launch(s,kit.surface())
    const original=s.shot
    const before=M.frame(s,1080,600)
    M.seek(s,1.271)
    const x=M.frame(s,1080,600)
    assert.notDeepEqual(x.ball,before.ball)
    assert.notDeepEqual(x.axis,before.axis)
    assert.deepEqual(x.light,before.light)
    assert.ok(x.phases.pockets>before.phases.pockets&&x.phases.rotor<before.phases.rotor)
    M.camera(s,'follow')
    s.rate=.25
    const view=M.frame(s,390,550)
    assert.deepEqual(view.ball,x.ball)
    assert.deepEqual(view.phases,x.phases)
    assert.deepEqual(view.shifts.base,[0,0,0])
    M.seek(s,s.shot.duration-.01)
    assert.equal(M.result(s),-1)
    M.seek(s,s.duration)
    assert.equal(M.result(s),s.shot.hole)
    const done=M.frame(s,1080,600)
    assert.ok(!done.visible&&done.mark[2]>0)
    M.replay(s)
    assert.equal(s.shot,original)
    assert.equal(s.status,'playing')
    M.seek(s,1.271)
    assert.deepEqual(M.frame(s,1080,600).ball,x.ball)
    assert.equal(M.result(s),-1)
    M.seek(s,s.duration)
    M.launch(s,kit.surface())
    assert.deepEqual(M.frame(s,1080,600).phases,done.phases)
  }
})

const chrome=process.env.MACHINE_CHROME||(process.env.GITHUB_ACTIONS?'google-chrome':'')
test('単体抽選機 • Chromeで外周・内周発射、停止、巻き戻し、追尾、再生を確認',
  {skip:!chrome,timeout:340000},t=>{
  const dir=mkdtempSync(join(tmpdir(),'machine-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const page=join(dir,'machine.html'),capture=resolve('screenshots')
  mkdirSync(capture,{recursive:true})
  const run=partBrowser(chrome,page)
  const before=`<script>
    const queue=new Map()
    let number=0
    window.requestAnimationFrame=f=>{queue.set(++number,f);return number}
    window.cancelAnimationFrame=id=>queue.delete(id)
    const tick=t=>{const fs=[...queue.values()];queue.clear();fs.forEach(f=>f(t))}
    </script>`
  const after=`<script>
    try{
      const el=id=>document.getElementById(id),canvas=el('part'),gl=canvas.getContext('webgl2')
      const mode=id=>document.querySelector('[data-mode="'+id+'"]').click()
      const click=id=>el(id).click()
      const set=(id,v,name='input')=>{el(id).value=v;el(id).dispatchEvent(new Event(name))}
      const check=(b,msg)=>{if(!b)throw Error(msg)}
      const read=t=>{
        tick(t)
        check(gl&&gl.getError()===0&&el('error').hidden,el('error').textContent||'WebGL')
        const c=document.createElement('canvas')
        c.width=184;c.height=102
        const ctx=c.getContext('2d')
        ctx.drawImage(canvas,0,0,184,102)
        return ctx.getImageData(0,0,184,102).data
      }
      const diff=(a,b)=>a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0)/a.length
      const first=read(100)
      click('action')
      tick(120)
      const moving=read(320)
      click('action')
      check(document.body.dataset.state==='paused'&&el('elapsed').textContent==='0.20 s','pause')
      const paused=read(340)
      set('rate',.25,'change')
      click('action')
      tick(400);tick(600)
      check(el('elapsed').textContent==='0.25 s','slow')
      mode('follow')
      set('seek',1.5)
      const follow=read(620)
      set('seek',Number(el('seek').max)-.36)
      const drop=read(660)
      set('seek',el('seek').max)
      read(680)
      check(el('status').textContent.includes('11 番に入球'),'outer')
      check(!el('review').hidden,'close-up available')
      click('review')
      check(el('review').hidden&&el('rate').value==='0.25'&&document.body.dataset.mode==='follow','review')
      check(Number(el('seek').value)>0&&document.body.dataset.state==='playing','review time')
      click('replay')
      check(el('elapsed').textContent==='0.00 s','replay')
      set('seek',1.5)
      const again=read(700)
      document.querySelector('[data-track="inner"]').click()
      check(el('speed').value==='980','track')
      set('speed',1000)
      click('action')
      set('seek',el('seek').max)
      read(720)
      check(el('status').textContent.includes('内周')&&el('status').textContent.includes('入球'),'inner')
      click('reset')
      const original=read(740)
      document.title='MACHINE '+JSON.stringify([diff(first,moving),diff(follow,drop),diff(follow,again),
        diff(first,original),diff(moving,paused)])
    }catch(err){document.title='ERROR '+err}
    </script>`
  writeFileSync(page,bundle().replace('<body>','<body>'+before).replace('</body>',after+'</body>'))
  const result=run('844,640','--dump-dom').match(/<title>(.*?)<\/title>/)?.[1]||''
  console.log(result)
  assert.ok(result.startsWith('MACHINE '),result)
  const [moving,follow,again,reset,paused]=JSON.parse(result.slice(8))
  assert.ok(moving>1&&follow>6&&again<1.2&&reset<1.2&&paused<2)
  for(const [size,focus] of [['1320,800',false],['390,844',false],['1120,748',true]]){
    const name=join(capture,'machine-'+String(size).split(',')[0]+'.png')
    const preset=focus?`<script>
      document.querySelector('[data-mode="follow"]').click()
      document.getElementById('action').click()
      const bar=document.getElementById('seek')
      bar.value=Number(bar.max)-.40
      bar.dispatchEvent(new Event('input'))
      </script>`:''
    writeFileSync(page,bundle().replace('</body>',preset+'</body>'))
    run(String(size),'--screenshot='+name,'--timeout=12500','--run-all-compositor-stages-before-draw')
    assert.ok(readFileSync(name).length>15000)
  }
})
