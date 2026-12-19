import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {server} from '../apps/api/server.ts'
import {openStore} from '../packages/ledger/store.ts'
import {play, initial, advance, score, GATE, CHOICE, OUT, RING, INSIDE, RULES} from '../apps/web/prism/game.js'
import {trace} from '../apps/web/prism/wheel.js'
import {HOLD} from '../apps/web/prism/physics.js'

const out=RING.indexOf(OUT), star=RING.indexOf(GATE), selected=INSIDE.indexOf(CHOICE)
test('PRISM TIDE • 3球保護、星の上限、内周チョイス、終了条件',()=>{
  let s=initial()
  for(let i=0;i<3;i++)s=advance(s,out,null,1)
  assert.equal(s.end,false)
  assert.equal(advance(s,out,null,1).stopped,true)
  s=advance(initial(),star,selected,1)
  s=advance(s,out,null,1)
  assert.equal(s.guard,true)
  s=advance(s,star,selected,1)
  assert.equal(s.counts[1],2)
  s=advance(s,out,null,1)
  assert.ok(s.saved&&!s.guard&&!s.end)
  s=advance(s,out,null,1)
  assert.ok(s.stopped&&s.end)
  assert.throws(()=>advance(s,0,null,1),/finished/)
  s=initial()
  for(let i=0;i<39;i++)s=advance(s,0,null,1)
  assert.ok(!advance(s,out,null,1).perfect)
  assert.ok(advance(s,0,null,1).perfect)
})
test('PRISM TIDE • 全10ライン、チョイスと完走の配当は重複せず比例',()=>{
  const deck=Array.from({length:16},(_,i)=>i)
  const one=score(deck,[1,1,1,1,1],2,10)
  assert.equal(one.prize,4)
  const full=score(deck,[2,2,3,2,2],2,50,true)
  assert.equal(full.lines.length,10)
  assert.equal(full.grid,150)
  assert.equal(full.bonus,30)
  assert.equal(full.prize,430)
})
test('PRISM TIDE • 500プレイの軌跡と保存結果が一致する',()=>{
  let seed=20261220
  const sample=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
  let passages=0
  for(let i=0;i<500;i++){
    const round=play(sample,i%5,10)
    assert.equal(new Set(round.deck).size,16)
    let clock=0,inner=false
    for(const shot of round.shots) {
      const track=trace(shot,inner,clock)
      assert.ok(track&&track.length>2)
      assert.ok(track.every(p=>Number.isFinite(p.x+p.y+p.z)&&Math.hypot(p.x,p.y)<=(inner?.189:.386)+1e-8))
      clock+=shot.duration+HOLD
      inner=!inner&&RING[shot.hole]===GATE
      passages+=Number(inner)
    }
    assert.equal(inner,false)
  }
  assert.ok(passages>0)
})
test('PRISM TIDE • 原子的に精算。重複、版違い、改変、競合、別口座、照会で変化なし',t=>{
  const db=openStore(':memory:')
  t.after(()=>db.close())
  db.create('guest')
  db.create('someone')
  const cmd={kind:'prism',id:randomUUID(),version:1,rules:RULES,pick:2,stake:10}
  for(const property of [{prize:9999},{pick:5},{pick:-1},{pick:0.1},{rules:2},{stake:1},{stake:'10'}])
    assert.throws(()=>db.command('guest',{...cmd,...property}),/invalid/)
  const result=db.command('guest',cmd)
  assert.equal(result.balance,990+result.prism.prize)
  assert.deepEqual(db.command('guest',cmd),result)
  assert.deepEqual(db.prismReceipt('guest',cmd.id),result)
  assert.throws(()=>db.prismReceipt('someone',cmd.id),/missing/)
  assert.throws(()=>db.command('guest',{...cmd,pick:4}),/conflict/)
  assert.throws(()=>db.command('guest',{...cmd,id:randomUUID()}),/stale/)
  assert.deepEqual(db.snapshot('guest').history.map(x=>x.kind),['payout','stake','grant'])
  assert.equal(db.snapshot('guest').active,null)
  db.command('guest',{kind:'start',game:'rocket',rules:1,id:randomUUID(),version:3})
  assert.throws(()=>db.command('guest',{...cmd,version:4,id:randomUUID()}),/busy/)
})

test('PRISM TIDE • 盤面全列挙と状態遷移の確率の総和と完走率',async()=>{
  const {reference}=await import('../scripts/prism-model.js')
  const ref=reference()
  assert.ok(Math.abs(ref.total-1)<1e-12)
  assert.ok(Math.abs(ref.rate-.94529412838)<1e-9)
  assert.ok(Math.abs(ref.perfect-.00633992111)<1e-9)
})

test('PRISM TIDE • 同時送信とサーバー再起動後の結果照会で二重投入がない',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'prism-'))
  const file=join(dir,'park.db')
  const start=async()=>{
    const app=server(file)
    await new Promise<void>(resolve=>app.listen(0,'127.0.0.1',resolve))
    const address=app.address()
    if(!address||typeof address==='string')throw Error('listen')
    const origin='http://127.0.0.1:'+address.port
    const post=(path:string,body:object={},cookie='')=>fetch(origin+'/api/'+path,{
      method:'POST',headers:{'content-type':'application/json',origin,cookie},body:JSON.stringify(body)
    })
    return {post,stop:()=>new Promise<void>(resolve=>app.close(()=>resolve()))}
  }
  let api=await start()
  t.after(async()=>{await api.stop();rmSync(dir,{recursive:true,force:true})})
  const session=await api.post('session')
  const cookie=session.headers.get('set-cookie')!.split(';')[0]
  const cmd={kind:'prism',id:randomUUID(),version:1,rules:RULES,pick:4,stake:100}
  const records=await Promise.all([1,2].map(async()=> (await api.post('command',cmd,cookie)).json()))
  assert.deepEqual(records[0],records[1])
  const record=records[0]
  assert.equal(record.state.history.length,3)
  assert.equal(record.state.balance,900+record.receipt.prism.prize)
  await api.stop()
  api=await start()
  const lookup={id:cmd.id}
  assert.equal((await api.post('prism/receipt',lookup)).status,401)
  assert.deepEqual(await (await api.post('prism/receipt',lookup,cookie)).json(),record)
})
