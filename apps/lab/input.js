// Short clicks and keyboard activation always count once. Repetition lasts only during a physical hold.
export function bindDrop(button,drop,canHold){
  let timer,held=false
  const stop=()=>clearTimeout(timer)
  button.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return
    stop()
    held=false
    if(button.disabled||!canHold())return
    button.setPointerCapture(e.pointerId)
    const repeat=()=>{
      if(button.disabled||document.hidden||!canHold())return stop()
      held=true
      drop(true)
      timer=setTimeout(repeat,180)
    }
    timer=setTimeout(repeat,320)
  })
  for(const name of ['pointercancel','pointerup','lostpointercapture'])button.addEventListener(name,e=>{
    if(e.isPrimary)stop()
  })
  button.addEventListener('contextmenu',e=>e.preventDefault())
  button.addEventListener('click',e=>{
    if(!held||e.detail===0)drop(false)
    held=false
  })
  addEventListener('blur',stop)
  document.addEventListener('visibilitychange',stop)
  return stop
}
