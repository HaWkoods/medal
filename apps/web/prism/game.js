import { INNER, OUTER, HOLD, launch, roll } from './physics.js'

export const RULES = 2
export const STAKES = [10,20,50,100]
export const COLORS = ['赤','黄','緑','青','桃']
export const OUT = 5, GATE = 6, CHOICE = 7
export const RING = [
  0,3,OUT,1,GATE,2,4,OUT,
  1,4,OUT,2,GATE,3,0,OUT,
  2,0,OUT,3,GATE,4,1,OUT
]
export const INSIDE = [1,0,3,CHOICE,4,2]
export const LINES = [
  [0,1,2,3],[4,5,6,7],[8,9,10,11],[12,13,14,15],
  [0,4,8,12],[1,5,9,13],[2,6,10,14],[3,7,11,15],
  [0,5,10,15],[3,6,9,12]
]
// Tiles 0..9 need one hit of their color, 10..14 need two, 15 is FREE.
export const lit = (tile,counts) => tile===15 || counts[tile%5] >= (tile<10?1:2)
export function score(deck, counts, pick, stake, perfect = false) {
  const lines = LINES.filter(line=>line.every(cell=>lit(deck[cell],counts)))
  const grid = lines.length*2 + (lines.length===10?10:0)
  const bonus = Math.max(0,counts[pick]-1)*3
  return {lines, grid:grid*(stake/10), bonus:bonus*(stake/10), prize:(grid+bonus+(perfect?50:0))*(stake/10)}
}
export function initial() {
  return {counts:[0,0,0,0,0], guard:false, end:false, perfect:false, balls:0}
}
export function advance(prev, outer, inner, pick) {
  if (prev.end) throw Error('finished')
  const counts = prev.counts.slice()
  const balls = prev.balls+1
  const gate = RING[outer]===GATE
  const symbol = gate?INSIDE[inner]:RING[outer]
  const color = symbol===CHOICE?pick:symbol
  const out = color===OUT && balls>3
  const stopped = out && !prev.guard
  const guard = gate || (prev.guard && !out)
  if (color!==OUT) counts[color]++
  const perfect = !stopped && balls===40
  return {counts,guard,balls,stopped,perfect,end:stopped||perfect,color,gate,saved:out&&prev.guard}
}

export function play(random, pick, stake) {
  const deck = Array.from({length:16},(_,i)=>i)
  for (let i=15; i>0; i--) {
    const j = Math.floor(random()*(i+1))
    ;[deck[i],deck[j]] = [deck[j],deck[i]]
  }
  const shots = []
  let clock = 0
  function shoot(track) {
    const input = launch(track,random)
    const {hole,duration} = roll(track,input,clock)
    shots.push({input,hole,duration})
    clock += duration+HOLD
    return hole
  }
  let state = initial()
  while (!state.end) {
    const outer = shoot(OUTER)
    const inner = RING[outer]===GATE?shoot(INNER):null
    state = advance(state,outer,inner,pick)
  }
  return {rules:RULES,deck,shots,pick,stake,prize:score(deck,state.counts,pick,stake,state.perfect).prize}
}
