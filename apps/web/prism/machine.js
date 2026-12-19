// Single-shot viewer. Deliberately has no wallet, game or settlement calls.
import {TAU, OUTER, STEP, launch, roll} from './physics.js'
import {COLORS,RING} from './game.js'
import {createWheel,position,readyBall,trace} from './wheel.js'
import {enable,ping,contactSound,soundOn} from './sound.js'

const $=id=>document.getElementById(id)
const draw=createWheel($('wheel'))
const request=()=>{if(!raf)raf=requestAnimationFrame(tick)}
let shot,frames,raf=0,time=0,start=0,last=0,speed=1,playing=false
let prepared=nextInput()
function nextInput(){
  const values=crypto.getRandomValues(new Uint32Array(2))
  let i=0
  return launch(OUTER,()=>values[i++]/2**32)
}
function display(){
  const ended=time>=shot.duration
  draw(start+time,ended?null:position(frames,time,false),ended?{hole:shot.hole,inner:false}:null)
  $('elapsed').textContent=time.toFixed(2)+' 秒'
  $('seek').value=time
  $('read').textContent=ended?'入賞　'+[...COLORS,'OUT','★'][RING[shot.hole]]:
    playing?'外周抽選中':'一時停止中　バーで位置を調整できます'
  $('start').disabled=playing
  $('pause').disabled=ended
  $('pause').textContent=playing||ended?'一時停止':'再開'
  $('repeat').disabled=playing
}
function tick(now){
  raf=0
  if(document.hidden)return
  const dt=last?Math.min(.075,(now-last)/1000):0
  last=now
  if(!shot){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&localStorage.motion!=='off'){
      start+=dt
      request()
    }
    draw(start,readyBall(prepared[0]))
    return
  }
  if(playing){
    const old=Math.floor(time/STEP)
    time=Math.min(shot.duration,time+speed*dt)
    for(let i=old+1;i<=Math.floor(time/STEP);i++){
      if(frames[i]?.impact){contactSound(frames[i]);break}
    }
    if(time>=shot.duration){
      playing=false
      ping(RING[shot.hole]===5?'out':RING[shot.hole]===6?'gate':RING[shot.hole])
    }else request()
  }
  display()
}
function play(){
  enable()
  last=0
  playing=true
  display()
  request()
}
$('start').onclick=()=>{
  if(playing)return
  const clock=start+time
  const input=prepared
  try{
    const trial={input,...roll(OUTER,input,clock)}
    const path=trace(trial,false,clock)
    if(!path)throw Error('trace')
    shot=trial
    frames=path
    prepared=nextInput()
    start=clock
    time=0
    $('seek').disabled=false
    $('seek').max=shot.duration
    play()
  }catch{
    $('read').textContent='軌道を計算できませんでした。再度お試しください。'
    prepared=nextInput()
  }
}
$('pause').onclick=()=>{
  if(!playing){play();return}
  playing=false
  display()
}
$('repeat').onclick=()=>{
  time=0
  play()
}
$('speed').onclick=()=>{
  speed=speed===1?.5:1
  $('speed').textContent='速度 ×'+speed
  $('speed').setAttribute('aria-pressed',String(speed===.5))
}
$('seek').oninput=()=>{
  playing=false
  time=Math.min(Number($('seek').value),shot.duration)
  if(shot.duration-time<.001)time=shot.duration
  display()
}
$('audio').setAttribute('aria-pressed',String(soundOn()))
$('audio').onclick=()=>{
  localStorage.sound=soundOn()?'off':'on'
  enable()
  ping(2)
  $('audio').setAttribute('aria-pressed',String(soundOn()))
}
window.addEventListener('resize',request)
document.addEventListener('visibilitychange',()=>{last=0;request()})
request()
