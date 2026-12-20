// Distances are in line spacings. The origin is at the top of the first rail.
globalThis.NeedleDrop=(()=>{
  'use strict'
  const lines=18,height=8.4,length=1.9,clearance=.26
  const counts=Object.freeze([90,180,270])
  function candidate({x,y,angle}){
    if(!Number.isFinite(x+y+angle)||x<0||x>=lines-1||y<1||y>height-1||Math.abs(angle)>Math.PI/2)
      throw RangeError('needle')
    const gap=Math.floor(x),width=length*Math.cos(angle)/2
    if(x-width>=gap||x+width<=gap+1)return null
    const slope=Math.tan(angle)
    return {gap,left:y-(x-gap)*slope,right:y+(gap+1-x)*slope}
  }

  // Earlier landings own their contacts. The loose ends beyond the two pins
  // never become part of a route. One rejected throw still uses one needle.
  function settle(needles){
    const rails=Array.from({length:lines},()=>[]),bridges=[],throws=[]
    let candidates=0
    for(const needle of needles){
      const shot={...needle,bridge:null}
      throws.push(shot)
      const br=candidate(needle)
      if(!br)continue
      candidates++
      const {gap,left,right}=br
      if(rails[gap].some(p=>Math.abs(p.y-left)<clearance||
        (p.to===gap+1&&(left-p.y)*(right-p.end)<0)))continue
      if(rails[gap+1].some(p=>Math.abs(p.y-right)<clearance))continue
      const id=bridges.length
      shot.bridge=id
      bridges.push(br)
      rails[gap].push({y:left,to:gap+1,end:right,id})
      rails[gap+1].push({y:right,to:gap,end:left,id})
    }
    for(const r of rails)r.sort((a,b)=>a.y-b.y)
    return {throws,bridges,rails,candidates}
  }
  function toss(count,uniform){
    if(!counts.includes(count))throw RangeError('count')
    function sample(){
      const v=uniform()
      if(!(v>=0&&v<1&&Number.isFinite(v)))throw RangeError('sample')
      return v
    }
    return settle(Array.from({length:count},()=>({
      x:sample()*(lines-1),y:1+sample()*(height-2),angle:(sample()-.5)*Math.PI
    })))
  }
  // The vertical part always goes down. A diagonal can go up: resume just
  // below its other end, rather than sorting the bridges by midpoint.
  function follow(board,start){
    if(!Number.isInteger(start)||start<1||start>lines)throw RangeError('rail')
    let x=start-1,y=0,distance=0,steps=0
    const path=[{x,y,distance,id:null}]
    function move(X,Y,id=null){
      distance+=Math.hypot(X-x,Y-y)
      x=X;y=Y
      path.push({x,y,distance,id})
    }
    while(true){
      const next=board.rails[x].find(p=>p.y>y)
      if(!next)break
      if(++steps>2*board.bridges.length)throw Error('invalid route')
      move(x,next.y)
      move(next.to,next.end,next.id)
    }
    move(x,height)
    return {start,exit:x+1,path,distance,steps}
  }
  return Object.freeze({lines,height,length,clearance,counts,candidate,settle,toss,follow})
})()
