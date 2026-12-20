import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import '../parts/pocket/profile.js'
import '../parts/deck/deck.js'
import '../parts/deck/studio.js'
import '../parts/machine/contact.js'
import '../parts/machine/solver.js'
import '../parts/machine/lacquer.js'
import '../parts/machine/assembly.js'
import {bundle} from '../parts/machine/bundle.mjs'

const M=globalThis.PrismMachine,R=globalThis.PrismRoll,kit=M.create()
const close=(x:number,y:number,eps=1e-6)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y)
const tau=2*Math.PI

test('単体抽選機 • 部品01の成形面と開口を使い、2つの回転体を台から独立させる',()=>{
  const skin=kit.surface()
  assert.ok(skin.triangles>4000)
  assert.equal(skin.nearest(0,305,0,23),null)
  const near=skin.nearest(0,345,24,23)
  assert.ok(near&&near.z>22&&near.z<23)
  const a=Math.PI/24
  assert.ok(skin.nearest(342*Math.sin(a),342*Math.cos(a),49,23))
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
      }
      if(!inside){
        const index=a.frames.findIndex(f=>f.kind==='divider')
        if(index>=0&&a.frames.slice(index).some(f=>Math.hypot(f.x,f.y)>378))rebounds++
      }
    }
    if(!inside)assert.ok(rebounds>0)
    console.log('machine',inside?'inner':'outer',{count,changed,rebounds,slowest})
  }
  assert.throws(()=>R.simulate(skin,{speed:NaN}),RangeError)
  assert.throws(()=>R.simulate(skin,{speed:1550},.25),RangeError)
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
  {skip:!chrome,timeout:300000},t=>{
  const dir=mkdtempSync(join(tmpdir(),'machine-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const page=join(dir,'machine.html'),capture=resolve('screenshots')
  mkdirSync(capture,{recursive:true})
  function run(size:string,...args:string[]){
    const user=mkdtempSync(join(dir,'profile-'))
    const r=spawnSync(chrome,['--headless','--disable-background-networking','--no-first-run',
      '--user-data-dir='+user,'--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--window-size='+size,'--force-device-scale-factor=1',...args,pathToFileURL(page).href],
      {encoding:'utf8',maxBuffer:6e6,timeout:78000})
    if(r.error)throw r.error
    assert.equal(r.status,0,r.stderr.slice(-1200))
    return r.stdout
  }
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
      check(el('status').textContent.includes('番に入球'),'outer')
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
    rmSync(name,{force:true})
    run(String(size),'--screenshot='+name,'--timeout=12500','--run-all-compositor-stages-before-draw')
    assert.ok(readFileSync(name).length>15000)
  }
})
