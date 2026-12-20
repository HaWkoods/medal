import { INNER, OUTER, TAU, RADIUS, laneHeight } from './physics.js'
import { INSIDE, RING } from './game.js'
import { enamel } from './geometry.js'

// Fixed overhead panels in metres. The light sources do not rotate with either
// the enamel or the ball. Half sizes describe the luminous face of each panel.
const lights=[
  {pos:[-.302,-.080,.294],size:[.036,.128],tint:[1,.93,.81],power:1.19},
  {pos:[ .314, .062,.242],size:[.109,.031],tint:[.77,.91,1],power:1.01},
  {pos:[ .063,-.326,.230],size:[.148,.024],tint:[.76,.91,1],power:.72},
  {pos:[-.052, .348,.315],size:[.144,.041],tint:[1,.92,.77],power:.56}
]

// The diffuse shadow and the lightweight Canvas renderer share this probe.
// Project each panel centre onto the plane below the ball, weighting by
// irradiance. The contact shadow stays directly under the ball.
export function lightAt(clock,ball,canvas=false) {
  const {x,y,z,inner}=ball
  const track=inner?INNER:OUTER
  const phase=clock*track.omega, pitch=TAU/track.holes
  const u=(Math.atan2(y,x)-phase)/pitch
  const a=phase+Math.round(u)*pitch
  const px=track.orbit*Math.cos(a),py=track.orbit*Math.sin(a)
  const glints=canvas?[]:null
  let dx=0,dy=0,total=0
  for(const {pos,power,size,tint} of lights){
    const lx=pos[0]-x,ly=pos[1]-y,lz=pos[2]-z
    const d2=lx*lx+ly*ly+lz*lz
    const d=Math.sqrt(d2), w=power*lz/(d*(.042+d2))
    if(glints){
      // Half vector in the Canvas camera, whose y scale is 0.70.
      const a=lx/d,b=ly/d+.714,c=lz/d+.70
      const len=Math.hypot(a,b,c)
      glints.push({u:a/len,v:(.7*b-.714*c)/len,vertical:size[1]>size[0],
        cold:tint[2]>tint[0],strength:power*Math.sqrt(.18/(.09+d2))})
    }
    dx+=w*lx/lz; dy+=w*ly/lz; total+=w
  }
  const radius=Math.hypot(x,y)
  const gap=z-RADIUS-laneHeight(track,radius)
  const light={dx:dx/total,dy:dy/total,px,py,gap}
  if(!glints)return light
  const list=inner?INSIDE:RING
  const id=list[(Math.round(u)%list.length+list.length)%list.length]
  const tint=radius>track.orbit+track.mouth?'#cdecf9':'#'+enamel[id].toString(16).padStart(6,'0')
  return {...light,glints,tint}
}

// Construct the shared GLSL constants once at import time. There is no
// reflection camera, cube map or readback from the drawing buffer.
const f=value=>value.toFixed(7)
const vector=v=>'vec'+v.length+'('+v.map(f).join(',')+')'
const color=id=>vector([16,8,0].map(shift=>((enamel[id]>>shift)&255)/255))
const panels=lights.map(({pos,size,tint,power})=>
  '  panel('+[vector(pos),vector(size),vector(tint),f(power)].join(',')+',N,R,blur,irradiance,shine);').join('\n')

