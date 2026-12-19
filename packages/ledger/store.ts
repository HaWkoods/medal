import type { Turn, Setup } from '../../apps/api/luna.ts'
import { TIER, CYCLE_TICKS, FEED_TICKS } from '../../apps/lab/physics.js'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import { play, RULES, STAKES, COLORS } from '../../apps/web/prism/game.js'
import { fixtures, type Command } from '../contracts/games.ts'

export class Rejected extends Error {}
const now = () => new Date().toISOString()
const validID = (x: unknown) => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)

function parse(input: unknown): Command {
  if (!input || typeof input !== 'object') throw new Rejected('invalid')
  const c = input as Command
  const size = Object.keys(c).length
  if (!validID(c.id) || !Number.isSafeInteger(c.version) || c.version < 1) throw new Rejected('invalid')
  const { id, version, kind } = c
  if (kind === 'prism' && size === 6 && c.rules === RULES && STAKES.includes(c.stake) &&
      Number.isInteger(c.pick) && c.pick >= 0 && c.pick < COLORS.length)
    return { id, version, kind, rules: RULES, stake: c.stake, pick: c.pick }
  if (kind === 'start' && size === 5 && fixtures.some(g => g.id === c.game && g.version === c.rules))
    return { id, version, kind, game: c.game, rules: c.rules }
  if (kind === 'finish' && size === 4 && validID(c.round)) return { id, version, kind, round: c.round }
  if (kind === 'refill' && size === 3) return { id, version, kind }
  throw new Rejected('invalid')
}

type Wallet = { balance: number, version: number }
type Round = { id: string, game: string, rules: number, stake: number, prize: number, status: string }

