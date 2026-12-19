import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {createMachine} from '../../apps/api/luna.ts'
import {openStore} from '../../packages/ledger/store.ts'

test('実際のワーカー、応答消失、再起動、別タブ、異常時の履歴',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'luna-')),file=join(dir,'db')
  let store=openStore(file)
  const machine=createMachine()
  t.after(()=>{machine.close();store.close();rmSync(dir,{recursive:true,force:true})})
  store.create('A');store.create('B')
  const play=c=>store.luna('A',c,machine.compute)
  const next=lane=>({id:randomUUID(),version:store.snapshot('A').version,rules:1,lane})
  const c=next(0)
  await assert.rejects(play({...c,prize:500} ),/invalid/)
  await assert.rejects(play({...c,lane:120}),/invalid/)
  const result=await play(c)
  assert.equal(result.frames.length,144)
  assert.ok(result.receipt.transfer>0)
  assert.equal(result.state.balance,999+result.receipt.prize)
  assert.equal(result.state.frame.inserted,1)
  assert.equal(store.lunaState('B').frame,null)
  store.close();store=openStore(file)
  assert.deepEqual(store.lunaState('A'),result.state)
  const again=await play(c)
  assert.deepEqual(again.receipt,result.receipt)
  assert.equal(again.frames.length,0)
  await assert.rejects(play({...c,lane:1}),/conflict/)
  await assert.rejects(play({...c,id:randomUUID()}),/stale/)
  const db=new DatabaseSync(file)
  db.exec("CREATE TRIGGER fail BEFORE UPDATE ON wallet BEGIN SELECT RAISE(ABORT,'disk'); END")
  await assert.rejects(play(next(39)),/disk/)
  db.exec("DROP TRIGGER fail")
  assert.deepEqual(store.lunaState('A'),result.state)
  const late=play(next(-18))
  const other=store.command('A',{kind:'start',game:'rocket',rules:1,id:randomUUID(),version:result.state.version})
  await assert.rejects(late,/stale/)
  await assert.rejects(play(next(10)),/busy/)
  store.command('A',{kind:'finish',round:other.round,id:randomUUID(),version:other.version})
  const end=await play(next(35))
  assert.equal(end.state.frame.inserted,2)
  assert.equal(end.state.balance,1000+15-2+result.receipt.prize+end.receipt.prize)
  assert.equal(store.snapshot('A').history.filter(h=>h.game==='luna').length,4)
  db.close()
  console.log('RESTORE',end.state.frame.count,end.state.balance)
})
