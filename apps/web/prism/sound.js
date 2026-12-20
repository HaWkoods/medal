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

// Impact energy drives a short, damped two-part transient. No audio assets.
let lastImpact=-1
export function contactSound(frame) {
  if(!audio||!soundOn()||!frame.impact)return
  const t=audio.currentTime
  if(t-lastImpact<.042)return
  lastImpact=t
  const note={rail:330,lane:231,deck:310,lip:625,tube:360,bank:475,divider:780}[frame.kind]
  if(!note)return
  const level=Math.min(.09,.13*frame.impact)
  for(const ratio of [1,2.37]){
    const osc=audio.createOscillator(),gain=audio.createGain()
    osc.frequency.value=note*ratio
    gain.gain.setValueAtTime(level/ratio,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.095/ratio)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t+.105)
  }
}
