import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openStore } from '../packages/ledger/store.ts'
import { server } from '../apps/api/server.ts'

function fixture(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(),'medal-'))
  const file = join(dir,'test.db')
  const db = openStore(file)
  db.create('A')
  t.after(()=>{ db.close(); rmSync(dir,{force:true,recursive:true}) })
  const state = () => db.snapshot('A')
  const send = (c: object) => db.command('A',{id:randomUUID(),version:state().version,...c})
  function play(game='reef') {
    const {round} = send({kind:'start',game,rules:1})
    send({kind:'finish',round})
  }
  return {db, state, send, file, play}
}
test('初回付与と同一要求は一度だけ。別筐体に残高を引き継ぐ', t => {
  const {db,state,send,play} = fixture(t)
  db.create('A')
  assert.equal(state().balance,1000)
  const c = {id:randomUUID(),kind:'start',game:'rocket',rules:1,version:1}
  const start = send(c)
  assert.deepEqual(send(c), start)
  assert.throws(()=>send({...c,game:'reef'}),/conflict/)
  assert.throws(()=>send({...c,id:randomUUID()}),/stale/)
  assert.throws(()=>send({kind:'start',game:'reef',rules:1}),/busy/)
  assert.equal(state().balance,990)
  const end = {id:randomUUID(),kind:'finish',round:start.round,version:2}
  assert.equal(send(end).balance,1015)
  send(end); send({...end,id:randomUUID()})
  assert.equal(state().balance,1015)
  play()
  assert.equal(state().balance,1005)
  assert.equal(state().history.length,5)
  assert.equal(state().history.reduce((n,r)=>n+Number(r.delta),0),1005)
})
test('残高不足・補充・精算前の補充禁止と履歴の整合',t=>{
  const {state,play,send} = fixture(t)
  assert.throws(()=>send({kind:'refill'}),/enough/)
  for(let i=0;i<99;i++) play()
  assert.equal(state().balance,10)
  assert.throws(()=>play(),/insufficient/)
  const {round} = send({kind:'start',game:'rocket',rules:1})
  assert.throws(()=>send({kind:'refill'}),/busy/)
  send({kind:'finish',round})
  const version=state().version
  send({kind:'refill',version})
  assert.throws(()=>send({kind:'refill',version}),/stale/)
  assert.equal(state().balance,100)
  assert.equal(state().history[0].delta,75)
})
test('他の口座・任意の払出額・未登録の筐体を拒否',t=>{
  const {db,send,state} = fixture(t)
  db.create('B')
  assert.throws(()=>send({kind:'start',rules:1,game:'fake'}),/invalid/)
  const {round}=send({kind:'start',game:'rocket',rules:1})
  assert.throws(()=>db.command('B',{id:randomUUID(),version:1,kind:'finish',round}),/missing/)
  assert.throws(()=>send({kind:'finish',round,payout:500}),/invalid/)
  assert.equal(db.snapshot('B').balance,1000)
  assert.equal(state().balance,990)
})
test('再起動しても進行中の盤面を復元、非対応版は一度だけ返還',t=>{
  const {file,send,state} = fixture(t)
  const {round}=send({kind:'start',game:'reef',rules:1})
  const second=openStore(file)
  assert.equal(second.snapshot('A').active?.id,round)
  second.close()
  const db=new DatabaseSync(file)
  db.exec('UPDATE round SET rules=0')
  assert.throws(()=>db.exec('DELETE FROM ledger'),/immutable/)
  db.close()
  assert.equal(state().balance,1000)
  send({kind:'finish',round})
  assert.deepEqual(state().history.map(x=>x.kind),['refund','stake','grant'])
})
test('保存に失敗すると投入と開始をともに取り消す', t=>{
  const {file,state,play} = fixture(t)
  const db=new DatabaseSync(file)
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON request BEGIN SELECT RAISE(ABORT,'disk'); END")
  assert.throws(()=>play(),/disk/)
  assert.equal(state().balance,1000)
  assert.equal(state().active,null)
  db.close()
})
test('HTTP 同時操作、セッション分離、異なるオリジンの検査', async t=>{
  const app=server(':memory:')
  await new Promise<void>(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>{app.close()})
  const addr=app.address()
  if(!addr || typeof addr==='string') throw Error()
  const origin='http://127.0.0.1:'+addr.port
  const post=(op:string,cookie='',data={},from=origin)=>fetch(origin+'/api/'+op,{
    method:'POST',headers:{cookie,origin:from,'content-type':'application/json'},body:JSON.stringify(data)
  })
  const cookie=(await post('session')).headers.get('set-cookie')!.split(';')[0]
  assert.equal((await post('state')).status,401)
  assert.equal((await post('command',cookie,{},'https://example.org')).status,403)
  const attempts=await Promise.all([1,2].map(()=>post('command',cookie,{kind:'start',version:1,rules:1,game:'rocket',id:randomUUID()})))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  assert.equal((await (await post('state',cookie)).json()).balance,990)
  assert.equal((await (await post('session')).json()).balance,1000)
})
test('旧データの8枚を同時に補充すると92枚だけ加算される', t=>{
  const {file,state} = fixture(t)
  // Import an independent legacy fixture. The two current games alone produce multiples of five.
  const legacy=new DatabaseSync(file)
  legacy.exec(`
    INSERT INTO wallet VALUES('legacy',8,1);
    INSERT INTO ledger VALUES('legacy',1,'import','grant',8,8,NULL,'2026-12-01T00:00:00Z');
  `)
  legacy.close()
  const peer=openStore(file)
  try {
    const refill={kind:'refill',version:1,id:randomUUID()}
    peer.command('legacy',refill)
    assert.throws(()=>peer.command('legacy',{...refill,id:randomUUID()}),/stale/)
    const after=peer.snapshot('legacy')
    assert.equal(after.balance,100)
    assert.deepEqual(after.history.map(x=>x.delta),[92,8])
    assert.equal(state().balance,1000)
  } finally {peer.close()}
})
test('試験サーバーは本番モードで起動しない', t=>{
  const original=process.env.NODE_ENV
  t.after(()=>{if(original===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=original})
  process.env.NODE_ENV='production'
  assert.throws(()=>server(':memory:'),/開発環境専用/)
})