export function openStore(file: string) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;')
  db.exec(readFileSync(new URL('../../db/migrations/001.sql', import.meta.url), 'utf8'))

  db.exec(readFileSync(new URL('../../db/migrations/002.sql', import.meta.url), 'utf8'))

  db.exec(readFileSync(new URL('../../db/migrations/003.sql', import.meta.url), 'utf8'))

  function transaction<T>(run: () => T) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = run()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  function wallet(owner: string) {
    return db.prepare('SELECT balance,version FROM wallet WHERE owner=?').get(owner) as Wallet | undefined
  }
  function active(owner: string) {
    return db.prepare("SELECT id,game,rules,stake,prize,status FROM round WHERE owner=? AND status='active'").get(owner) as Round | undefined
  }
  function post(owner: string, kind: string, delta: number, cause: string, round: string | null = null) {
    const { balance } = wallet(owner)!
    if (balance + delta < 0) throw new Rejected('insufficient')
    if (!Number.isSafeInteger(balance + delta)) throw new Rejected('limit')
    db.prepare('UPDATE wallet SET balance=balance+?,version=version+1 WHERE owner=?').run(delta, owner)
    db.prepare('INSERT INTO ledger SELECT owner,version,?,?,?,balance,?,? FROM wallet WHERE owner=?')
      .run(cause, kind, delta, round, now(), owner)
  }
  function closeRound(owner: string, r: Round, cause: string, refund: boolean) {
    const changed = db.prepare("UPDATE round SET status=?,ended=? WHERE owner=? AND id=? AND status='active'")
      .run(refund ? 'refunded' : 'settled', now(), owner, r.id)
    if (!changed.changes) throw new Rejected('closed')
    post(owner, refund ? 'refund' : 'payout', refund ? r.stake : r.prize, cause, r.id)
  }
  function create(owner: string) {
    transaction(() => {
      const created = db.prepare('INSERT OR IGNORE INTO wallet(owner) VALUES(?)').run(owner)
      if (created.changes) post(owner, 'grant', 1000, 'signup')
    })
  }
  // Recovery is read-only, even after a cookie change or a lost first request.
  function prismReceipt(owner:string,id:unknown) {
    if (!validID(id)) throw new Rejected('invalid')
    const row=db.prepare('SELECT receipt FROM request WHERE owner=? AND id=?').get(owner,id as string)
    const receipt=row && JSON.parse(String(row.receipt))
    if (!receipt?.prism) throw new Rejected('missing')
    return receipt
  }
  function command(owner: string, input: unknown) {
    const c = parse(input)
    return transaction(() => {
      const w = wallet(owner)
      if (!w) throw new Rejected('session')
      const old = db.prepare('SELECT payload,receipt FROM request WHERE owner=? AND id=?').get(owner,c.id)
      const payload = JSON.stringify(c)
      if (old) {
        if (old.payload !== payload) throw new Rejected('conflict')
        return JSON.parse(String(old.receipt))
      }
      const current = active(owner)
      let prism: ReturnType<typeof play> | undefined
      let round: string | null = null
      if (c.kind === 'finish') {
        const r = db.prepare('SELECT * FROM round WHERE owner=? AND id=?').get(owner,c.round) as Round | undefined
        if (!r) throw new Rejected('missing')
        round = r.id
        if (r.status === 'active') {
          if (c.version !== w.version) throw new Rejected('stale')
          closeRound(owner, r, c.id, false)
        }
      } else {
        if (c.version !== w.version) throw new Rejected('stale')
        if (current) throw new Rejected('busy')
        if (c.kind === 'prism') {
          if (w.balance < c.stake) throw new Rejected('insufficient')
          // 15 shuffle samples + at most 40 balls x 2 tracks x 2 launch parameters.
          const entropy = randomBytes(4 * 175)
          let index = 0
          prism = play(() => entropy.readUInt32LE(4 * index++) / 2**32, c.pick, c.stake)
          round = randomUUID()
          const r = {id:round,game:'prism',rules:c.rules,stake:c.stake,prize:prism.prize,status:'active'}
          db.prepare("INSERT INTO round VALUES (?,?,?,?,?,?,'active',?,NULL)")
            .run(round,owner,r.game,r.rules,r.stake,r.prize,now())
          post(owner,'stake',-r.stake,c.id,round)
          closeRound(owner,r,c.id,false)
        } else if (c.kind === 'refill') {
          if (w.balance >= 100) throw new Rejected('enough')
          post(owner, 'refill', 100 - w.balance, c.id)
        } else {
          const game = fixtures.find(g => g.id === c.game)!
          if (!Number.isSafeInteger(w.balance - game.stake + game.payout)) throw new Rejected('limit')
          round = randomUUID()
          db.prepare("INSERT INTO round VALUES (?,?,?,?,?,?,'active',?,NULL)")
            .run(round,owner,game.id,game.version,game.stake,game.payout,now())
          post(owner,'stake',-game.stake,c.id,round)
        }
      }
      const receipt = { ...wallet(owner), round, ...(prism ? {prism} : {}) }
      db.prepare('INSERT INTO request VALUES(?,?,?,?)').run(owner,c.id,payload,JSON.stringify(receipt))
      return receipt
    })
  }
  function snapshot(owner: string) {
    return transaction(() => {
      if (!wallet(owner)) throw new Rejected('session')
      const r = active(owner)
      // No client can request a refund. A retired fixture with no compatible handler is unrecoverable.
      if (r && !fixtures.some(g => g.id === r.game && g.version === r.rules))
        closeRound(owner,r,'retired-version',true)
      const history = db.prepare(`
        SELECT l.seq,l.kind,l.delta,l.balance,l.ts,l.round_id AS round,r.game,r.status,r.stake,r.prize
        FROM ledger l LEFT JOIN round r ON l.round_id=r.id AND l.owner=r.owner
        WHERE l.owner=? ORDER BY l.seq DESC`).all(owner)
      return { ...wallet(owner), history, active: active(owner) ?? null, games: fixtures }
    })
  }
  // Only a small display frame is needed to resume at a turn boundary.
  const table=(rules:number)=>rules===2?'luna_dense':'luna_board'
  function lunaState(owner:string,rules=1){
    const board=db.prepare('SELECT frame,round_id FROM '+table(rules)+' WHERE owner=?').get(owner)
    return {...wallet(owner),rules,active:!!active(owner),frame:board?JSON.parse(String(board.frame)):null,round:board?.round_id??null}
  }

  async function luna(owner:string,raw:unknown,compute:(lane:number,saved:unknown,setup:Setup)=>Promise<Turn>){
    if(!raw||typeof raw!=='object')throw new Rejected('invalid')
    const {id,version,lane,rules}=raw as {id:string,version:number,lane:number,rules:number}
    if(Object.keys(raw).length!==4||!validID(id)||![1,2].includes(rules)||!Number.isSafeInteger(version)||
        !Number.isInteger(lane)||Math.abs(lane)>119)throw new Rejected('invalid')
    const payload=JSON.stringify({kind:'luna',id,version,lane,rules})
    function check(){
      const w=wallet(owner)
      if(!w)throw new Rejected('session')
      const old=db.prepare('SELECT payload,receipt FROM request WHERE owner=? AND id=?').get(owner,id)
      if(old){
        if(old.payload!==payload)throw new Rejected('conflict')
        return {receipt:JSON.parse(String(old.receipt)),state:lunaState(owner,rules),frames:[]}
      }
      if(w.version!==version)throw new Rejected('stale')
      if(active(owner))throw new Rejected('busy')
      if(w.balance<1)throw new Rejected('insufficient')
      return null
    }
    const old=check()
    if(old)return old
    const row=db.prepare('SELECT metadata,world FROM '+table(rules)+' WHERE owner=?').get(owner)
    const saved=row?{...JSON.parse(String(row.metadata)),bytes:row.world}:null
    const count=rules===2?TIER.dense:TIER.count
    const turn=await compute(lane,saved,{count,balance:wallet(owner)!.balance})
    // The first check may be stale after the worker returns. Never hold a DB lock while simulating.
    return transaction(()=>{
      const replay=check()
      if(replay)return replay
      const {events,metadata,bytes,frames,shots}=turn
      const stake=shots.length
      if(!stake||stake>wallet(owner)!.balance)throw new Rejected('insufficient')
      if(shots[0].lane!==lane||shots[0].tick!==0||shots.some((s,i)=>
        !Number.isInteger(s.lane)||Math.abs(s.lane)>119||!Number.isInteger(s.tick)||
        s.tick+FEED_TICKS>CYCLE_TICKS||(i>0&&s.tick-shots[i-1].tick<FEED_TICKS)))
        throw new Error('投入記録が一致しません')
      const front=events.filter(e=>e.type==='front'),side=events.filter(e=>e.type==='side')
      const prize=front.length
      const ids=new Set<number>(saved?saved.coins.map((c:{id:number})=>c.id):Array.from({length:count},(_,i)=>i+1))
      for(let i=1;i<=stake;i++)ids.add(count+(saved?.inserted??0)+i)
      for(const c of [...front,...side,...metadata.coins])if(!ids.delete(c.id))throw new Error('重複または未知の個体')
      const last=frames.at(-1)
      if(!last||ids.size||metadata.coins.length!==last.count||metadata.inserted!==(saved?.inserted??0)+stake||
        last.inserted!==metadata.inserted||last.fallen!==metadata.fallen||last.lost!==metadata.lost||
        metadata.fallen!==(saved?.fallen??0)+prize||metadata.lost!==(saved?.lost??0)+side.length)
        throw new Error('盤面の収支が一致しません')
      const round=randomUUID()
      db.prepare("INSERT INTO round VALUES (?,?,?,?,?,?,'active',?,NULL)").run(round,owner,'luna',rules,stake,prize,now())
      post(owner,'stake',-stake,id,round)
      closeRound(owner,{id:round,game:'luna',rules,stake,prize,status:'active'},id,false)
      db.prepare('INSERT INTO luna_play VALUES(?,?,?)').run(round,lane,JSON.stringify({shots,events}))
      db.prepare('INSERT OR REPLACE INTO '+table(rules)+' VALUES(?,?,?,?,?)')
        .run(owner,round,JSON.stringify(metadata),bytes,JSON.stringify(last))
      const receipt={...wallet(owner),round,stake,prize,side:side.length,transfer:events.filter(e=>e.type==='transfer').length}
      db.prepare('INSERT INTO request VALUES(?,?,?,?)').run(owner,id,payload,JSON.stringify(receipt))
      return {receipt,state:lunaState(owner,rules),frames}
    })
  }
  return { create, command, prismReceipt, snapshot, lunaState, luna, has: (owner: string) => !!wallet(owner), close: () => db.close() }
}
