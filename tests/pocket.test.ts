import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,rmSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import '../parts/pocket/profile.js'
import '../parts/pocket/studio.js'
import {bundle} from '../parts/pocket/bundle.mjs'

const part=globalThis.PrismPocket

test('ポケット単体 • 開口、低い入口、仕切りと縁の厚み',()=>{
  const {orbit,throat,round,pitch,ballRadius}=part.spec
  assert.equal(2*throat,62)
  assert.equal(round,6.8)
  assert.equal(2*ballRadius,46)
  assert.ok(throat+round<orbit*Math.sin(pitch/2))
  assert.ok(part.height(0,41)<2)
  assert.equal(part.height(0,-44),18)
  const top=part.height(342*Math.sin(pitch/2),342*Math.cos(pitch/2)-orbit)
  assert.ok(top>=26.99&&top<=27)
  assert.throws(()=>part.build(7),RangeError)
})

test('ポケット単体 • 3通りの組み方で筒を塞がず、表示を切り替えても寸法を保つ',()=>{
  for(const count of [1,3,24])for(const compact of [false,true]){
    const {vertices:v,indices,ball,solid,part:body}=part.build(count,true,compact)
    assert.ok(body>0 && body<solid)
    assert.equal(v.length%11,0)
    assert.equal(solid,indices.length-6)
    assert.equal(solid%3,0)
    assert.ok(indices.every(i=>i<v.length/11))
    assert.ok(v.every(Number.isFinite))
    const holes=new Set<number>()
    let clear=Infinity
    for(let i=0;i<v.length;i+=11){
      const [x,y,z,nx,ny,nz]=v.subarray(i,i+6)
      assert.ok(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-5)
      if(v[i+9]!==0)continue
      const k=Math.round(Math.atan2(x,y)/part.spec.pitch)
      const a=k*part.spec.pitch
      const r=Math.hypot(x-305*Math.sin(a),y-305*Math.cos(a))
      assert.ok(r>=31-.0001)
      if(Math.abs(r-31)<.0001)holes.add((k+24)%24)
      clear=Math.min(clear,Math.hypot(x-ball[0],y-ball[1],z-ball[2]))
    }
    assert.equal(holes.size,count)
    assert.ok(clear>=23&&clear<23.1)
    console.log('pocket',count,compact?'compact':'fine','triangles with gauge',solid/3,'nearest vertex (mm)',clear)
  }
})

test('ポケット単体 • 視点と光源を独立して動かし、同じ条件で元の投影に戻る',()=>{
  const frame=s=>globalThis.PocketStudio.frame(s,1280,720)
  const state=Object.freeze({yaw:0,tilt:.5,angle:-1,count:3,spin:0,zoom:1})
  const first=frame(state)
  const rotated=frame({...state,yaw:.8})
  const lamp=frame({...state,angle:1})
  assert.deepEqual(first.light,rotated.light)
  assert.deepEqual(first.eye,lamp.eye)
  assert.notDeepEqual(first.light,lamp.light)
  assert.notDeepEqual(first.eye,rotated.eye)
  assert.deepEqual(frame(state),first)
  assert.doesNotMatch(bundle(),/\bsrc=|fetch\(|WebSocket|localStorage|sessionStorage|\/api\/|\/apps\//)
})

// No driver or web server required. CI uses the runner's installed Chrome.
const chrome=process.env.POCKET_CHROME||(process.env.GITHUB_ACTIONS?'google-chrome':'')
test('ポケット単体 • オフラインHTML、反射の変化、球、全周、画面幅と操作',
  {skip:!chrome,timeout:120000},t=>{
  const dir=mkdtempSync(join(tmpdir(),'pocket-test-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const page=join(dir,'standalone.html')
  const file=pathToFileURL(page).href
  const capture=resolve('screenshots')
  mkdirSync(capture,{recursive:true})
  const run=(size:string,...args:string[])=>{
    const profile=mkdtempSync(join(dir,'chrome-'))
    const r=spawnSync(chrome,['--headless','--disable-background-networking','--no-first-run',
      '--user-data-dir='+profile,'--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--window-size='+size,'--force-device-scale-factor=1',...args,file],
      {encoding:'utf8',maxBuffer:6e6,timeout:38000})
    if(r.error)throw r.error
    assert.equal(r.status,0,r.stderr.slice(-1600))
    return r.stdout
  }
  // Tick exactly one requested frame per step so the canvas readback happens
  // before the browser releases its drawing buffer.
  const before=`<script>
    const queue=new Map()
    let id=0
    window.requestAnimationFrame=f=>{queue.set(++id,f);return id}
    window.cancelAnimationFrame=id=>queue.delete(id)
    const tick=t=>{const fs=[...queue.values()];queue.clear();fs.forEach(f=>f(t))}
    </script>`
  const after=`<script>
    try{
      const el=id=>document.getElementById(id),canvas=el('part')
      const gl=canvas.getContext('webgl2')
      function read(t) {
        tick(t)
        if(!gl || gl.getError()!==0 || !el('error').hidden)throw Error('WebGL')
        const c=document.createElement('canvas')
        c.width=172;c.height=96
        const g=c.getContext('2d')
        g.drawImage(canvas,0,0,172,96)
        return g.getImageData(0,0,172,96).data
      }
      const diff=(a,b)=>a.reduce((sum,x,i)=>sum+Math.abs(x-b[i]),0)/a.length
      el('angle').dispatchEvent(new Event('input'))
      const first=read(100)
      el('angle').value='62'
      el('angle').dispatchEvent(new Event('input'))
      const light=read(116)
      el('ball').click()
      const gauge=read(132)
      document.querySelector('[data-count="24"]').click()
      const ring=read(148)
      el('turn').click()
      tick(164)
      const spin=read(234)
      el('turn').click()
      document.querySelector('[data-count="1"]').click()
      const single=read(250)
      el('plus').click()
      const zoom=read(266)
      document.querySelector('[data-count="3"]').click()
      el('reset').click()
      const back=read(282)
      el('turn').click()
      for(let i=0;i<7;i++)tick(360+64*i)
      if(canvas.width*canvas.height>362000||gl.getError()!==0)throw Error('detail')
      document.title='RESULT '+JSON.stringify([diff(first,light),diff(light,gauge),
        diff(gauge,ring),diff(spin,ring),diff(single,zoom),diff(first,back)])
    }catch(e){document.title='ERROR '+e}
    </script>`
  writeFileSync(page,bundle().replace('<body>','<body>'+before).replace('</body>',after+'</body>'))
  const result=run('1040,738','--dump-dom').match(/<title>(.*?)<\/title>/)?.[1]||''
  console.log(result)
  assert.ok(result.startsWith('RESULT '),result)
  const [light,gauge,ring,spin,zoom,reset]=JSON.parse(result.slice(7))
  assert.ok(light>1&&gauge>.3&&ring>4&&spin>.15&&zoom>1&&reset<1.2)
  writeFileSync(page,bundle())
  for(const size of ['1320,800','390,844']){
    const target=join(capture,'pocket-'+size.split(',')[0]+'.png')
    // Let the compositor and embedded typeface finish on a real clock. A
    // virtual time limit can stall while the GPU process is loading.
    rmSync(target,{force:true})
    run(size,'--screenshot='+target,'--timeout=12000','--run-all-compositor-stages-before-draw')
    assert.ok(existsSync(target)&&readFileSync(target).length>12000,'Missing screenshot at '+size)
  }
})
