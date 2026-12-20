import { INNER, OUTER, TAU } from './physics.js'
import { ballLighting,lightAt } from './ball-light.js'
import { meshes } from './geometry.js'

// One depth buffer for both rotating plates and the ball. The projection uses
// an elevated camera 1.60 m from the centre. Depth is independent of CSS size.
export const vertexSource=`#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float material;
uniform vec2 screen;
uniform vec2 pan;
uniform vec2 rotation;
uniform vec3 shift;
out vec3 p;
out vec3 n;
out vec3 paint;
flat out int surface;
void main(){
  mat2 rot=mat2(rotation.x,rotation.y,-rotation.y,rotation.x);
  p=vec3(rot*position.xy,position.z)+shift;
  n=vec3(rot*normal.xy,normal.z);
  paint=color;
  surface=int(material);
  float forward=dot(p.yz,vec2(.795601,.606));
  float w=1.0-forward/1.60;
  vec2 plane=vec2(p.x,dot(p.yz,vec2(-.606,.795601))+.07*w);
  if(surface==6) {
    plane+=(normal.xy-vec2(.5))*color.xy;
    paint.xy=vec2((normal.x+normal.z)/8.0,1.0-normal.y);
    forward+=.034;
  }
  gl_Position=vec4((plane-pan*w)*screen,-forward,w);
}`

const scene=`#version 300 es
precision highp float;
in vec3 p;
in vec3 n;
uniform float clock;
uniform vec3 ball;
uniform float gold;
out vec4 result;
const vec3 eye=vec3(0.,1.273,.9696);
`

// Only the sphere needs the panel, lamp and tray reflection code. Keep it
// out of the program that shades every pixel of both rotors and the housing.
export const sphereSource=scene+`
uniform vec3 axis;
${ballLighting}
void main(){
  vec3 N=normalize(n);
  vec3 V=normalize(eye-p);
  result=vec4(lacquer(N,reflect(-V,N),clamp(dot(N,V),0.,1.)),1.);
}`

