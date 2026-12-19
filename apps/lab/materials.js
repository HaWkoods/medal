import * as T from './three.module.js'
import {HEIGHT,RIM} from './physics.js'

function texture(w,h,draw,color=true){
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  draw(canvas.getContext('2d'),w,h)
  const map=new T.CanvasTexture(canvas)
  if(color)map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}
export function reflections(){
  const map=texture(1024,512,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    ;['#7682bc','#273873','#10132b','#2d314e','#101427'].forEach((v,i)=>sky.addColorStop(i/4,v))
    c.fillStyle=sky;c.fillRect(0,0,w,h)
    for(const [x,y,a,b,col] of [[50,70,148,128,'#e7eeff'],[330,72,30,245,'#87f6ff'],[514,30,298,101,'#ffedd2'],[910,64,50,196,'#fff8df'],[720,147,18,150,'#fa77ce'],[0,271,1024,10,'#ab86c7']]){
      c.fillStyle=col;c.fillRect(x,y,a,b)
    }
    for(let x=0;x<1024;x+=32){
      c.fillStyle=x%64?'#697fb3':'#fff5da';c.fillRect(x,218,10,21)
    }
  })
  map.mapping=T.EquirectangularReflectionMapping
  return map
}
function star(c,x,y,r,n=4){
  c.beginPath()
  for(let i=0;i<2*n;i++){
    const a=i*Math.PI/n,rad=(i%2?.35:1)*r
    c.lineTo(x+Math.sin(a)*rad,y-Math.cos(a)*rad)
  }
  c.closePath();c.fill()
}
function circle(c,x,y,r,color,width=0){
  c.beginPath();c.arc(x,y,r,0,Math.PI*2)
  if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke()}
  else{c.fillStyle=color;c.fill()}
}
function stamp(c,reverse,bump){
  c.translate(256,256)
  c.rotate(-Math.PI/2)
  const dark=bump?'#141414':'#955111',mid=bump?'#696969':'#ecaa46',high=bump?'#eee':'#ffe8a3'
  circle(c,0,0,256,mid)
  if(!bump){
    for(let i=0;i<240;i++)circle(c,0,0,i,i%3?'#ffebae22':'#99571236',.7)
  }
  for(const [r,width,col] of [[247,10,high],[236,4,dark],[221,2,high],[161,5,dark],[155,4,high],[149,3,dark]])circle(c,0,0,r,col,width)
  for(let i=0;i<96;i++){
    c.rotate(Math.PI/48);circle(c,0,-230,3.2,high)
  }
  function arcText(text,start,end,r,flip=1){
    c.font='bold 39px Georgia,serif'
    c.textAlign='center';c.textBaseline='middle'
    Array.from(text).forEach((ch,i)=>{
      c.save()
      c.rotate((start+i*(end-start)/(text.length-1))*flip+(flip<0?Math.PI:0))
      c.translate(0,-r)
      if(flip<0)c.rotate(Math.PI)
      c.fillStyle=dark;c.fillText(ch,1,2)
      c.fillStyle=high;c.fillText(ch,0,0)
      c.restore()
    })
  }
  arcText('M E D A L   P A R K',-1.5,1.5,190)
  arcText('L U N A   P I E R',-1.22,1.22,190,-1)
  c.fillStyle=high
  for(const x of [-185,185])star(c,x,35,11,4)
  if(reverse) {
    c.font='bold 240px Georgia,serif';c.textAlign='center'
    c.fillStyle=dark;c.fillText('1',2,88);c.fillStyle=high;c.fillText('1',0,83)
    for(const x of [-95,95])star(c,x,0,21,4)
  }else{
    // Engraved crescent and four-pointed polar star.
    for(const [offset,color] of [[4,dark],[0,high]]){
      c.save();c.translate(offset,offset);c.fillStyle=color
      c.beginPath();c.moveTo(12,-114)
      c.bezierCurveTo(-166,-127,-145,146,25,114)
      c.bezierCurveTo(73,105,97,79,108,42)
      c.bezierCurveTo(-2,124,-102,-47,12,-114);c.fill()
      star(c,47,-37,67);star(c,-9,19,16);star(c,98,-85,10)
      c.restore()
    }
  }
}
export function medalGeometry(segments){
  const t=HEIGHT/2
  const shape=new T.CylinderGeometry(.5-RIM,.5-RIM,HEIGHT,segments,3,false)
  // The two shoulder rings catch light at grazing angles.
  const {position,normal}=shape.attributes
  for(let k=0;k<4;k++)for(let i=0;i<=segments;i++){
    const n=k*(segments+1)+i,a=i*2*Math.PI/segments
    const r=(k===0||k===3) ? .5-RIM : .50
    position.setXYZ(n,r*Math.sin(a),[t,t-RIM,-t+RIM,-t][k],r*Math.cos(a))
    const tilt=[.83,.08,-.08,-.83][k]
    normal.setXYZ(n,Math.sin(a)*Math.cos(tilt),Math.sin(tilt),Math.cos(a)*Math.cos(tilt))
  }
  return shape
}
export function medalMaterials(){
  const grooves=texture(1024,64,(c,w,h)=>{
    for(let i=0;i<128;i++){
      const g=c.createLinearGradient(i*8,0,i*8+8,0)
      g.addColorStop(0,'#8c3d0b');g.addColorStop(.4,'#ffe6a2');g.addColorStop(.65,'#f1aa43');g.addColorStop(1,'#7b3f15')
      c.fillStyle=g;c.fillRect(i*8,0,8,h)
    }
    for(const y of [0,56]){c.fillStyle='#ffe2a1';c.fillRect(0,y,w,8)}
  })
  return [new T.MeshStandardMaterial({map:grooves,metalness:.73,roughness:.28}),
    ...[false,true].map(reverse=>new T.MeshStandardMaterial({
      map:texture(512,512,c=>stamp(c,reverse,false)),
      bumpMap:texture(512,512,c=>stamp(c,reverse,true),false),
      bumpScale:.019,metalness:.76,roughness:.305
    }))]
}
export function marquee(){
  const map=texture(1536,256,(c,w,h)=>{
    const bg=c.createLinearGradient(0,0,w,0)
    ;['#071635','#3b277b','#16296a','#3b277b','#071635'].forEach((v,i)=>bg.addColorStop(i/4,v))
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    c.strokeStyle='#63d6ec';c.lineWidth=5;c.strokeRect(12,12,w-24,h-24)
    c.strokeStyle='#ffc780';c.lineWidth=2;c.strokeRect(22,22,w-44,h-44)
    for(let i=0;i<104;i++){
      c.fillStyle=i%2?'#f5daa4':'#9bbbf6'
      star(c,50+(i*173)%1430,40+(i*127)%170,2+(i%3)*2)
    }
    for(const dx of [0,1]){
      c.save()
      if(dx){c.translate(w,0);c.scale(-1,1)}
      c.fillStyle='#fabf65'
      for(let i=0;i<3;i++)c.fillRect(58+18*i,108+19*i,154-29*i,4)
      c.fillStyle='#fff0ba';star(c,241,128,32);star(c,309,128,14)
      c.restore()
    }
    c.shadowBlur=28;c.shadowColor='#e584ff';c.textAlign='center';c.textBaseline='middle'
    c.font='bold 136px Georgia,serif'
    const g=c.createLinearGradient(0,56,0,195)
    g.addColorStop(0,'#fffbe2');g.addColorStop(.6,'#ffffc8');g.addColorStop(1,'#ffad47')
    c.fillStyle=g;c.fillText('LUNA  PIER',768,134)
  })
  return new T.MeshBasicMaterial({map,toneMapped:false})
}
export function deckMaterial(){
  const map=texture(1024,1024,(c,w,h)=>{
    c.fillStyle='#132547';c.fillRect(0,0,w,h)
    for(let x=0;x<1024;x+=32)for(let y=0;y<1024;y+=32)circle(c,x,y,1.3,'#637595')
    for(let r=100;r<=440;r+=60)circle(c,512,420,r,'#48618a',2)
    c.fillStyle='#455979';star(c,512,420,300,8)
    c.strokeStyle='#ceab62';c.lineWidth=6;c.strokeRect(16,16,992,992)
    c.strokeRect(32,32,960,960)
    for(let i=0;i<13;i++)star(c,80+i*72,954,11)
  })
  return new T.MeshStandardMaterial({map,metalness:.33,roughness:.52})
}

// Lightweight board: use the same engraved maps, with the broad light bands
// evaluated at the vertices instead of sampling environment and bump maps.
export function simpleMedals(materials){
  return materials.map(({map})=>new T.ShaderMaterial({
    uniforms:{stamp:{value:map}},
    vertexShader:`
      varying vec2 tex;
      varying vec3 shine;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 r=reflect(normalize(p.xyz-cameraPosition),n);
        float band=pow(max(0.,1.-abs(r.x+.32*r.z)),9.);
        float edge=smoothstep(.76,.96,abs(r.x));
        shine=vec3(.48+.33*abs(n.y)+.5*band+.35*edge);
        shine+=vec3(.06,.28,.58)*smoothstep(2.,6.,-p.x);
        shine+=vec3(.62,.04,.13)*smoothstep(3.,6.,p.x);
        tex=uv;
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D stamp;
      varying vec2 tex;
      varying vec3 shine;
      void main(){
        gl_FragColor=vec4(texture2D(stamp,tex).rgb*shine,1.);
        #include <colorspace_fragment>
      }`
  }))
}
