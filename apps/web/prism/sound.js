// Original, short synthesized sounds. No external samples.
let audio
export const soundOn = ()=>localStorage.sound==='on'
export function enable() {
  if (!soundOn() || !window.AudioContext) return
  audio ??= new AudioContext()
  if (audio.state==='suspended') audio.resume()
}
export function ping(key=0) {
  if(!audio || !soundOn()) return
  const notes = key==='gate'?[523,784,1047]:key==='line'?[659,880,1109]:
    key==='out'?[349,262]:key==='peg'?[177]:[[523,587,659,784,880][key]??440]
  notes.forEach((f,i)=>{
    const t=audio.currentTime+.09*i, length=key==='peg'?.055:.36
    const osc=audio.createOscillator(),gain=audio.createGain()
    osc.type=key==='peg'?'triangle':'sine'
    osc.frequency.setValueAtTime(f,t)
    gain.gain.setValueAtTime(.0001,t)
    gain.gain.exponentialRampToValueAtTime(key==='peg'?.044:.078,t+.005)
    gain.gain.exponentialRampToValueAtTime(.0001,t+length)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t+length)
  })
}
