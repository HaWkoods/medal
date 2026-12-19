import * as T from './three.module.js'
import {N,PART,BALL,INNER,OUTER} from './wheel.js'
import {marquee} from './materials.js'

function inscription(text,color){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d')
  g.fillStyle=color
  g.font='bold 84px Georgia,serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillText(text,64,66)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false})
}

export function carousel(scene){
  const group=new T.Group(),rotor=new T.Group()
  group.visible=false
  scene.add(group)
  group.add(rotor)
  const metal=(color,metalness=.48)=>new T.MeshStandardMaterial({color,roughness:.29,metalness})
  const shine=color=>new T.MeshBasicMaterial({color})
  const gold=metal(0xffbf48),blue=metal(0x164395),purple=metal(0x511c86),ink=metal(0x101839)
  const light=shine(0xffefa9),cyan=shine(0x6cf8f4),violet=shine(0xff9ce3)
  const part=(geom,mat,parent,y,r=0,a=0)=>{
    const m=new T.Mesh(geom,mat)
    m.position.set(r*Math.sin(a),y,r*Math.cos(a))
    m.rotation.y=a
    parent.add(m)
    return m
  }
  function ring(r,y,t,mat,parent=group){
    const object=part(new T.TorusGeometry(r,t,8,100),mat,parent,y)
    object.rotation.x=Math.PI/2
  }
  part(new T.CylinderGeometry(7.46,7.59,1.02,96),ink,group,-1.76)
  part(new T.CylinderGeometry(INNER,INNER,1.25,96),blue,group,-.625)
  for(const r of [1.65,1.78,3.32,3.47])ring(r,0,.025,r<3?cyan:light)
  ring(7.39,-.08,.09,gold);ring(7.45,-.51,.05,cyan)
  const hoop=new T.CylinderGeometry(OUTER,OUTER,2.8,96,1,true)
  part(hoop,new T.MeshPhysicalMaterial({color:0x78f4ff,transparent:true,depthWrite:false,opacity:.12,side:T.DoubleSide}),group,.13)
  ring(OUTER,1.58,.032,cyan)
  ring(OUTER,-.04,.055,gold)
  const walls=new T.BoxGeometry(.14,1.66,OUTER-INNER)
  const flags=[]
  for(let i=0;i<N;i++){
    const angle=i*PART,center=angle+PART/2
    const side=i%2?blue:purple
    part(walls,gold,rotor,-.39,(INNER+OUTER)/2,angle)
    part(new T.BoxGeometry(.05,.04,OUTER-INNER),light,rotor,.446,(INNER+OUTER)/2,angle)
    part(new T.CylinderGeometry(7.36,7.36,1.1,24,1,false,angle,PART),side,rotor,-1.8)
    const rim=new T.RingGeometry(OUTER+.06,7.33,12,1,0,PART-.014)
    rim.rotateX(-Math.PI/2);rim.rotateY(-Math.PI/2+angle+.007)
    part(rim,side,rotor,-.07)
    const label=part(new T.PlaneGeometry(1.18,1.18),inscription(String(i+1),'#fffcea'),rotor,-.04,6.7,center)
    label.rotateX(-Math.PI/2)
    const lamp=part(new T.SphereGeometry(.11,12,6),i%2?cyan:violet,rotor,.07,6.7,angle)
    flags.push(lamp)
    for(const sign of [-1,1])part(new T.SphereGeometry(.064,10,6),i%2?cyan:violet,rotor,.04,6.73,center+.17*sign)
  }
  const logo=part(new T.PlaneGeometry(3.13,.52),marquee(),group,.016)
  logo.rotation.x=-Math.PI/2
  const ball=part(new T.SphereGeometry(BALL,40,24),new T.MeshPhysicalMaterial({
    color:0xff6739,roughness:.17,metalness:.23,clearcoat:1,emissive:0x5c1002}),group,.9)
  const aim=new T.ArrowHelper(new T.Vector3(0,0,1),new T.Vector3(0,.25,-2.65),1.58,0xffe269,.43,.34)
  group.add(aim)
  return {group,update(frame,dir){
    ball.position.fromArray(frame.poses)
    rotor.rotation.y=frame.angle
    aim.visible=!frame.inserted
    aim.setDirection(new T.Vector3(dir*1.45,0,10).normalize())
    flags.forEach((m,i)=>{m.material=i+1===frame.pocket?light:i%2?cyan:violet})
  }}
}