export const fragmentSource=scene+`
in vec3 paint;
flat in int surface;
uniform vec3 shadowBounds;
uniform vec3 prize;
uniform sampler2D marks;

float soft(float offset,float width,float fade) {
  return 1.0-smoothstep(width,width+fade,abs(offset));
}
float specular(vec3 v,vec3 l,float focus) {
  return pow(max(0.0,dot(v,l)),focus);
}
// Bright ceiling bars, a dark horizon and the warm light from the cabinet skirt.
vec3 studio(vec3 r){
  float strip=soft(r.y+.18,.038,.057)*soft(r.x,.74,.15)*step(0.0,r.z);
  float window=soft(r.x+.49,.085,.035)*soft(r.y-.31,.25,.09)*step(0.0,r.z);
  float rim=soft(r.z-.04,.022,.075);
  return vec3(.94,1.,1.)*(strip+window)+vec3(.35,.78,1.)*rim;
}
void main(){
  if(surface==6) {
    vec4 mark=texture(marks,paint.xy);
    if(mark.a<.42)discard;
    result=vec4(mark.rgb,1.);
    return;
  }
  vec3 N=normalize(n);
  vec3 V=normalize(eye-p);
  vec3 R=reflect(-V,N);
  vec3 L=normalize(vec3(-.45,-.3,.86));
  float facing=clamp(dot(N,V),0.,1.);
  float fresnel=pow(1.-facing,3.);
  float light=max(0.,dot(N,L));
  float radius=length(p.xy);
  float glow=specular(R,L,76.);
  vec3 reflection=studio(R);
  vec3 col=paint*(.66+.48*light);
  if(surface==0) {
    col+=reflection*.39+glow*.78+vec3(.12,.24,.36)*fresnel;
    if(N.z>.85){
      float edge=radius>.2?radius-.251:radius-.056;
      col*=.76+.24*smoothstep(0.,.018,abs(edge));
    }
    col+=vec3(.12,.1,.08)*smoothstep(.028,.044,p.z);
  } else if(surface==1) {
    float bands=soft(R.z-.62,.045,.12)+soft(R.z+.32,.038,.05);
    col=paint*(.36+.30*light+.35*abs(R.z)+.42*bands+.27*fresnel);
    col+=reflection*.43+glow*.82;
  } else if(surface==2) {
    float pulse=pow(.5+.5*cos(atan(p.y,p.x)*8.-clock*4.),4.);
    col=paint*(.9+pulse*.32)+vec3(.4)*light*light;
  } else if(surface==4) {
    float s=radius>.29?(radius-.340)/.085:(radius-.156)/.054;
    float edge=smoothstep(0.,.14,s)*(1.-smoothstep(.77,1.,s));
    col=paint*(.67+.30*edge+.12*light);
    float az=atan(p.y,p.x);
    col+=vec3(.11,.08,.04)*pow(abs(cos(az*3.+.74)),10.);
    col+=vec3(.24,.08,.01)*pow(max(0.,cos(az*4.+clock*1.64)),6.)*soft(s,.01,.34);
    col+=vec3(.20,.31,.45)*soft(s-.95,.01,.048);
    col+=vec3(.1,.13,.15)*(soft(s-.115,.005,.018)+soft(s-.86,.01,.015));
    col+=reflection*.16;
  } else if(surface==5) {
    col=paint*(.62+.56*light)+vec3(.01,.015,.038);
    col+=reflection*.13*smoothstep(-.02,0.,p.z);
  }
  vec3 delta=ball-p;
  if(dot(delta,delta)<shadowBounds.z){
    vec2 dist=delta.xy-.64*shadowBounds.xy*max(0.,delta.z);
    float near=dot(dist,dist);
    float penumbra=.00040+max(0.,delta.z-.023)*.012;
    float shadow=(1.-smoothstep(.00009,penumbra*2.05,near))*
                 (1.-smoothstep(.017,.089,delta.z))*smoothstep(-.005,.012,delta.z);
    // Contact darkening stays at the nearest surface when the cast shadow
    // shifts. Both vanish naturally as the ball lifts away.
    float contact=(1.-smoothstep(.023,.036,length(delta)))*smoothstep(.0,.022,dot(delta,N));
    col*=1.-.35*shadow;
    col*=1.-.85*contact;
    col+=mix(vec3(.23,.034,.009),vec3(.28,.134,.006),gold)*contact*(1.-.74*contact);
  }
  if(prize.z>0.){
    float d=length(p.xy-prize.xy);
    col+=vec3(1.,.82,.21)*(.66*soft(d-prize.z,.001,.007)+.29*soft(d,.03,.026));
  }
  result=vec4(col,1.);
}`

