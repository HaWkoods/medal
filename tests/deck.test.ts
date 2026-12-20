import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {OUTER,INNER,RADIUS,laneHeight} from '../apps/web/prism/physics.js'
import '../parts/pocket/profile.js'
import '../parts/deck/deck.js'
import '../parts/deck/studio.js'
import {bundle} from '../parts/deck/bundle.mjs'

const {spec,lane,gauge,build}=globalThis.PrismDeck
const {initial,frame,views}=globalThis.DeckStudio
const near=(a:number,b:number,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' / '+b)

test('盤面 • 実装済みの勾配、外壁、前作の取付寸法、比較球の接地',()=>{
  assert.equal(spec.edge-globalThis.PrismPocket.spec.outer,1)
  assert.equal(spec.seat,globalThis.PrismPocket.spec.base)
  for(const [inner,track,start,wall] of [[false,OUTER,spec.edge,spec.wall],[true,INNER,spec.innerEdge,spec.innerWall]]){
    near(wall,1000*(track.wall+RADIUS))
    for(let r=start;r<=wall;r++)near(lane(r,inner),1000*laneHeight(track,r*.001))
  }
  for(let k=0;k<24;k++){
    const [x,y,z]=gauge(k*Math.PI/12),r=Math.hypot(x,y)
    const d=Math.hypot(1,spec.slope)
    near((z-lane(r))/d,spec.ballRadius)
    const contact=r+spec.ballRadius*spec.slope/d
    assert.ok(contact>spec.edge&&contact<spec.wall)
    near(lane(contact),z-spec.ballRadius/d)
    near(spec.wall-r-spec.ballRadius,4)
  }
})

test('盤面 • 表示品質によらず走路、照明、収納部と比較球の形状を保つ',()=>{
  for(const compact of [false,true]){
    const {vertices:v,indices,groups}=build(compact)
    assert.ok(v.every(Number.isFinite)&&indices.every(i=>i<v.length/11))
    let end=0
    for(const name of ['base','bed','rail','pockets','ball','floor']){
      const g=groups[name]
      assert.equal(g.start,end)
      assert.ok(g.count>0&&g.count%3===0)
      end+=g.count
    }
    assert.equal(end,indices.length)
    let top=0,outer=0,inner=0,rim=0,base=0
    const lights=new Set<number>()
    for(let i=0;i<v.length;i+=11){
      const x=v[i],y=v[i+1],z=v[i+2],r=Math.hypot(x,y),mat=v[i+9]
      near(Math.hypot(v[i+3],v[i+4],v[i+5]),1,1e-5)
      if(mat===4)continue
      rim=Math.max(rim,r)
      base=Math.min(base,z)
      if(mat===5&&r>420){
        lights.add((Math.round(Math.atan2(x,y)*48/Math.PI)+96)%96)
      }
      if(mat===6||mat===7){
        near(z,lane(r,mat===7),1e-4)
        if(mat===6)outer++
        else inner++
      }
      if(mat===0)top=Math.max(top,r)
      if(mat===3)near(Math.hypot(x,y,z),23,1e-4)
    }
    near(rim,spec.outer,1e-4)
    near(base,spec.base)
    assert.ok(outer&&inner)
    near(top,350,1e-4)
    assert.equal(lights.size,spec.lamps)
    console.log('deck',compact?'compact':'fine','triangles',groups.floor.start/3,
      'w/o cartridge and ball',groups.pockets.start/3)
  }
})

