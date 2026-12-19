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
  assert.equal(result.frames.length,160)
  assert.equal(result.frames.at(-1).time,4)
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

test('横穴を除外し手前への落下だけを共通口座に払う',async t=>{
  const store=openStore(':memory:'),machine=createMachine()
  t.after(()=>{machine.close();store.close()})
  store.create('C')
  let front=0,side=0,plays=0
  for(const lane of [0,-80,80,-119,119,20,0,0,-20,40,-40,0]){
    const version=store.lunaState('C').version
    const input={lane,version,rules:1,id:randomUUID()}
    const {state,receipt}=await store.luna('C',input,machine.compute)
    plays++
    front+=receipt.prize
    side+=receipt.side
    assert.equal(state.frame.fallen,front)
    assert.equal(state.frame.lost,side)
    assert.equal(state.balance,1000-plays+front)
    if(front&&side){
      const retry=await store.luna('C',input,machine.compute)
      assert.equal(retry.state.balance,state.balance)
      assert.equal(store.snapshot('C').history.filter(h=>h.kind==='payout').length,plays)
      break
    }
  }
  assert.ok(front>0&&side>0)
})

test('往復中の追加投入は位置を保持し、1回だけまとめて精算する',async t=>{
  const store=openStore(':memory:'),machine=createMachine()
  t.after(()=>{machine.close();store.close()})
  store.create('D')
  const c={lane:0,version:store.lunaState('D',2).version,rules:2,id:randomUUID()}
  const packets=[],extra={id:c.id,index:1,lane:70}
  let tick=0
  const result=await store.luna('D',c,(lane,saved,setup)=>machine.compute(lane,saved,setup,{
    owner:'D',id:c.id,send:packet=>{
      if(packet.ready){
        assert.throws(()=>machine.feed('other',extra),/ended/)
        assert.throws(()=>machine.feed('D',{...extra,index:2}),/invalid/)
        assert.throws(()=>machine.feed('D',{...extra,lane:120}),/invalid/)
        machine.feed('D',extra)
        machine.feed('D',extra)
        assert.throws(()=>machine.feed('D',{...extra,lane:3}),/conflict/)
      }else{
        const f=packet.frame
        packets.push(f)
        if(!tick&&f.time>.32){
          tick=f.time
          machine.feed('D',{id:c.id,index:2,lane:-85})
          machine.feed('D',{id:c.id,index:3,lane:13})
        }
      }
    }
  }))
  assert.ok(tick>0)
  assert.ok(packets.some(f=>f.inserted===4))
  assert.ok(packets[0].packed)
  assert.ok(result.state.frame.poses)
  assert.equal(result.state.frame.inserted,4)
  assert.equal(result.receipt.stake,4)
  assert.equal(result.state.balance,996+result.receipt.prize)
  assert.equal(store.lunaState('D',1).frame,null)
  assert.deepEqual(store.lunaState('D',2),result.state)
  assert.throws(()=>machine.feed('D',extra),/ended/)
  const again=await store.luna('D',c,machine.compute)
  assert.deepEqual(again.receipt,result.receipt)
  assert.equal(store.snapshot('D').history.filter(h=>h.game==='luna').length,2)
  assert.equal(store.snapshot('D').history.find(h=>h.kind==='stake').delta,-4)
})

test('残高を超える連投を拒否し、確認時に確定済みの投入を繰り返さない',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'luna-')),file=join(dir,'db')
  const store=openStore(file),machine=createMachine()
  t.after(()=>{machine.close();store.close();rmSync(dir,{recursive:true,force:true})})
  store.create('E')
  const db=new DatabaseSync(file)
  db.exec("UPDATE wallet SET balance=2 WHERE owner='E'")
  db.close()
  const command={lane:0,version:store.lunaState('E',2).version,rules:2,id:randomUUID()}
  const run=store.luna('E',command,(lane,saved,setup)=>machine.compute(lane,saved,setup,{
    owner:'E',id:command.id,send:packet=>{
      if(!packet.ready)return
      machine.feed('E',{id:command.id,index:1,lane:-13})
      assert.throws(()=>machine.feed('E',{id:command.id,index:2,lane:12}),/insufficient/)
      machine.feed('E',{id:command.id,skip:true})
    }
  }))
  await assert.rejects(store.luna('E',command,machine.compute),/working/)
  const committed=await run
  assert.equal(committed.receipt.stake,2)
  assert.equal(committed.state.balance,committed.receipt.prize)
  const retry=await store.luna('E',command,machine.compute)
  assert.deepEqual(retry.state,committed.state)
})
