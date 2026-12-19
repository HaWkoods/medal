// Short, inharmonic resonances; no recorded samples.
let audio,volume,last=0
export function enable(on){
  if(on && !audio){
    audio=new AudioContext()
    volume=audio.createGain()
    volume.connect(audio.destination)
  }
  if(audio){
    if(on)audio.resume()
    volume.gain.setTargetAtTime(on?.24:0,audio.currentTime,.012)
  }
}
export function clink(speed,fallen=false){
  if(!audio||!speed)return
  const t=audio.currentTime
  if(!fallen && t-last<.06)return
  last=t
  const force=Math.min(1,speed/37)
  for(const [freq,mix] of [[1240,.38],[2840,.21],[4800,.1]]){
    const node=audio.createOscillator(),env=audio.createGain()
    node.frequency.value=freq*(fallen?.71:1)
    env.gain.setValueAtTime(mix*force,t)
    env.gain.exponentialRampToValueAtTime(.00001,t+(fallen?.34:.19))
    node.connect(env).connect(volume)
    node.start(t);node.stop(t+.36)
  }
}