test('盤面 • リセット、組み付け、分解と表示範囲。単体版は通信や抽選を含まない',()=>{
  for(const [w,h] of [[1280,600],[390,628],[844,288]]){
    for(const mode of ['full','layers'])for(const pockets of [false,true]){
      const [yaw,tilt]=views[mode],s={...initial(),mode,pockets,tilt,yaw}
      const a=frame(s,w,h)
      assert.deepEqual(a,frame(s,w,h))
      assert.deepEqual(a.light,frame({...s,yaw:2},w,h).light)
      assert.deepEqual(a.eye,frame({...s,angle:1},w,h).eye)
      assert.notDeepEqual(a.light,frame({...s,angle:1},w,h).light)
      near(a.shifts.ball[2]-a.shifts.bed[2],gauge(s.azimuth)[2])
      if(mode==='layers'){
        assert.ok(a.shifts.rail[2]>a.shifts.bed[2]+60)
        if(pockets)assert.ok(a.shifts.rail[2]>a.shifts.pockets[2]+30)
      }else assert.equal(a.shifts.rail[2],0)
      for(const [r,z] of [[466,52+a.shifts.rail[2]],[394,-112]]){
        for(let k=0;k<360;k++){
          const t=k*Math.PI/180,x=r*Math.sin(t),y=r*Math.cos(t)
          const dot=(i:number)=>x*a.eye[i]+y*a.eye[i+1]+(z-a.target[2])*a.eye[i+2]
          const d=a.view[2]-dot(6)
          assert.ok(Math.abs(dot(0)*a.view[0]/d)<.94)
          assert.ok(Math.abs(dot(3)*a.view[1]/d+a.pan)<.89)
        }
      }
    }
  }
  assert.doesNotMatch(bundle(),/\bsrc=|rel="stylesheet"|fetch\(|WebSocket|localStorage|sessionStorage|\/api\/|\/apps\//)
})

const chrome=process.env.DECK_CHROME||(process.env.GITHUB_ACTIONS?'google-chrome':'')
test('盤面 • 単一HTMLでの接写、着脱、比較球、照明、分解、回転と表示幅',
  {skip:!chrome,timeout:260000},t=>{
  const dir=mkdtempSync(join(tmpdir(),'deck-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const page=join(dir,'deck.html')
  const capture=resolve('screenshots')
  mkdirSync(capture,{recursive:true})
  function run(size:string,...args:string[]){
    const user=mkdtempSync(join(dir,'profile-'))
    const result=spawnSync(chrome,['--headless','--disable-background-networking','--no-first-run',
      '--user-data-dir='+user,'--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--window-size='+size,'--force-device-scale-factor=1',...args,pathToFileURL(page).href],
      {encoding:'utf8',maxBuffer:6e6,timeout:58000})
    if(result.error)throw result.error
    assert.equal(result.status,0,result.stderr.slice(-1200))
    return result.stdout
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
      const read=t=>{
        tick(t)
        if(!gl||gl.getError()!==0||!el('error').hidden)throw Error(el('error').textContent||'WebGL')
        const c=document.createElement('canvas')
        c.width=180;c.height=104
        const ctx=c.getContext('2d')
        ctx.drawImage(canvas,0,0,180,104)
        return ctx.getImageData(0,0,180,104).data
      }
      const diff=(a,b)=>a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0)/a.length
      const initial=read(100)
      el('pockets').click()
      const bare=read(116)
      el('pockets').click()
      mode('lane')
      const lane=read(132)
      el('led').click()
      const dark=read(148)
      el('ball').click()
      const blank=read(164)
      el('angle').value='53'
      el('angle').dispatchEvent(new Event('input'))
      const moved=read(180)
      mode('layers')
      const stack=read(196)
      el('plus').click()
      const zoom=read(212)
      el('turn').click()
      tick(228)
      const spin=read(297)
      for(let i=0;i<6;i++)tick(370+i*64)
      if(canvas.width*canvas.height>362000||gl.getError()!==0)throw Error('adaptive scale')
      el('reset').click()
      const back=read(800)
      document.title='DECK '+JSON.stringify([diff(initial,bare),diff(lane,dark),diff(dark,blank),
        diff(blank,moved),diff(moved,stack),diff(stack,zoom),diff(zoom,spin),diff(initial,back)])
    }catch(err){document.title='ERROR '+err}
    </script>`
  writeFileSync(page,bundle().replace('<body>','<body>'+before).replace('</body>',after+'</body>'))
  const result=run('1024,720','--dump-dom').match(/<title>(.*?)<\/title>/)?.[1]||''
  console.log(result)
  assert.ok(result.startsWith('DECK '),result)
  const [remove,led,ball,light,stack,zoom,spin,reset]=JSON.parse(result.slice(5))
  assert.ok(remove>2&&led>.28&&ball>.25&&light>1&&stack>5&&zoom>2&&spin>.1&&reset<1.4)
  for(const [size,mode] of [['1320,800','full'],['390,844','full'],['1160,760','lane']]){
    const name=join(capture,'deck-'+size.split(',')[0]+'.png')
    const preset=mode==='full'?'':'<script>document.querySelector("[data-mode=lane]").click()</script>'
    writeFileSync(page,bundle().replace('</body>',preset+'</body>'))
    rmSync(name,{force:true})
    run(size,'--screenshot='+name,'--timeout=13000','--run-all-compositor-stages-before-draw')
    assert.ok(readFileSync(name).length>12000)
  }
})