function compile(gl,type,text) {
  const shader=gl.createShader(type)
  gl.shaderSource(shader,text)
  gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  return shader
}
function legend(gl) {
  const atlas=document.createElement('canvas')
  atlas.width=1024
  atlas.height=128
  const c=atlas.getContext('2d')
  c.textAlign='center'
  c.textBaseline='middle'
  c.lineJoin='round'
  const symbols=['♥','◆','♣','●','✿','OUT','★','✦']
  symbols.forEach((symbol,i)=>{
    c.font='900 '+(i===5?49:96)+'px Arial,sans-serif'
    c.lineWidth=8
    c.strokeStyle=['#ad002c','#bf6300','#006654','#19349d','#971190','#10102b','#ac4806','#225698'][i]
    c.fillStyle='white'
    c.strokeText(symbol,64+i*128,68,115)
    c.fillText(symbol,64+i*128,68,115)
  })
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas)
  gl.generateMipmap(gl.TEXTURE_2D)
}
function material(gl,vertex,fragment,extra) {
  const program=gl.createProgram()
  gl.attachShader(program,vertex)
  gl.attachShader(program,compile(gl,gl.FRAGMENT_SHADER,fragment))
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  const uniforms=['screen','pan','rotation','shift','clock','ball','gold',...extra]
  const locations=Object.fromEntries(uniforms.map(key=>[key,gl.getUniformLocation(program,key)]))
  return {program,...locations}
}
function pipeline(gl) {
  const vertex=compile(gl,gl.VERTEX_SHADER,vertexSource)
  const cabinet=material(gl,vertex,fragmentSource,['shadowBounds','prize'])
  const sphere=material(gl,vertex,sphereSource,['mouthAndGap','axis'])
  gl.enable(gl.DEPTH_TEST)
  legend(gl)
  const upload=compact=>meshes(compact).map(vertices=>{
    const vao=gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
    for(let i=0;i<4;i++){
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12)
    }
    return {vao,count:vertices.length/10}
  })
  const fine=upload(false)
  let coarse,objects=fine
  function render(mat,index,angle) {
    gl.uniform2f(mat.rotation,Math.cos(angle),Math.sin(angle))
    gl.bindVertexArray(objects[index].vao)
    gl.drawArrays(gl.TRIANGLES,0,objects[index].count)
  }
  return function draw(clock,ball,winner,compact,follow) {
    objects=compact?(coarse??=upload(true)):fine
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const scale=Math.min(w/1.005,h/.732)*(follow?2:1)
    let x=ball?.x??0,y=ball?.y??0
    gl.viewport(0,0,w,h)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    let radius=0
    if(winner) {
      const track=winner.inner?INNER:OUTER
      const angle=track.omega*clock+TAU*winner.hole/track.holes
      x=track.orbit*Math.cos(angle)
      y=track.orbit*Math.sin(angle)
      radius=track.mouth
    }
    // Pan on the track plane. Following the ball's height would hide bounces.
    const k=1-.795601*y/1.60
    const light=ball&&lightAt(clock,ball)
    function bind(mat){
      gl.useProgram(mat.program)
      gl.uniform2f(mat.screen,2*scale/w,2*scale/h)
      gl.uniform2f(mat.pan,follow?x/k:0,follow?-.606*y/k+.07:0)
      gl.uniform1f(mat.clock,clock)
      gl.uniform3f(mat.ball,ball?.x??0,ball?.y??0,ball?.z??-2)
      gl.uniform1f(mat.gold,ball?.inner?1:0)
    }
    bind(cabinet)
    gl.uniform3f(cabinet.shift,0,0,0)
    gl.uniform3f(cabinet.prize,x,y,radius)
    if(light){
      const {dx,dy}=light
      // Maximum penumbra radius 50 mm, vertical reach 89 mm. Cull only
      // fragments beyond both shadow terms, including on a steep light ray.
      const reach=.050+.64*.089*Math.hypot(dx,dy)
      gl.uniform3f(cabinet.shadowBounds,dx,dy,reach*reach+.089*.089)
    }else gl.uniform3f(cabinet.shadowBounds,0,0,0)
    render(cabinet,0,0)
    render(cabinet,1,clock*OUTER.omega)
    render(cabinet,2,clock*INNER.omega)
    if(ball){
      bind(sphere)
      gl.uniform3f(sphere.shift,ball.x,ball.y,ball.z)
      gl.uniform3fv(sphere.axis,ball.axis??[0,0,1])
      gl.uniform3f(sphere.mouthAndGap,light.px,light.py,light.gap)
      render(sphere,3,0)
    }
  }
}

export function webglWheel(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:true,powerPreference:'low-power'})
  if(!gl)return null
  let draw=pipeline(gl)
  let last=[],previous=0,elapsed=0,budget=0,level=0,timer=0
  canvas.dataset.renderer='webgl2'
  canvas.dataset.detail='fine'
  canvas.addEventListener('webglcontextlost',event=>event.preventDefault())
  canvas.addEventListener('webglcontextrestored',()=>{
    draw=pipeline(gl)
    if(last.length)paint(false)
  })
  function paint(reduced){
    const width=Math.max(1,canvas.clientWidth)
    // Supersample at full quality. Avoid a permanent multi-sample buffer on
    // software graphics devices, where it costs most on the moving edges.
    const ratio=reduced?Math.min(devicePixelRatio,(level===2?410:570)/width):
      Math.min(2,Math.max(1.5,devicePixelRatio),1580/width)
    const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
    if(!w||!h||gl.isContextLost())return
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    draw(...last,reduced,canvas.dataset.view==='follow')
  }
  return (...args)=>{
    last=args
    const now=performance.now(),delta=now-previous
    previous=now
    // Reduce mesh detail and fill rate only after sustained slow draws.
    if(level<2&&delta>0&&delta<300){
      elapsed+=Math.min(130,delta)
      if(++budget===(level===0?6:12)){
        if(elapsed/budget>(level===0?31:40)){
          level++
          canvas.dataset.detail=level===1?'compact':'low'
        }
        elapsed=budget=0
      }
    }
    paint(level>0)
    if(level>0){
      clearTimeout(timer)
      timer=setTimeout(()=>paint(false),300)
    }
  }
}
