// A fixed light rig and a perspective camera, in the coordinates of the deck.
globalThis.DeckStudio=(()=>{
  'use strict'
  const {sin,cos,abs,max,min}=Math
  const axes=(a,e)=>[cos(a),-sin(a),0, -sin(a)*sin(e),-cos(a)*sin(e),cos(e),
    sin(a)*cos(e),cos(a)*cos(e),sin(e)]
  const initial=()=>({mode:'full',yaw:-.13,tilt:.605,zoom:1,spin:0,angle:-Math.PI/3,
    turn:false,pockets:true,led:true,ball:true,azimuth:1.01})
  const views={full:[-.13,.605],lane:[2.66,.51],layers:[-.23,.28]}
  function frame(s,w,h){
    const lane=s.mode==='lane',layers=s.mode==='layers',a=s.azimuth
    const eye=axes(s.yaw+(lane?a:0)-s.spin,s.tilt)
    const light=axes(s.angle-s.spin,.87)
    const ball=PrismDeck.gauge(a)
    const rise=layers?82:0
    const shifts={base:[0,0,0],bed:[0,0,rise],rail:[0,0,rise*(s.pockets?3.25:2.4)+(s.railLift||0)],
      pockets:[0,0,rise*2.15],ball:[ball[0],ball[1],ball[2]+rise],floor:[0,0,0]}
    const target=lane?[368*sin(a),368*cos(a),16]:[0,0,layers?(s.pockets?120:84):-4]
    const f=3.55,aspect=w/h
    let distance=f*max(100,132/aspect),pan=-.064
    if(!lane){
      const bounds=[]
      distance=0
      // Fit the projected silhouette, rather than the centre of its box.
      // A close perspective makes the near wall look much taller than the far wall.
      for(const [radius,z] of [[394,-112],[465,-18],[466,52+shifts.rail[2]],[425,60+rise]]){
        for(let j=0;j<=48;j++){
          const t=Math.PI*j/48
          const x=radius*sin(t),y=radius*cos(t),dz=z-target[2]
          const up=dz*cos(s.tilt)-y*sin(s.tilt)
          const along=dz*sin(s.tilt)+y*cos(s.tilt)
          bounds.push([up,along])
          distance=max(distance,along+f*x/(aspect*.917))
        }
      }
      const span=d=>{
        let bottom=1e6,top=-1e6
        for(const [up,along] of bounds){
          const h=f*up/(d-along)
          top=max(top,h)
          bottom=min(bottom,h)
        }
        return [top-bottom,(top+bottom)/2]
      }
      let lo=distance,hi=6000
      const available=h<400?1.55:1.51
      if(span(distance)[0]>available){
        for(let j=0;j<13;j++){
          const mid=(lo+hi)/2
          if(span(mid)[0]>available)lo=mid
          else hi=mid
        }
        distance=hi
      }
      pan=-.07-span(distance)[1]
    }
    return {eye,light,shifts,target,pan,view:[f*s.zoom/aspect,f*s.zoom,distance],
      ball:s.ball?shifts.ball:[0,0,-200],extent:[layers?800:636,s.led?1:0,s.pockets&&!layers?1:0]}
  }
  const common=`#version 300 es
precision highp float;
uniform mat3 eye,light;
uniform float pan,phase;
vec3 rotary(vec3 v){
  float c=cos(phase),s=sin(phase);
  return vec3(mat2(c,-s,s,c)*v.xy,v.z);
}
uniform vec3 view,target,extent,shift;
vec3 shadowCoord(vec3 p){
  vec3 v=transpose(light)*(p-vec3(0.,0.,75.));
  return vec3(v.xy,-v.z)/extent.x;
}
`
  const depthVertex=common+`
layout(location=0) in vec3 position;
void main(){ gl_Position=vec4(shadowCoord(rotary(position)+shift),1.); }`
  const depthFragment=`#version 300 es
precision highp float;
void main(){}`
  const vertex=common+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in float material;
layout(location=4) in float ambient;
out vec3 p,n,tone;
flat out int mat;
out float ao;
void main(){
  p=rotary(position)+shift;
  vec3 d=transpose(eye)*(p-target);
  float w=view.z-d.z;
  gl_Position=material==4.?vec4(sign(position.xy),.999999,1.):
      vec4(d.xy*view.xy+vec2(0.,pan*w),w-18.,w);
  n=rotary(normal); tone=color; mat=material==12.?0:int(material); ao=ambient;
}`
  const fragment=common+`
precision highp sampler2DShadow;
uniform sampler2DShadow shade;
uniform vec3 ball,screen,mark;
uniform float railLift,laneEdge;
uniform bool gold;
uniform bool compact;
in vec3 p,n,tone;
flat in int mat;
in float ao;
out vec4 result;
const float TAU=6.28318530718;
float sq(float x){return x*x;}
float line(float d,float w){
  float aa=max(.001,fwidth(d)*.62);
  return 1.-smoothstep(w-aa,w+aa,abs(d));
}
float shadowAt(vec3 hit){
  vec3 q=shadowCoord(hit);
  if(max(max(abs(q.x),abs(q.y)),abs(q.z))>.986)return 1.;
  vec3 uv=q*.5+.5;
  float w=(mat==4?12.8:2.05)*.5/extent.x;
  uv.z-=.5*(compact?1.18:.87)/extent.x;
  // In motion the reduced shadow map uses the lower left quadrant of
  // the same depth texture. Both the tap footprint and UVs must scale.
  if(compact){uv.xy*=.5;w*=.5;}
  int taps=compact?4:10;
  float v=0.;
  vec2 dir=vec2(1.,0.);
  for(int i=0;i<taps;i++){
    v+=texture(shade,uv+vec3(dir*w*sqrt((float(i)+.5)/float(taps)),0.));
    dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
  }
  return v/float(taps);
}
// Intersect the reflected ray with the finite rectangular emitter. Avoid
// sliding a 2D highlight over the board when only the camera moves.
float softbox(vec3 R,vec3 pos,mat3 basis,float range,vec2 size,float blur){
  vec3 o=transpose(basis)*pos;
  vec3 v=transpose(basis)*R;
  float t=(range-o.z)/max(v.z,.001);
  vec2 hit=abs(o.xy+t*v.xy)-size;
  float d=length(max(hit,vec2(0.)));
  return smoothstep(.025,.22,v.z)*(1.-smoothstep(0.,blur*t,d));
}
vec3 reflectRoom(vec3 R,vec3 pos,float rough,float shadow){
  vec3 env=vec3(.024,.046,.079)*(.74+.72*R.z);
  float panel=softbox(R,pos,light,930.,vec2(375.,70.),rough);
  env+=vec3(1.,.951,.865)*shadow*(2.26*panel+.28*softbox(R,pos,light,930.,vec2(380.,95.),rough+.26));
  float c=cos(screen.z),s=sin(screen.z);
  mat2 rot=mat2(c,-s,s,c);
  R.xy=rot*R.xy;
  pos.xy=rot*pos.xy;
  mat3 fill=mat3(-1.,0.,0.,0.,.656,.755,0.,-.755,.656);
  mat3 side=mat3(0.,-1.,0.,-.5,0.,.866,.866,0.,.5);
  mat3 left=mat3(0.,1.,0.,.363,0.,.932,-.932,0.,.363);
  env+=vec3(.68,.82,1.)*softbox(R,pos,fill,1160.,vec2(577.,45.),rough);
  env+=vec3(.56,.77,.97)*softbox(R,pos,side,920.,vec2(58.,465.),rough);
  env+=vec3(.56,.74,.94)*softbox(R,pos,left,1040.,vec2(480.,62.),rough);
  env+=vec3(.48,.61,.77)*exp(-abs(R.z+.05)*26.);
  float u=dot(R,vec3(.712,.52,-.47));
  float v=dot(R,vec3(-.70,.53,-.46));
  env+=vec3(.72,.92,1.)*(.24*pow(max(u,0.),12.)+.33*pow(max(v,0.),18.));
  return env;
}
vec3 floorColor(){
  vec2 uv=(gl_FragCoord.xy-screen.xy*.5)/screen.y;
  vec3 camera=target+view.z*eye[2];
  vec3 ray=eye*vec3((2.*gl_FragCoord.xy/screen.xy-1.-vec2(0.,pan))/view.xy,-1.);
  vec3 at=camera+ray*((112.+camera.z)/max(.0001,-ray.z));
  float r=length(at.xy);
  float d=max(0.,r-390.);
  float pool=exp(-dot(uv*vec2(1.,1.66),uv*vec2(1.,1.66))*1.54);
  vec3 c=vec3(.035,.048,.088)+vec3(.111,.168,.225)*pool+vec3(.029,.055,.077)*(.5+uv.y);
  c+=extent.y*vec3(.0,.054,.088)*exp(-abs(d-90.)*.017);
  float f=r>925.?1.:mix(shadowAt(at+vec3(0.,0.,.53)),1.,smoothstep(560.,920.,r));
  return c*(.48+.52*f)*(.14+.86*smoothstep(0.,76.,d));
}
// Wavy inlays are printed underneath a smooth clear coat. Only the radial
// height gradient changes the normal, so the ball never hits a painted line.
vec3 flowing(float r,float a){
  float t=(r-laneEdge)/(425.-laneEdge);
  float swell=sin(7.*a+1.1*t)+.31*sin(13.*a-3.*t);
  float u=t+.13*swell;
  vec3 base=mix(vec3(.018,.146,.51),vec3(.08,.76,.94),smoothstep(-.18,1.06,u));
  base=mix(base,vec3(.59,.92,1.),.29+.28*sin(5.*a-5.4*t));
  base=mix(base,vec3(.026,.194,.56),.51*smoothstep(.45,.82,t));
  float gleam=.5+.5*sin(8.*a+6.*t+1.22*sin(11.*a));
  base+=vec3(.025,.116,.13)*sq(gleam);
  float band=smoothstep(.0,.18,t)*(1.-smoothstep(.82,1.,t));
  float thread=0.;
  for(int j=0;j<6;j++){
    float k=float(j)/5.;
    float off=.205+.59*k+.078*sin(8.*a+1.8*k)+.025*sin(15.*a-2.*k);
    thread+=line(t-off,.0052);
  }
  base=mix(base,vec3(.65,.96,1.),clamp(thread*.65*band,0.,1.));
  float edge=line(r-laneEdge-5.,.83)+line(r-418.,.8);
  float ticks=line(r-414.,1.)*line(sin(96.*a),.24);
  return mix(base,vec3(1.,.826,.392),clamp(edge+.87*ticks,0.,1.));
}
vec3 pearl(float r,float a){
  vec3 wash=mix(vec3(1.,.766,.336),vec3(1.,.98,.855),smoothstep(0.,26.,r-156.));
  wash+=.066*sin(a*6.+r*.26)*vec3(.17,.68,1.);
  float marks=line(r-162.,1.2)+line(r-202.,.95)+line(r-165.,.34);
  marks+=line(r-171.,1.7)*line(sin(36.*a),.29);
  return mix(wash,vec3(.89,.47,.09),clamp(marks,0.,1.));
}
vec3 diode(float a){
  float d=cos(96.*a)*.5+.5;
  float key=smoothstep(.69,1.,cos(24.*a));
  return (.22+.78*d*d)*mix(vec3(.20,.85,1.),vec3(1.,.59,.13),key)*extent.y;
}
void main(){
  float r=length(p.xy);
  if(mat==4){result=vec4(floorColor(),1.);return;}
  float a=atan(p.x,p.y);
  vec3 N=normalize(n),V=normalize(target+eye[2]*view.z-p),L=light[2];
  vec3 R=reflect(-V,N);
  float z=p.z-shift.z;
  float nv=clamp(dot(N,V),0.,1.);
  float rim=sq(sq(1.-nv));
  float shadow=shadowAt(p+N*.57);
  float diffuse=max(0.,dot(N,L))*(.061+.939*shadow);
  float up=.5+.5*N.z;
  float back=max(0.,dot(N,vec3(-.21,-.56,.794)));
  float rough=mat==2?.044:mat==3?.047:mat==1?.19:mat==8?.25:mat==6?.092:.078;
  vec3 env=reflectRoom(R,p,rough+min(.21,.32*length(fwidth(N))),shadow);
  vec3 albedo=tone;
  if(mat==6)albedo=flowing(r,a);
  if(mat==7)albedo=pearl(r,a);
  if(mat==10){
    a-=phase;
    // The inner receiver plate gets small radial index marks.
    albedo=mix(tone,vec3(.35,.802,.955),.46+.37*cos(12.*a));
    albedo=mix(albedo,vec3(.84,.96,1.),.8*line(sin(3.*a+1.57),.023));
    albedo*=.83+.17*smoothstep(56.,70.,r);
  }
  float occ=ao;
  if((mat==6||mat==0||mat==9||mat==7||mat==10)&&ball.z>-23.){
    // Near-field occlusion and the reflection of the gauge sphere.
    vec3 rel=ball-p;
    float d=dot(rel,R),q=length(rel-R*d);
    float blur=2.+max(.05*d,0.);
    float mask=(1.-smoothstep(23.-blur,23.+blur,q))*smoothstep(0.,14.,d);
    vec3 paint=gold?vec3(.95,.47,.045):vec3(.8,.038,.017);
    env=mix(env,paint*(.21+.49*q/23.),mask*.88);
    occ*=.18+.82*smoothstep(22.7,37.,length(rel));
  }
  float lit=.093+.347*up*up+1.38*diffuse+.18*back;
  vec3 col=albedo*albedo*occ*occ*lit;
  if(mat==2){
    // Anisotropic mottling along the circumference of turned metal.
    float grain=.96+.04*sin(r*31.+z*23.+1.6*sin(a*16.));
    float streak=sq(sq(.5+.5*sin(R.x*11.+R.z*3.)));
    float silver=.032+.35*sq(R.z)+.65*streak+diffuse*.41;
    col=(albedo*albedo*(silver+1.63*env)*grain+env*.14)*occ;
  }else if(mat==1||mat==8){
    col+=occ*(env*.174+rim*vec3(.045,.139,.205));
    if(mat==8){
      float slot=cos(a*144.+z*.071);
      float cut=smoothstep(-.26,.08,slot)*smoothstep(-58.,-55.,z)*(1.-smoothstep(-38.,-35.,z));
      col=mix(col,vec3(.002,.006,.012),.94*cut);
      col+=vec3(.052,.125,.142)*line(slot+.35,.15);
    }
    if(r>420.)col+=diode(a)*(.19*exp(-abs(r-445.)*.10)*exp(-abs(z-48.)*.12));
    if(r>455.)col+=extent.y*vec3(.01,.16,.21)*exp(-abs(z-21.)*.29);
  }else if(mat==5||mat==11){
    col=tone*tone*(.08+.065*diffuse+extent.y*(mat==5?2.28:1.36));
    col+=env*.36+extent.y*vec3(.28)*pow(max(N.z,0.),8.);
  }else if(mat==9){
    float led=r>300.?1.:.38;
    col=.19*col+env*.73+led*diode(a)*(.072+.68*exp(-abs(z-40.)*.2));
    col+=vec3(.16,.25,.31)*sq(.5+.5*cos(z*.36))*.32;
    col*=.6+.4*occ;
  }else{
    float gloss=mat==3?.91:mat==6||mat==7?.425:.68;
    if(mat==0){
      env*=.081+.92*smoothstep(.21,.92,occ);
      col+=albedo*albedo*.18*occ*(1.-up);
      col*=.74+.26*smoothstep(-8.,7.,z);
    }
    if(mat==6||mat==7){
      vec3 refl=(mat==6?diode(a):vec3(.97,.71,.29)*extent.y);
      col+=refl*(.5*exp(-abs(r-(mat==6?425.:210.))*.106));
      if(mat==6){
        // Ray against the cylindrical guard. Project a blurred reflection of
        // the low strip and the individually spaced lamps onto the clear coat.
        float xy2=max(.0001,dot(R.xy,R.xy));
        float u=dot(R.xy,p.xy);
        float reach=(sqrt(max(0.,u*u+(425.*425.-r*r)*xy2))-u)/xy2;
        vec3 hit=p+reach*R;
        float hz=hit.z-shift.z-railLift;
        float ha=atan(hit.x,hit.y);
        float b=exp(-abs(hz-44.)*.070);
        float f=smoothstep(14.,22.,hz)*(1.-smoothstep(45.,56.,hz));
        vec3 wall=vec3(.10,.14,.20)*(.27+.73*sq(.5+.5*cos(hz*.32)));
        env=mix(env,wall,.82*f)+diode(ha)*b*.76;
        // Under the wall, the printed surface picks up a narrow dark band.
        col*=.56+.44*smoothstep(0.,12.,425.-r);
        col*=1.-extent.z*.25*exp(-abs(r-laneEdge)*.21);
        env+=vec3(.014,.051,.105)*smoothstep(-.08,.61,dot(R.xy,p.xy/r));
      }
    }
    if(mat==3)env*=.88;
    col+=env*(gloss+.7*rim)*occ*occ+rim*albedo*albedo*.24*occ;
    if(mat==3){
      float stripe=abs(dot(N,normalize(vec3(.35,-.37,.83))));
      col+=vec3(.87,.48,.058)*line(stripe-.43,.023);
      col+=vec3(.11,.025,.016)*max(-R.z,0.);
      col+=vec3(.013,.071,.18)*max(-N.z,0.)*.46;
      col+=vec3(.22,.0,.0)*max(.0,dot(L,N));
      col*=.095+.905*smoothstep(-1.,-.56,N.z);
    }
  }
  if(mark.z>0.&&(mat==0||mat==2||mat==10)){
    float d=abs(length(p.xy-mark.xy)-mark.z);
    col+=vec3(.30,1.,.98)*smoothstep(-9.,1.,z)*(2.2*line(d,1.45)+.34*exp(-.18*d));
  }
  result=vec4(sqrt(1.-exp(-max(col,vec3(0.)))),1.);
}`
  function mount(canvas,assembly=null){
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
      const resources=['pan','shift','target','extent','light','view','eye','ball','screen','compact',
        'phase','mark','railLift','laneEdge','gold','axis','opening','rotorAngle']
      return {id,...Object.fromEntries(resources.map(name=>[name,gl.getUniformLocation(id,name)]))}
    }
    const shadow=program(depthVertex,depthFragment),main=program(vertex,fragment)
    const sphere=assembly?program(vertex,assembly.ballShader):null
    // Two meshes total. All layouts, lighting states and removable parts
    // are drawn by selecting ranges and translating the same geometry.
    const cache=new Map()
    function upload(compact){
      const data=assembly?assembly.model(compact):PrismDeck.build(compact)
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
      return {vao,groups:data.groups}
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

    // Front pieces first allow early depth rejection on the receiver plate.
    const order=assembly?['ball','rail','pockets','rotor','hub','bed','base','floor']:
      ['ball','rail','pockets','bed','base','floor']
    let previousShadow
    function use(mat,params){
      gl.useProgram(mat.id)
      for(const key of ['target','view','extent'])gl.uniform3fv(mat[key],params[key])
      for(const key of ['eye','light'])gl.uniformMatrix3fv(mat[key],false,params[key])
      gl.uniform1f(mat.pan,params.pan)
    }
    return function draw(state,moving,low=false){
      if(gl.isContextLost())return
      const compact=moving&&low
      if(!cache.has(compact))cache.set(compact,upload(compact))
      const {vao,groups}=cache.get(compact)
      gl.bindVertexArray(vao)
      const pixels=compact?360000:moving?980000:2500000
      const scale=min(2,max(devicePixelRatio,1.28),Math.sqrt(pixels/
        max(1,canvas.clientWidth*canvas.clientHeight)))
      const w=max(1,Math.round(canvas.clientWidth*scale)),h=max(1,Math.round(canvas.clientHeight*scale))
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      const params=assembly?assembly.frame(state,w,h):frame(state,w,h)
      const drawParts=mat=>{
        for(const name of order){
          const {start,count}=groups[name]
          if((name==='floor'&&mat===shadow)||state[name]===false||!count)continue
          if(name==='ball'&&assembly&&(!params.visible||mat===main))continue
          gl.uniform1f(mat.phase,params.phases?.[name]??0)
          gl.uniform3fv(mat.shift,params.shifts[name])
          gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start*4)
        }
      }
      // Looking around, zooming, and changing the LED power do not move
      // any shadow caster relative to the key light.
      const key=assembly?compact+params.shadowKey:[compact,state.angle-state.spin,state.mode==='layers',
        state.pockets,state.ball&&state.azimuth].join('/')
      if(key!==previousShadow){
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
        const resolution=compact?size/2:size
        gl.viewport(0,0,resolution,resolution)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        use(shadow,params)
        drawParts(shadow)
        previousShadow=key
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null)
      gl.viewport(0,0,w,h)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      if(sphere&&params.visible){
        use(sphere,params)
        gl.uniform3fv(sphere.shift,params.ball)
        gl.uniform3fv(sphere.ball,params.ball)
        gl.uniform3fv(sphere.axis,params.axis)
        gl.uniform3fv(sphere.opening,params.opening)
        gl.uniform1i(sphere.gold,state.inside?1:0)
        gl.uniform1f(sphere.rotorAngle,params.rotorAngle)
        gl.drawElements(gl.TRIANGLES,groups.ball.count,gl.UNSIGNED_INT,groups.ball.start*4)
      }
      use(main,params)
      if(assembly){
        gl.uniform3fv(main.mark,params.mark)
        gl.uniform1i(main.gold,state.inside?1:0)
      }
      gl.uniform1f(main.railLift,state.railLift||0)
      gl.uniform1f(main.laneEdge,assembly?.laneEdge??PrismDeck.spec.edge)
      gl.uniform3fv(main.ball,params.ball)
      gl.uniform3f(main.screen,w,h,state.spin)
      gl.uniform1i(main.compact,compact?1:0)
      drawParts(main)
    }
  }
  return Object.freeze({mount,frame,views,initial,vertex,fragment,depthVertex,depthFragment,common,axes})
})()
