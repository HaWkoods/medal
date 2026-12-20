// Short, original Web Audio sounds. Audio follows the trace, never the reverse.
globalThis.PrismAudio=()=>{
  let ctx,master,rumble,band,enabled=false,last=-1
  function init(){
    ctx=new AudioContext()
    master=ctx.createGain()
    master.gain.value=0
    master.connect(ctx.destination)
    // Repeat a quiet, band-limited noise bed underneath discrete contacts.
    const buf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
    const data=buf.getChannelData(0)
    let seed=761
    for(let j=0;j<data.length;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      data[j]=seed/2147483648-1
    }
    const noise=ctx.createBufferSource()
    noise.buffer=buf
    noise.loop=true
    band=ctx.createBiquadFilter()
    band.type='bandpass'
    band.Q.value=1.6
    rumble=ctx.createGain()
    rumble.gain.value=0
    noise.connect(band).connect(rumble).connect(master)
    noise.start()
  }
  function toggle(){
    if(!ctx)init()
    enabled=!enabled
    if(enabled)ctx.resume().catch(()=>{})
    master.gain.setTargetAtTime(enabled?.43:0,ctx.currentTime,.014)
    return enabled
  }
  function tap(f,amp,duration){
    if(!enabled)return
    const osc=ctx.createOscillator(),env=ctx.createGain(),t=ctx.currentTime
    osc.type='triangle'
    osc.frequency.setValueAtTime(f,t)
    osc.frequency.exponentialRampToValueAtTime(.62*f,t+duration)
    env.gain.setValueAtTime(.001,t)
    env.gain.exponentialRampToValueAtTime(amp,t+.0025)
    env.gain.exponentialRampToValueAtTime(.0001,t+duration)
    osc.connect(env).connect(master)
    osc.start(t)
    osc.stop(t+duration+.004)
  }
  function quiet(){if(ctx)rumble.gain.setTargetAtTime(0,ctx.currentTime,.016)}
  function update(shot,from,to,rate){
    if(!enabled||!shot)return
    if(to<=from){quiet();return}
    const p=PrismRoll.read(shot,to)
    const r=Math.hypot(p.x,p.y)
    const speed=p.speed*rate
    const gain=to<shot.duration&&p.z>14?Math.min(.15,.00011*speed):0
    rumble.gain.setTargetAtTime(gain,ctx.currentTime,.026)
    band.frequency.setTargetAtTime(92+speed*.27,ctx.currentTime,.026)
    if(from<shot.duration&&to>=shot.duration){tap(240,.4,.135);return}
    let peak=0,kind=''
    const stop=Math.min(shot.frames.length-1,Math.floor(to/PrismRoll.step))
    for(let i=Math.floor(from/PrismRoll.step)+1;i<=stop;i++){
      const f=shot.frames[i]
      if(f.impact>peak){peak=f.impact;kind=f.kind}
    }
    if(peak&&ctx.currentTime-last>.026){
      const hz={wall:490,back:410,lane:330,edge:385,divider:785,lip:625,tube:285,plate:565}
      const f=(hz[kind]||440)*(.91+r*.0003)
      tap(f,Math.min(.38,peak*.00069),.064)
      tap(f*2.31,Math.min(.064,peak*.00014),.031)
      last=ctx.currentTime
    }
  }
  return {toggle,quiet,update}
}
