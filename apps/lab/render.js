import {carousel} from './carousel.js'
import * as T from './three.module.js'
import {WIDTH,TOP,FRONT,BACK,BLOCK,CAP,HEIGHT,RAIL,lip,RISE,RUN,TOE,TIER,sideGap} from './physics.js'
import {reflections,medalGeometry,medalMaterials,marquee,deckMaterial,simpleMedals} from './materials.js'

export function display(canvas,invalidate=()=>{}) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance'})
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(34,1,.05,120)
  let environment
  scene.environmentIntensity=1.04
  const board=new T.Group()
  scene.add(board)
  const metal=(color,metalness=.64,roughness=.3)=>new T.MeshStandardMaterial({color,metalness,roughness})
  const led=color=>new T.MeshBasicMaterial({color})
  const navy=metal(0x192548,.48),teal=metal(0x057493),brass=metal(0xf5b456),steel=metal(0xbecfe6)
  const glow=led(0x87fffc),pink=led(0xff89d4),warm=led(0xffeca3),black=metal(0x101127,.26)
  const glass=new T.MeshPhysicalMaterial({color:0x93eaff,roughness:.08,opacity:.16,transparent:true,depthWrite:false})
  const cube=new T.BoxGeometry()
  // Bake the cabinet's top, front and side shading into the shared box.
  const {position,normal}=cube.attributes,tones=[]
  for(let i=0;i<position.count;i++){
    const value=.58+.39*normal.getY(i)+.15*normal.getZ(i)+.12*position.getY(i)
    tones.push(value*.95,value,Math.min(1.12,value+.09))
  }
  cube.setAttribute('color',new T.Float32BufferAttribute(tones,3))
  function box(x,y,z,w,h,d,mat,parent=board){
    const mesh=new T.Mesh(cube,mat)
    mesh.receiveShadow=true
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    parent.add(mesh)
    return mesh
  }
  const cabinet=new T.Group(),stop=new T.Group(),deck=new T.Group(),slots=new T.Group()
  board.add(cabinet,stop,deck,slots)
  const lamp=new T.SphereGeometry(.084,10,8)
  function bulb(x,y,z,material,parent=board){
    const obj=new T.Mesh(lamp,material)
    obj.position.set(x,y,z)
    parent.add(obj)

  }
  // Deck, separate brass lip, and the dark return chute.
  const surface=deckMaterial()
  function floor(parent,a,b,w){
    box(0,-.41,(a+b)/2,w,.78,b-a,navy,parent)
    box(0,-.01,(a+b)/2,w,.02,b-a,surface,parent)
  }
  floor(deck,BACK,FRONT,WIDTH)
  const {slotX,slotBack,slotFront}=TIER
  floor(slots,BACK,slotBack,WIDTH)
  floor(slots,slotBack,slotFront,2*slotX)
  floor(slots,slotFront,FRONT,WIDTH)
  const voidMat=led(0x030716),cut=led(0xff6e92)
  for(const side of [-1,1]){
    const z=(slotBack+slotFront)/2,w=WIDTH/2-slotX,x=side*(slotX+w/2)
    box(x,-.59,z,w,.06,slotFront-slotBack,voidMat,slots)
    box(side*(slotX-.025),0,z,.045,.012,slotFront-slotBack,cut,slots)
    for(const end of [slotBack,slotFront])box(x,0,end,w,.014,.044,cut,slots)
    for(let k=0;k<3;k++)box(x,-.53,z+.42*(k-1),w*.56,.015,.048,cut,slots)
  }
  // Share the sloping face and crest with the rigid body.
  const ramp=lip(),tierRamp=lip(RISE,RUN,TIER.toe)
  const trim=box(0,ramp.y,ramp.z,WIDTH,ramp.thickness,ramp.length,brass)
  trim.rotation.x=-ramp.angle
  box(0,(RISE-.2)/2,FRONT-.018,WIDTH,RISE+.16,.036,navy)
  box(0,RISE-.08,FRONT+.002,WIDTH,.019,.01,warm)
  box(0,-.24,FRONT,WIDTH,.035,.03,warm)
  box(0,-1.59,5.6,WIDTH,.4,2.45,black)
  box(0,-1.04,6.6,14.3,.98,.58,navy)
  box(0,-.49,6.55,14.3,.105,.7,steel)
  box(0,-.42,6.57,13.9,.04,.12,glow)
  box(0,-.87,6.92,13.8,.07,.04,pink)
  for(let i=-6;i<=6;i++){
    const bar=box(i,-1.29,5.67,.095,.09,1.4,teal)
    bar.rotation.x=.1
    bulb(i,-.9,5.86,warm)
  }
  const back=(...args)=>box(...args,cabinet),foot=(...args)=>box(...args,stop)
  // Backboard and marquee.
  back(0,1.4,-5.8,14.22,6,.5,navy)
  back(0,2.62,-5.45,13.5,2.42,.22,brass)
  back(0,2.62,-5.31,13.25,2.21,.085,marquee())
  back(0,4.13,-5.69,14.45,.46,.86,teal)
  back(0,4.27,-5.22,14.36,.063,.07,glow)
  back(0,1.35,-5.3,13.2,.12,.25,pink)
  for(let j=-13;j<=13;j++)bulb(j*.51,4.01,-5.18,j%2?warm:glow,cabinet)
  foot(0,TOP+.52,BLOCK-.15,WIDTH,1,.3,steel)
  foot(0,TOP+.34,BLOCK+.02,WIDTH,.44,.05,navy)
  foot(0,TOP+.55,BLOCK+.05,WIDTH,.05,.04,glow)
  const pusher=new T.Group()
  board.add(pusher)
  box(0,TOP/2,-2,WIDTH-.02,TOP,4,steel,pusher)
  box(0,TOP,-2,WIDTH-.06,.01,3.96,teal,pusher)
  for(const dz of [-.24,-.4,-1.8,-2.04])box(0,TOP+.01,dz,12.96,.01,.04,brass,pusher)
  box(0,.32,.018,WIDTH-.06,.36,.04,navy,pusher)
  box(0,.33,.046,WIDTH-.1,.052,.024,pink,pusher)
  for(let j=-6;j<=6;j++){
    for(const dir of [-1,1]){
      const arrow=box(j+dir*.12,TOP+.02,-.78,.33,.02,.07,warm,pusher)
      arrow.rotation.y=dir*.5
    }
  }
  for(const s of [-1,1]){
    box(s*6.98,-.44,.45,.86,2.33,12.8,navy)
    box(s*6.92,.74,.45,.73,.12,12.8,brass)
    box(s*6.96,.84,.45,.59,.1,12.8,teal)
    box(s*6.96,.91,.45,.21,.05,12.68,glow)
    box(s*6.63,1.24,.1,.105,2.38,11.2,glass)
    box(s*6.63,2.46,.1,.075,.065,11.22,steel)
    box(s*6.63,1.32,5.66,.08,2.24,.07,steel)
    box(s*7,.99,-5.27,.72,6.56,1.05,navy)
    box(s*7,2.39,-4.69,.36,3.45,.12,teal)
    box(s*7,2.39,-4.6,.095,3.34,.06,glow)
    for(let i=0;i<12;i++)bulb(s*7.27,.86,i*.94-4.04,i%3?pink:warm)
  }
  const rail=new T.Group()
  board.add(rail)
  // Use the same reference point and incline as the guided coin.
  rail.rotation.x=RAIL.angle
  rail.position.set(0,RAIL.y,RAIL.z)
  box(0,-HEIGHT/2-.044,-.84,1.21,.088,1.68,black,rail)
  for(const s of [-1,1]){
    box(s*.578,.066,-.84,.12,.31,1.68,brass,rail)
    box(s*.578,.23,-.84,.075,.04,1.68,warm,rail)
  }
  box(0,-.094,.005,1.04,.07,.04,warm,rail)
  box(0,-.048,-.84,.08,.004,1.6,glow,rail)
  const marker=new T.Mesh(new T.ConeGeometry(.17,.32,4),warm)
  marker.rotation.z=Math.PI;marker.position.set(0,.5,0);rail.add(marker)
  // Static components in each moving assembly share one draw per material.
  for(const group of [board,deck,slots,pusher,rail,cabinet,stop]){
    const batches=new Map()
    for(const obj of group.children){
      if(!obj.isMesh||obj===trim||obj.material.transparent)continue
      const key=obj.material.id+'/'+obj.geometry.id
      if(!batches.has(key))batches.set(key,[])
      batches.get(key).push(obj)
    }
    for(const objects of batches.values()){
      if(objects.length<2)continue
      const batch=new T.InstancedMesh(objects[0].geometry,objects[0].material,objects.length)
      batch.receiveShadow=true
      objects.forEach((obj,i)=>{obj.updateMatrix();batch.setMatrixAt(i,obj.matrix);group.remove(obj)})
      group.add(batch)
    }
  }
  // Large side panes need only a translucent tint on the lightweight board.
  const flatGlass=new T.MeshBasicMaterial({color:glass.color,opacity:glass.opacity,transparent:true,depthWrite:false})
  const options=[]
  board.traverse(obj=>{
    const m=obj.material
    if(m===glass)options.push([obj,m,flatGlass])
    if(!m?.isMeshStandardMaterial||m.transparent)return
    const simple=new T.MeshBasicMaterial({color:m.color,map:m.map,vertexColors:obj.geometry===cube})
    options.push([obj,m,simple])
  })
  // In lightweight mode bake the colour of each solid into an instance.
  // Keep textured surfaces, glass and the adjustable front ramp independent.
  const switches=[]
  const bulbLite=new T.SphereGeometry(.084,6,4)
  for(const group of [board,deck,slots,pusher,rail,cabinet,stop]){
    for(const shape of [cube,lamp]){
      const parts=group.children.filter(o=>o!==trim&&o.geometry===shape&&!o.material.map&&!o.material.transparent)
      if(parts.length<2)continue
      const total=parts.reduce((n,o)=>n+(o.isInstancedMesh?o.count:1),0)
      const combined=new T.InstancedMesh(shape===cube?cube:bulbLite,
        new T.MeshBasicMaterial({vertexColors:shape===cube}),total)
      const matrix=new T.Matrix4()
      let at=0
      for(const obj of parts){
        obj.updateMatrix()
        for(let j=0;j<(obj.isInstancedMesh?obj.count:1);j++){
          if(obj.isInstancedMesh)obj.getMatrixAt(j,matrix)
          else matrix.identity()
          combined.setMatrixAt(at,matrix.premultiply(obj.matrix))
          combined.setColorAt(at++,obj.material.color)
        }
      }
      combined.visible=false
      group.add(combined)
      switches.push([combined,parts])
    }
  }
  // A single instanced mesh shares the three materials and the same pose buffer.
  const mats=medalMaterials()
  const liteMats=simpleMedals(mats)
  const high=medalGeometry(40),lite=new T.CylinderGeometry(.5,.5,HEIGHT,20,1)
  // Approximate the rolled shoulder in the lighting rather than adding three bands of side faces.
  const normalLite=lite.attributes.normal
  for(let i=0;i<42;i++){
    normalLite.setXYZ(i,normalLite.getX(i)*.866,i<21?.5:-.5,normalLite.getZ(i)*.866)
  }
  const mesh=new T.InstancedMesh(high,mats,CAP)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.frustumCulled=false;mesh.count=0;board.add(mesh)
  const solo=new T.Mesh(medalGeometry(160),mats)
  solo.visible=false;scene.add(solo)
  const patch=document.createElement('canvas')
  patch.width=patch.height=64
  const ctx=patch.getContext('2d'),fade=ctx.createRadialGradient(32,32,17,32,32,32)
  fade.addColorStop(0,'#030518ee');fade.addColorStop(.55,'#020414b0');fade.addColorStop(1,'#00000000')
  ctx.fillStyle=fade;ctx.fillRect(0,0,64,64)
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1.25,1.25).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(patch),transparent:true,depthWrite:false}),CAP)
  shadows.frustumCulled=false;shadows.count=0;board.add(shadows)
  scene.add(new T.HemisphereLight(0xfff3e7,0x7969ce,1.05))
  // One fixed key casts short shadows even onto neighbouring medals.
  const key=new T.DirectionalLight(0xffeacb,3.2)
  key.position.set(-6,10,5)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:26})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024,1024)
  key.shadow.normalBias=.008
  key.shadow.bias=-.00015
  scene.add(key)
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.enabled=true
  for(const [x,y,z,col,power] of [[6,5,-6,0xadceff,1.87],[1,2,9,0xffe6c1,.75]]){
    const light=new T.DirectionalLight(col,power);light.position.set(x,y,z);scene.add(light)
  }
  for(const x of [-6,6]){
    const light=new T.PointLight(x<0?0x396eff:0xec449f,23,9)
    light.position.set(x,2.3,.6);board.add(light)
  }
  const dummy=new T.Object3D()
  let wheel,rolling=false,close=false,tier,previous
  let detail=false,low=false,fast=false,moving=false,side=0,pitch=.8,turn=0,tilt=1.14,zoom=1
  const boardPitch=()=>tier?.55:.8
  function project(){
    const size=canvas.getBoundingClientRect()
    if(!size.width||!size.height)return
    camera.aspect=size.width/size.height
    const width=fast&&moving?540:740
    renderer.setPixelRatio(low?Math.min(.85,width/size.width):Math.min(devicePixelRatio,1.75))
    renderer.setSize(size.width,size.height,false)
    camera.updateProjectionMatrix()
    invalidate()
  }
  function update(frame,x){
    if(frame.wheel){
      wheel.update(frame,x)
      return
    }
    if(tier!==!!frame.tier){
      tier=!!frame.tier
      if(!close&&!rolling)pitch=boardPitch()
      slots.visible=tier;deck.visible=!tier
      const face=tier?tierRamp:ramp
      trim.position.set(0,face.y,face.z)
      trim.scale.z=face.length
      trim.rotation.x=-face.angle
      stop.position.set(0,tier?TIER.top-TOP:0,tier?TIER.block-BLOCK:0)
      cabinet.position.z=tier?-1.18:0
      rail.position.z=tier?TIER.railZ:RAIL.z
      pusher.scale.y=tier?TIER.top/TOP:1
      pusher.scale.z=tier?1.25:1
    }
    pusher.position.z=frame.edge
    rail.position.x=frame.feedingX??x
    if(frame===previous)return
    previous=frame
    mesh.count=frame.count
    const toe=tier?TIER.toe:TOE
    let count=0
    for(let i=0;i<frame.count;i++){
      dummy.position.fromArray(frame.poses,i*7)
      dummy.quaternion.fromArray(frame.poses,i*7+3)
      dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix)
      const {x:px,y,z}=dummy.position
      if(tier&&sideGap(px,z))continue
      const onLip=z>FRONT-RUN
      const level=onLip?toe+(z-FRONT+RUN)*(RISE-toe)/RUN:z<frame.edge?(tier?TIER.top:TOP):0
      const gap=Math.max(0,y-level-HEIGHT/2)
      if(z>FRONT||gap>.14||y<level)continue
      dummy.position.y=level+.012
      dummy.position.x+=.025
      if(!onLip)dummy.position.z-=.025
      dummy.scale.setScalar(1-gap*3)
      dummy.rotation.set(onLip?trim.rotation.x:0,0,0)
      dummy.updateMatrix();shadows.setMatrixAt(count++,dummy.matrix)
      dummy.scale.setScalar(1)
    }
    shadows.count=count
    for(const batch of [mesh,shadows]){
      const attribute=batch.instanceMatrix
      attribute.clearUpdateRanges()
      if(batch.count){
        attribute.addUpdateRange(0,batch.count*16)
        attribute.needsUpdate=true
      }
    }
  }
  function render(dt){
    if(detail){
      turn+=dt*.44
      solo.rotation.set(tilt,0,0)
      solo.rotateOnWorldAxis(new T.Vector3(0,1,0),turn)
      camera.position.set(0,0,2.45/Math.min(1,camera.aspect)/zoom)
      camera.lookAt(0,0,0)
    }else{
      const boardDistance=tier?Math.max(22.4,30.6/camera.aspect):Math.max(25.7,32/camera.aspect)
      const d=(rolling?Math.max(27,27/camera.aspect):close?Math.max(9,8/camera.aspect):boardDistance)/zoom
      const y=close?.12:.62,z=close?FRONT-1.45:0
      camera.position.set(d*Math.cos(pitch)*Math.sin(side),y+d*Math.sin(pitch),z+d*Math.cos(pitch)*Math.cos(side))
      camera.lookAt(0,y,z)
    }
    const rich=detail||rolling||!low
    scene.environment=rich?(environment??=reflections()):null
    renderer.shadowMap.enabled=!detail&&!rolling&&!low
    renderer.render(scene,camera)
  }
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
  function orbit(dx,dy){
    if(detail){turn+=dx*.012;tilt=clamp(tilt+dy*.012,-Math.PI,Math.PI)}
    else {side=clamp(side-dx*.005,-.72,.72);pitch=clamp(pitch+dy*.004,close?.17:.4,1.33)}
  }
  function resetView(focus=false){
    close=focus&&!rolling&&!detail
    side=close?-.29:0;pitch=rolling?1.14:close?.34:boardPitch()
    turn=0;tilt=1.14;zoom=1
  }
  new ResizeObserver(project).observe(canvas)
  project()
  return {render,update,orbit,resetView,
    zoom:n=>{zoom=clamp(zoom*n,.75,1.85)},
    moving:value=>{
      if(moving===value)return
      moving=value
      if(fast)project()
    },
    quality:(value,speed=false)=>{
      low=value
      fast=speed
      mesh.geometry=low?lite:high
      mesh.material=low?liteMats:mats
      for(const [combined,parts] of switches){
        combined.visible=low
        for(const part of parts)part.visible=!low
      }
      for(const [obj,full,simple] of options)obj.material=low?simple:full
      project()
    },
    calls:()=>renderer.info.render.calls,
    mode:kind=>{
      detail=kind==='inspect'
      rolling=kind==='wheel'
      if(rolling&&!wheel)wheel=carousel(scene)
      if(wheel)wheel.group.visible=rolling
      solo.visible=detail;board.visible=!detail&&!rolling;resetView()
    }}
}