export const ballLighting=`
uniform vec3 mouthAndGap;
const vec3 ring[${RING.length}]=vec3[](${RING.map(color)});
const vec3 innerRing[${INSIDE.length}]=vec3[](${INSIDE.map(color)});
const float ballRadius=${f(RADIUS)};

// Plane intersection in coordinates scaled by R.z, so grazing reflections
// cannot divide by zero. Broaden the highlight over the pixel footprint.
void panel(vec3 centre,vec2 halfSize,vec3 tint,float power,vec3 N,vec3 R,
           float blur,inout vec3 diffuse,inout vec3 spec){
  vec3 d=centre-p;
  float d2=dot(d,d);
  vec3 L=d*inversesqrt(d2);
  float irradiance=power*L.z*.127/(.042+d2);
  // The lip blocks oblique rays as the ball goes down the throat.
  vec2 opening=p.xy-mouthAndGap.xy+max(0.,-p.z)*d.xy/d.z;
  float mouth=mix(${f(OUTER.mouth)},${f(INNER.mouth)},gold);
  float shade=1.-smoothstep(mouth-.010,mouth,length(opening))*(1.-smoothstep(-.005,.001,p.z));
  diffuse+=tint*irradiance*shade*max(0.,dot(N,L)+.09);
  vec2 delta=abs(d.z*R.xy-R.z*d.xy)-halfSize*R.z;
  float miss=length(max(vec2(0.),delta));
  float face=1.-smoothstep(.0,.010+blur*d.z,miss);
  float haze=1.-smoothstep(.0,.098+blur*d.z,miss);
  float spot=pow(max(.0,dot(R,L)),38.);
  float near=.17/(.095+d2);
  spec+=tint*(1.26*face+.40*haze*haze+.52*spot)*power*sqrt(near)*shade*smoothstep(.0,.22,R.z);
}

// Follow the reflected ray onto the lane or the rotating enamel plate.
// The local floor and the well openings are softened to model glossy resin.
vec3 floorImage(vec3 R) {
  float pitch=mix(${f(TAU/OUTER.holes)},${f(TAU/INNER.holes)},gold);
  float orbit=mix(${f(OUTER.orbit)},${f(INNER.orbit)},gold);
  float radius=mix(${f(OUTER.mouth)},${f(INNER.mouth)},gold);
  float rim=orbit+radius;
  float slope=mix(${f(OUTER.slope)},${f(INNER.slope)},gold);
  float floorZ=slope*max(0.,length(p.xy)-rim);
  float t=clamp((p.z-floorZ)/max(.08,-R.z),0.,.21);
  vec2 hit=p.xy+t*R.xy;
  float r=length(hit);
  float phase=mix(${f(OUTER.omega)},${f(INNER.omega)},gold)*clock;
  float u=((r>.0001?atan(hit.y,hit.x):0.)-phase)/pitch;
  float i=floor(u+.5);
  vec2 local=vec2(r-orbit,(u-i)*pitch*orbit);
  float rough=.002+.14*t;
  vec3 pigment=gold>.5?innerRing[int(mod(i,${f(INSIDE.length)}))]:ring[int(mod(i,${f(RING.length)}))];
  vec3 plate=mix(vec3(.043,.045,.085),pigment,smoothstep(radius-rough,radius+rough,length(local)));
  float rib=1.-smoothstep(.002,.007+rough,orbit*pitch*.5-abs(local.y));
  plate=mix(plate,vec3(.78,.89,1.),rib*.65);
  return mix(plate,vec3(.72,.88,.99),smoothstep(rim-rough,rim+rough,r));
}

// The 96 real rim lights sit on a cylinder. Close ones resolve into individual
// points, and the more distant row blends into a thin, cool reflected line.
vec3 rimImage(vec3 R,float blur) {
  float horizontal=max(.001,length(R.xy));
  vec2 ray=R.xy/horizontal;
  float b=dot(p.xy,ray);
  float t=sqrt(b*b+.445*.445-dot(p.xy,p.xy))-b;
  vec2 hit=p.xy+ray*t;
  float arc=atan(hit.y,hit.x)*${f(96/TAU)};
  float offset=abs(fract(arc+.5)-.5)*.02913;
  float miss=abs((.048-p.z)*horizontal-R.z*t);
  float spread=.005+t*(.046+blur*.26);
  float bulb=1.-smoothstep(.002,spread+.003,length(vec2(offset,miss)));
  float band=1.-smoothstep(0.,spread*1.7,miss);
  vec3 tint=mix(vec3(.38,.87,1.),vec3(1.,.815,.39),1.-smoothstep(.0,.24,abs(fract(arc*.25+.5)-.5)));
  return mix(tint*bulb,vec3(.26,.56,.83)*band,smoothstep(.07,.21,t))*(.117/(.053+t));
}

vec3 lacquer(vec3 N,vec3 R,float facing){
  float blur=min(.22,.42*length(fwidth(N)));
  vec3 irradiance=vec3(.0),shine=vec3(.0);
${panels}
  float s=abs(dot(N,normalize(axis)));
  float width=.012+min(.13,.5*fwidth(s));
  float stripe=(1.-smoothstep(.0,width,abs(s-.43)))*(.012/width);
  vec3 pigment=mix(vec3(1.,.009,.003),vec3(1.,.357,.009),gold);
  pigment=mix(pigment,vec3(1.,.56,.123),stripe*.62);
  float up=.5+.5*N.z;
  float depth=smoothstep(-.026,.021,p.z);
  float escape=smoothstep(-.025,.022,ball.z);
  float edge=pow(1.-facing,3.);
  vec3 env=floorImage(R);
  vec3 fill=vec3(.024,.018,.029)+vec3(.140,.125,.16)*up*up;
  vec3 body=pigment*(fill+.87*irradiance+1.42*irradiance*irradiance);
  // Warm light diffused back out of the coating; reflections remain neutral.
  body+=vec3(.58,.068,.004)*irradiance*irradiance;
  body+=vec3(.050,.001,.004)*up;
  vec3 rail=rimImage(R,blur);
  vec3 reflected=mix(env,vec3(.094,.17,.26),smoothstep(-.46,.04,R.z));
  reflected=mix(reflected,vec3(.38,.52,.7),smoothstep(.14,.84,R.z));
  float bounce=smoothstep(-.07,.25,-N.z)*(1.-smoothstep(.31,.88,-N.z));
  body+=env*vec3(.252,.015,.007)*bounce;
  body+=vec3(.076,.018,.022)*edge;
  float contact=1.-smoothstep(.0,.012,ballRadius*(1.+N.z)+max(0.,mouthAndGap.z));
  float under=1.-smoothstep(-.69,-.05,N.z);
  float fresnel=.028+.26*edge;
  vec3 coat=reflected*reflected*fresnel*mix(vec3(1.),vec3(.88,.44,.42),under)+shine*shine+rail*rail*.73;
  coat+=vec3(.82,.94,1.)*edge*edge*(.58-.46*under);
  coat+=vec3(.17,.025,.01)*pow(1.-up,3.);
  vec3 energy=(body*(1.-.48*edge)+coat)*(.08+.92*depth)*(.06+.94*escape)*(1.-.76*contact);
  energy+=vec3(.017,.001,.004)*(1.-depth);
  return sqrt(1.-exp(-energy));
}
`
