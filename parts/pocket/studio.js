// A small WebGL 2 studio. The model and light share millimetre coordinates.
globalThis.PocketStudio=(()=>{
  'use strict'
  const {sin,cos,abs,max,min}=Math
  const {spec}=PrismPocket
  function axes(az,el){
    return [cos(az),-sin(az),0, -sin(az)*sin(el),-cos(az)*sin(el),cos(el),
      sin(az)*cos(el),cos(az)*cos(el),sin(el)]
  }
  function frame(state,w,h) {
    const {count,yaw,tilt,zoom,angle,spin=0}=state
    const arc=count*spec.pitch/2
    const cy=count===24?0:(spec.inner*cos(arc)+spec.outer)/2
    const eye=axes(yaw-spin,tilt),light=axes(angle-spin,.835)
    const f=3.3,aspect=w/h
    let distance=0
    // Fit both heights and both arcs without clipping the near corners.
    for(let i=0;i<=48;i++)for(const r of [spec.outer,spec.inner])for(const z of [-30,26]){
      const a=arc*(i/24-1), x=r*sin(a),y=r*cos(a)-cy
      const dot=j=>x*eye[j]+y*eye[j+1]+z*eye[j+2]
      distance=max(distance,dot(6)+f*max(abs(dot(0))/(aspect*.9),abs(dot(3))/.82))
    }
    return {eye,light,target:[0,cy,0],view:[f*zoom/aspect,f*zoom,distance],
      extent:[count===24?438:count===3?211:149,arc,count===24?1:0]}
  }

  const common=`#version 300 es
precision highp float;
uniform mat3 eye;
uniform mat3 light;
uniform vec3 target;
uniform vec3 view;
uniform vec3 extent;
`
  const depthVertex=common+`
layout(location=0) in vec3 position;
void main(){
  vec3 d=transpose(light)*(position-target);
  gl_Position=vec4(d.xy,-d.z,extent.x);
}`
  const depthFragment=`#version 300 es
precision highp float;
void main(){}`
  const vertex=common+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float material;
layout(location=4) in float ambient;
out vec3 p;
out vec3 n;
out vec3 albedo;
flat out int mat;
out float ao;
void main(){
  vec3 d=transpose(eye)*(position-target);
  float w=view.z-d.z;
  gl_Position=vec4(d.xy*view.xy,w*1.001-12.,w);
  p=position; n=normal; albedo=color; mat=int(material); ao=ambient;
}`
  const fragment=common+`
precision highp sampler2DShadow;
uniform sampler2DShadow shade;
uniform vec3 ball;
uniform vec3 screen;
uniform bool compact;
in vec3 p;
in vec3 n;
in vec3 albedo;
flat in int mat;
in float ao;
out vec4 result;

float visibility(vec3 N){
  vec3 q=transpose(light)*(p+N*.48-target);
  vec3 uv=vec3(q.xy,-q.z-.52)*(.5/extent.x)+.5;
  if(uv.z>=1.||uv.z<=0.||max(abs(uv.x-.5),abs(uv.y-.5))>.496)return 1.;
  // A fixed disk of comparison taps. No per-frame noise.
  float radius=(mat==4?3.6:1.45)*(.5/extent.x);
  float sum=0.;
  int taps=compact?5:12;
  vec2 v=vec2(1.,0.);
  mat2 stepAngle=mat2(-.737369,.67549,-.67549,-.737369);
  for(int i=0;i<taps;i++){
    sum+=texture(shade,uv+vec3(v*radius*sqrt((float(i)+.5)/float(taps)),0.));
    v=stepAngle*v;
  }
  return sum/float(taps);
}
float bar(vec3 ray,mat3 axes,vec2 halfSize,float rough){
  vec3 q=transpose(axes)*ray;
  vec2 d=max(abs(q.xy)-halfSize*q.z,vec2(0.));
  float dist=length(d);
  return smoothstep(.0,.36,q.z)*(1.-smoothstep(0.,rough,dist));
}
vec3 studio(vec3 R,float rough,float visible){
  // Four softboxes of different aspect ratios create curved reflections
  // across the cheeks, the rolled inner wall and polished metal trim.
  vec3 key=vec3(1.,.954,.86);
  float k=bar(R,light,vec2(.42,.087),rough);
  float haze=bar(R,light,vec2(.48,.1),rough+.24);
  mat3 fill=mat3(vec3(-1.,0.,0.),vec3(0.,.58,.8146),vec3(0.,-.8146,.58));
  mat3 edge=mat3(vec3(.0,-1.,.0),vec3(-.48,.0,.8773),vec3(.8773,.0,.48));
  mat3 left=mat3(vec3(.0,1.,.0),vec3(.26,.0,.9656),vec3(-.9656,.0,.26));
  // Spin the part under the stationary studio lighting.
  float c=cos(screen.z),s=sin(screen.z);
  R.xy=mat2(c,-s,s,c)*R.xy;
  vec3 env=vec3(.011,.018,.037)*(.8+.44*R.z);
  env+=vec3(.029,.045,.079)*smoothstep(.05,.68,R.z);
  env+=key*(k*2.69+.24*haze*haze)*visible;
  env+=vec3(.64,.835,1.)*1.11*bar(R,fill,vec2(.57,.041),rough);
  env+=vec3(.82,.96,1.)*.96*bar(R,edge,vec2(.088,.58),rough);
  env+=vec3(.68,.83,1.)*.87*bar(R,left,vec2(.55,.047),rough);
  env+=vec3(.35,.47,.58)*exp(-abs(R.z+.055)*29.);
  // Tall studio side flags and the diffuse floor in the lower hemisphere.
  float floorLight=exp(-12.*abs(R.z+.48));
  float strip=pow(max(0.,dot(R,normalize(vec3(.73,.48,-.32)))),17.);
  float panel=pow(max(0.,dot(R,normalize(vec3(-.67,.41,-.45)))),26.);
  env+=vec3(.18,.28,.39)*floorLight*(.18+strip+panel);
  env+=vec3(.82,.95,1.)*(.17*strip+.46*panel)*smoothstep(-.89,-.38,R.z);
  return env;
}
vec3 floorColor(){
  vec2 uv=(gl_FragCoord.xy-.5*screen.xy)/screen.y;
  float a=clamp(atan(p.x,p.y),-extent.y,extent.y);
  vec2 axis=vec2(sin(a),cos(a));
  vec2 hit=axis*clamp(dot(p.xy,axis),249.,347.);
  float d=length(p.xy-hit);
  float pool=exp(-dot(uv*vec2(.9,1.52),uv*vec2(.9,1.52))*1.7);
  vec3 rgb=vec3(.032,.047,.082)+vec3(.086,.136,.19)*pool+vec3(.023,.043,.06)*(.5+uv.y);
  float vis=d>95.?1.:visibility(vec3(0.,0.,1.));
  vec3 bleed=mix(vec3(1.,.18,.22),vec3(.07,.52,1.),smoothstep(-.27,-.046,a));
  bleed=mix(bleed,vec3(1.,.62,.16),smoothstep(.05,.275,a));
  rgb+=.056*bleed*exp(-d*.048)*(1.-extent.z);
  return rgb*(.47+.53*vis)*(.25+.75*smoothstep(.0,28.,d));
}
void main(){
  if(mat==4){
    result=vec4(floorColor(),1.);
    return;
  }
  vec3 N=normalize(n);
  vec3 V=normalize(target+eye[2]*view.z-p);
  vec3 L=light[2],R=reflect(-V,N);
  float nv=clamp(dot(N,V),0.,1.);
  float rim=pow(1.-nv,4.);
  float vis=visibility(N);
  float diffuse=max(0.,dot(N,L))*(.06+.94*vis);
  float sky=.5+.5*N.z;
  vec2 worldN=mat2(cos(screen.z),-sin(screen.z),sin(screen.z),cos(screen.z))*N.xy;
  float back=max(.0,dot(vec3(worldN,N.z),vec3(-.19,-.62,.761)));
  float occlusion=ao;
  float smoothness=mat==2?.027:mat==1?.165:mat==3?.055:.074;
  float blur=min(.18,.36*length(fwidth(N)));
  vec3 env=studio(R,smoothness+blur,vis);
  vec3 pigment=albedo*albedo;
  if(mat==0){
    // Light from the opposite lip is tinted. Recesses absorb light with depth.
    vec3 reflected=pigment*max(0.,-R.z)*.30;
    env=mix(.14*env+reflected,env,smoothstep(.21,.93,ao));
    if(ball.z>0.){
      vec3 rel=ball-p;
      float t=dot(rel,R);
      float miss=length(rel-R*t);
      env=mix(env,vec3(.83,.043,.029),smoothstep(0.,12.,t)*(1.-smoothstep(18.,26.+.07*t,miss)));
      occlusion*=.46+.54*smoothstep(22.9,34.,length(rel));
    }
  }
  float response=.114+.36*sky*sky+1.58*diffuse+.15*back;
  vec3 col=pigment*response*occlusion*occlusion;
  if(mat==2){
    float grain=.945+.055*sin(p.z*35.+p.x*.24);
    float streak=pow(.5+.5*sin(R.x*12.+R.z*2.),4.);
    float silver=.032+.37*abs(R.z)*abs(R.z)+.85*streak+diffuse*.27;
    col=pigment*(silver+1.8*env)*grain;
    col+=.13*env;
  }else if(mat==1){
    col+=ao*(env*.16+rim*vec3(.085,.16,.20));
  }else{
    float gloss=mat==3?.91:.74;
    col+=env*(gloss+.75*rim)*ao*ao;
    col+=pigment*rim*.24*ao;
    col+=vec3(.009,.021,.039)*back*ao;
    if(mat==0){
      float a=mod(atan(p.x,p.y)+.1308997,.2617994)-.1308997;
      float radial=length(p.xy);
      float r=length(radial*vec2(sin(a),cos(a))-vec2(0.,305.));
      float sleeve=1.-smoothstep(31.8,33.5,r);
      // Several dim reflections break up the view down into the throat.
      float echo=pow(max(0.,.5+.5*cos(atan(N.x,N.y)*21.)),4.);
      col+=sleeve*ao*ao*(.44*pigment+vec3(.18,.20,.24)*echo*smoothstep(.38,.73,ao));
      col+=pigment*ao*.21*exp(-abs(r-32.)*.32);
      col*=.72+.28*smoothstep(-8.,7.,p.z);
      col+=pigment*.085*pow(1.-sky,2.);
    }
    if(mat==3){
      float stripe=abs(dot(N,normalize(vec3(.34,-.28,.79))));
      col+=vec3(.86,.42,.049)*(1.-smoothstep(.0,.026,abs(stripe-.43)));
    }
  }
  result=vec4(sqrt(1.-exp(-col)),1.);
}`

  function mount(canvas){
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true})
    if(!gl)throw Error('WebGL 2 を利用できません')
    const shader=(type,source)=>{
      const obj=gl.createShader(type)
      gl.shaderSource(obj,source)
      gl.compileShader(obj)
      if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj))
      return obj
    }
    function program(v,f){
      const id=gl.createProgram()
      gl.attachShader(id,shader(gl.VERTEX_SHADER,v))
      gl.attachShader(id,shader(gl.FRAGMENT_SHADER,f))
      gl.linkProgram(id)
      if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id))
      const resources=['target','extent','light','view','eye','ball','screen','compact']
      return {id,...Object.fromEntries(resources.map(name=>[name,gl.getUniformLocation(id,name)]))}
    }
    const shadow=program(depthVertex,depthFragment),main=program(vertex,fragment)
    // Cache at most two meshes for each layout. The gauge is a separate
    // index range, so toggling it does not rebuild any geometry.
    const cache=new Map()
    function upload(count,compact){
      const data=PrismPocket.build(count,true,compact)
      const vao=gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW)
      const sizes=[3,3,3,1,1]
      sizes.forEach((size,i)=>{
        gl.enableVertexAttribArray(i)
        gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,[0,12,24,36,40][i])
      })
      return {vao,ball:data.ball,part:data.part,solid:data.solid}
    }
    const size=min(1536,gl.getParameter(gl.MAX_TEXTURE_SIZE))
    const map=gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D,map)
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size)
    for(const [key,value] of [
      [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],
      [gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
      [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]
    ])gl.texParameteri(gl.TEXTURE_2D,key,value)
    const fbo=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,map,0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('影の描画を初期化できません')
    gl.enable(gl.DEPTH_TEST)
    let mesh,oldBall,oldAngle
    function use(mat,params){
      gl.useProgram(mat.id)
      for(const key of ['target','view','extent'])gl.uniform3fv(mat[key],params[key])
      for(const key of ['eye','light'])gl.uniformMatrix3fv(mat[key],false,params[key])
    }
    return function draw(state,moving,low=false){
      if(gl.isContextLost())return
      const compact=moving&&low
      const key=state.count+':'+compact
      if(!cache.has(key))cache.set(key,upload(state.count,compact))
      if(mesh!==cache.get(key)||oldBall!==state.ball){
        mesh=cache.get(key)
        gl.bindVertexArray(mesh.vao)
        oldBall=state.ball
        oldAngle=undefined
      }
      const solid=state.ball?mesh.solid:mesh.part
      const pixels=compact?360000:moving?980000:2500000
      const scale=min(2,max(devicePixelRatio,1.28),Math.sqrt(pixels/
        max(1,canvas.clientWidth*canvas.clientHeight)))
      const w=max(1,Math.round(canvas.clientWidth*scale)),h=max(1,Math.round(canvas.clientHeight*scale))
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const params=frame(state,w,h)
      if(oldAngle!==state.angle-state.spin){
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
        gl.viewport(0,0,size,size)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        use(shadow,params)
        gl.drawElements(gl.TRIANGLES,solid,gl.UNSIGNED_INT,0)
        oldAngle=state.angle-state.spin
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,w,h)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      use(main,params)
      gl.uniform3fv(main.ball,state.ball?mesh.ball:[0,0,-100])
      gl.uniform3f(main.screen,w,h,state.spin)
      gl.uniform1i(main.compact,compact?1:0)
      gl.drawElements(gl.TRIANGLES,solid,gl.UNSIGNED_INT,0)
      gl.drawElements(gl.TRIANGLES,6,gl.UNSIGNED_INT,mesh.solid*4)
    }
  }
  return Object.freeze({mount,frame,vertex,fragment,depthVertex,depthFragment})
})()
