// All sounds are synthesized locally. Timings below are audio-clock seconds.
let audio,volume,noise,last=0,lastTap=-1,lastSlide=-1,lastTray=-1
export function enable(on){
  if(on && !audio){
    audio=new AudioContext()
    volume=audio.createGain()
    volume.gain.value=0
    volume.connect(audio.destination)
    noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.16),audio.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  }
  if(audio){
    if(on)audio.resume()
    volume.gain.setTargetAtTime(on?.30:0,audio.currentTime,.008)
  }
}
function voice(node,t,gain,life,filter){
  const env=audio.createGain()
  env.gain.setValueAtTime(0,t)
  env.gain.linearRampToValueAtTime(gain,t+.0015)
  env.gain.exponentialRampToValueAtTime(.00001,t+life)
  if(filter)node.connect(filter).connect(env)
  else node.connect(env)
  env.connect(volume)
  node.start(t);node.stop(t+life+.005)
}
function ring(t,freq,gain,life,end=freq){
  const node=audio.createOscillator()
  node.frequency.setValueAtTime(freq,t)
  if(end!==freq)node.frequency.exponentialRampToValueAtTime(end,t+.038)
  voice(node,t,gain,life)
}
function friction(t,freq,gain,life){
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter()
  src.buffer=noise
  filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=.78
  voice(src,t,gain,life,filter)
}
// The wheel keeps its lighter ball sound.
export function clink(speed,fallen=false){
  if(!audio||!speed)return
  const t=audio.currentTime
  if(!fallen && t-last<.06)return
  last=t
  const force=Math.min(1,speed/37)
  for(const [freq,mix] of [[1240,.38],[2840,.21],[4800,.1]]){
    ring(t,freq*(fallen?.71:1),mix*force,fallen?.34:.19)
  }
}
export function playDeck({peak,knock,slide},fallen){
  if(!audio)return
  const t=audio.currentTime
  // A short cabinet knock under the sharper metal modes. Keep the upper
  // partials quieter on small contacts, and bound the number of voices.
  if(peak>3 && t-lastTap>.035){
    const a=Math.min(1,peak/36)
    lastTap=t
    ring(t,236,.58*a,.14,126)
    ring(t,546,.28*a,.115)
    ring(t,1637,.20*a,.18)
    ring(t,3481,.11*a*a,.125)
    friction(t,1960,.48*a,.056)
  }else if(knock>1.2 && t-lastTap>.075){
    lastTap=t
    const a=Math.min(1,knock/5)
    ring(t,682,.18*a,.08)
    ring(t,2320,.10*a,.09)
    friction(t,2400,.22*a,.032)
  }
  if(slide>4 && t-lastSlide>.064){
    lastSlide=t
    friction(t,935,.15*Math.min(1,slide/65),.15)
  }
  if(fallen && t-lastTray>.048){
    lastTray=t
    const a=Math.min(1,.62+.11*fallen)
    ring(t,180,.47*a,.23,98)
    ring(t,832,.27*a,.26)
    friction(t,1470,.52*a,.09)
    ring(t+.022,2110,.15*a,.20)
    ring(t+.036,574,.20*a,.18)
  }
}
