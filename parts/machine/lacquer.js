// Port of the v0.6.2 moving lacquer. Keep the optical model in metres,
// converting only at the boundary to the mm-based assembly.
globalThis.PrismLacquer=(()=>{
const lights=[
  {pos:[-.302,-.080,.294],size:[.036,.128],tint:[1,.93,.81],power:1.19},
  {pos:[ .314, .062,.242],size:[.109,.031],tint:[.77,.91,1],power:1.01},
  {pos:[ .063,-.326,.230],size:[.148,.024],tint:[.76,.91,1],power:.72},
  {pos:[-.052, .348,.315],size:[.144,.041],tint:[1,.92,.77],power:.56}
]


const f=value=>value.toFixed(7)
const vector=v=>'vec'+v.length+'('+v.map(f).join(',')+')'
const color=hex=>vector([16,8,0].map(shift=>((hex>>shift)&255)/255))
const enamel=[0x0061ec,0xff9b04,0x06c794,0x4936c5,0xf62759,0x02a0b7,
  0xff8920,0x9125cb,0x0685ef,0x04bd8e,0xffaf10,0xe40d47]
const panels=lights.map(({pos,size,tint,power})=>
  '  panel('+[vector(pos),vector(size),vector(tint),f(power)].join(',')+',N,R,blur,irradiance,shine);').join('\n')

return DeckStudio.common+`
uniform vec3 axis,opening,ball;
uniform bool gold;
uniform float rotorAngle;
in vec3 p,n;
out vec4 result;
vec3 P=vec3(0.);
vec3 mouthAndGap=vec3(0.);
const vec3 ring[12]=vec3[](${enamel.map(color)});
const float ballRadius=.023;
// Plane intersection in coordinates scaled by R.z, so grazing reflections
// cannot divide by zero. Broaden the highlight over the pixel footprint.
void panel(vec3 centre,vec2 halfSize,vec3 tint,float power,vec3 N,vec3 R,
           float blur,inout vec3 diffuse,inout vec3 spec){
  vec3 d=centre-P;
  float d2=dot(d,d);
  vec3 L=d*inversesqrt(d2);
  float irradiance=power*L.z*.127/(.042+d2);
  // The lip blocks oblique rays as the ball goes down the throat.
  vec2 passage=P.xy-mouthAndGap.xy+max(0.,-P.z)*d.xy/d.z;
  float mouth=(gold?.0385:.0378);
  float shade=1.-smoothstep(mouth-.010,mouth,length(passage))*(1.-smoothstep(-.005,.001,P.z));
  diffuse+=tint*irradiance*shade*max(0.,dot(N,L)+.09);
  vec2 delta=abs(d.z*R.xy-R.z*d.xy)-halfSize*R.z;
  float miss=length(max(vec2(0.),delta));
  float face=1.-smoothstep(.0,.010+blur*d.z,miss);
  float haze=1.-smoothstep(.0,.098+blur*d.z,miss);
  float spot=pow(max(.0,dot(R,L)),38.);
  float near=.17/(.095+d2);
  spec+=tint*(1.26*face+.40*haze*haze+.52*spot)*power*sqrt(near)*shade*smoothstep(.0,.22,R.z);
}

vec3 floorImage(vec3 R){
  float pitch=gold?1.04719755:.26179939;
  float orbit=gold?.115:.305;
  float radius=gold?.0385:.0378;
  float rim=gold?.156:${f(PrismRoll.track(false).lo/1000)};
  float z=(gold?.19:${f(PrismRoll.track(false).slope)})*max(0.,length(P.xy)-(gold?.156:${f(PrismRoll.track(false).zero/1000)}));
  float t=clamp((P.z-z)/max(.08,-R.z),0.,.21);
  vec2 hit=P.xy+t*R.xy;
  float r=length(hit);
  float u=((r>.0001?atan(hit.x,hit.y):0.)-rotorAngle)/pitch;
  float i=floor(u+.5);
  float edge=length(vec2(r-orbit,(u-i)*pitch*orbit));
  float rough=.002+.14*t;
  vec3 pigment=gold?vec3(.22,.66,.85):ring[int(mod(i,12.))];
  vec3 plate=mix(vec3(.043,.045,.085),pigment,smoothstep(radius-rough,radius+rough,edge));
  float side=gold?.007:mix(.009,.021,smoothstep(.302,.346,r));
  float rib=1.-smoothstep(.002,side+rough,(.5-abs(u-i))*pitch*(gold?orbit:r));
  plate=mix(plate,vec3(.58,.81,.97),rib*.41);
  vec3 enamel=gold?vec3(1.,.86,.56):vec3(.21,.67,.92);
  return mix(plate,enamel,smoothstep(rim-rough,rim+rough,r));
}
// The 96 real rim lights sit on a cylinder. Close ones resolve into individual
// points, and the more distant row blends into a thin, cool reflected line.
vec3 rimImage(vec3 R,float blur) {
  float horizontal=max(.001,length(R.xy));
  vec2 ray=R.xy/horizontal;
  float b=dot(P.xy,ray);
  float t=sqrt(b*b+.445*.445-dot(P.xy,P.xy))-b;
  vec2 hit=P.xy+ray*t;
  float arc=atan(hit.y,hit.x)*15.27887454;
  float offset=abs(fract(arc+.5)-.5)*.02913;
  float miss=abs((${f((48+PrismRoll.track(false).railLift)/1000)}-P.z)*horizontal-R.z*t);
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
  vec3 pigment=mix(vec3(1.,.009,.003),vec3(1.,.357,.009),float(gold));
  pigment=mix(pigment,vec3(1.,.56,.123),stripe*.62);
  float up=.5+.5*N.z;
  float depth=smoothstep(-.026,.021,P.z);
  float escape=smoothstep(-.025,.022,ball.z*.001);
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
void main(){
  P=p*.001;
  mouthAndGap=opening*.001;
  vec3 N=normalize(n),V=normalize(target+eye[2]*view.z-p);
  result=vec4(lacquer(N,reflect(-V,N),clamp(dot(N,V),0.,1.)),1.);
}`
})()
