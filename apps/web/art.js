// Original pixel scenes. All coordinates use a fixed low-resolution grid.
const letters = {
  A:'0e11111f111111', B:'1e11111e11111e', C:'0f10101010100f', D:'1e11111111111e',
  E:'1f10101e10101f', F:'1f10101e101010', G:'0f10101711110f', H:'1111111f111111',
  I:'1f04040404041f', J:'0702020212120c', K:'11121418141211', L:'1010101010101f',
  M:'111b1515111111', N:'11191915131311', O:'0e11111111110e', P:'1e11111e101010',
  Q:'0e11111115120d', R:'1e11111e141211', S:'0f10100e01011e', T:'1f040404040404',
  U:'1111111111110e', V:'11111111110a04', W:'1111111515150a', X:'11110a040a1111',
  Y:'11110a04040404', Z:'1f01020408101f'
}
function brush(canvas,seed=29) {
  const c=canvas.getContext('2d'), W=canvas.width,H=canvas.height
  const rand=n=>Math.floor((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296*n)
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))}
  const grad=(x,y,X,Y,colors)=>{
    const g=c.createLinearGradient(x,y,X,Y)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  const line=(x,y,u,v,col,size=1)=>{
    const n=Math.max(Math.abs(u-x),Math.abs(v-y),1)
    for(let i=0;i<=n;i++)rect(x+(u-x)*i/n,y+(v-y)*i/n,size,size,col)
  }
  const oval=(x,y,w,h,col)=>{
    for(let j=-h;j<=h;j++){
      const u=Math.round(w*Math.sqrt(1-(j/h)**2))
      rect(x-u,y+j,2*u+1,1,col)
    }
  }
  const arc=(x,y,w,h,col,size=1,tilt=0,min=0,max=6.284)=>{
    for(let a=min;a<=max;a+=0.42/w){
      const u=w*Math.cos(a),v=h*Math.sin(a)
      rect(x+u*Math.cos(tilt)-v*Math.sin(tilt),y+v*Math.cos(tilt)+u*Math.sin(tilt),size,size,col)
    }
  }
  const star=(x,y,n=2,col='#fff9cc')=>{
    rect(x-n,y,n*2+1,1,col);rect(x,y-n,1,n*2+1,col)
    if(n>2)rect(x-1,y-1,3,3,col)
    rect(x,y,1,1,'#fff')
  }
  const glow=(x,y,r,color)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function label(word,x,y,s,top,base,outline=0,lean=0) {
    const ink=(dx,dy,fill)=>{
      for (const [k,L] of [...word].entries()) {
        for(let j=0;j<7;j++){
          const bits=parseInt(letters[L].slice(j*2,j*2+2),16)
          for(let i=0;i<5;i++)if(bits&(16>>i))
            rect(x+k*6*s+i*s+dx+Math.floor((6-j)*lean),y+j*s+dy,s+(s>1?1:0),s,fill)
        }
      }
    }
    if(outline) {
      for(let d=outline;d>=1;d--)for(const dx of [-d,0,d])for(const dy of [-d,0,d,2*d])ink(dx,dy,'#160d40')
      ink(0,outline,base)
    }
    ink(0,0,grad(0,y,0,y+s*7,[top,top,base]))
  }
  return {c,W,H,rand,rect,grad,line,oval,arc,star,glow,label}
}
function coin(b,x,y,r){
  const {oval,rect,star}=b
  const layer=(s,col,dy=0)=>oval(x,y+dy,Math.round(r*s*.91),Math.round(r*s),col)
  layer(1,'#873014',2);layer(1,'#f88018',1);layer(1,'#ffce28')
  layer(.9,'#fff798',-1);layer(.78,'#ef7910');layer(.65,'#ffb719')
  rect(x-1,y-r*.46,3,r*.88,'#e76a0c')
  rect(x-2,y-r*.5,3,r*.85,'#fff47a')
  star(x-r*.65,y-r*.7,2)
}
function park(b){
  const {W,H,rect,rand,line,oval,arc,star,grad,glow,label}=b
  rect(0,0,W,H,grad(0,0,0,98,['#171451','#432080','#9c3f9f','#fc777e','#ffb563']))
  glow(390,82,112,'#ffad5388')
  for(let i=0;i<174;i++){
    const x=rand(W),y=rand(70)
    if(i%15===1)star(x,y,1+rand(2))
    else rect(x,y,1,1,['#fff','#8a9cff','#ffbeee'][rand(3)])
  }
  for(const [x,y] of [[275,13],[497,29],[323,40]]){
    for(let i=0;i<20;i++)rect(x+i,y-i*.48,2,1,'rgba(255,211,247,'+(1-i/20)+')')
    star(x,y,1)
  }
  for(let i=0;i<37;i++){
    const x=rand(W),y=35+rand(51),color=y<52?'#ae62c357':'#ee7ba175'
    for(let j=0;j<6;j++)rect(x+rand(33),y+rand(6),6+rand(19),1+rand(4),color)
    rect(x-5,y+8,30+rand(30),1,'#ffbdaf66')
  }
  for(let k=0;k<2;k++){
    for(let x=0;x<W;x+=5+rand(7)){
      const y=69+k*13+rand(20)
      const color=k?'#382371':'#683491'
      rect(x,y,10,50,color)
      if(rand(3)===1){rect(x+2,y-4,5,6,color);rect(x+4,y-11,1,9,color);rect(x+4,y-11,1,1,'#ffcd91')}
      for(let j=y+2;j<110;j+=4)for(let a=x+1;a<x+9;a+=3)
        if(rand(4)===0)rect(a,j,2,2,rand(2)?'#ffac88':'#ab77e5')
    }
  }
  // Twisting lit roller-coaster track behind the wheel.
  for(let i=0;i<2;i++){
    let prev=0
    for(let x=150;x<W;x++){
      const y=i===0?79+17*Math.cos((x-214)/24)+8*Math.sin(x/19):85+22*Math.cos(x/19)
      if(x%9===0) {
        rect(x,y+2,2,H,'#261758')
        if(prev)line(x-9,prev+4,x,y+20,'#422065',1)
        prev=y
      }
      rect(x,y,1,5,'#261758');rect(x,y+3,1,1,'#ef4e93')
      rect(x,y,1,1,'#ff98bb');if(x%4===0)rect(x,y,2,1,'#ffe199')
    }
  }
  const x=405,y=54,r=42
  glow(x,y,64,'#f366bb80')
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10,px=x+r*Math.cos(a),py=y+r*Math.sin(a)
    line(x,y,px,py,'#431e6a')
    line(x,y,x+29*Math.cos(a+.31),y+29*Math.sin(a+.31),'#ff98b9')
    line(x+29*Math.cos(a),y+29*Math.sin(a),px,py,'#ffdd84')
    line(px,py,x+29*Math.cos(a+.31),y+29*Math.sin(a+.31),'#ffa7cd')
  }
  for(const [rr,col,s] of [[43,'#45195c',2],[42,'#ff5ba0',2],[41,'#fff4ae',1],[37,'#ffb1ea',1],[30,'#ff659b',2],[29,'#fff7ad',1],[14,'#fff1b2',1]])
    arc(x,y,rr,rr,col,s)
  for(let i=0;i<20;i++){
    const a=i*Math.PI/10,u=x+r*Math.cos(a),v=y+r*Math.sin(a)
    const color=['#ff568c','#59e1e7','#ffb93e','#c786ff'][i%4]
    rect(u,v-1,1,4,'#31144c');rect(u-4,v+2,9,6,'#2a134e')
    rect(u-3,v+1,7,8,'#341648');rect(u-3,v+2,7,5,color)
    rect(u-2,v+3,5,3,'#fffabe');rect(u,v+3,1,3,'#bd5281')
    rect(u-2,v+7,5,1,color);star(u,v,1)
  }
  for(const dx of [-17,17]){
    line(x,y,x+dx,108,'#241452',4)
    line(x+1,y,x+dx+1,108,'#fe5d8c',1)
    for(let i=1;i<17;i++)rect(x+1+dx*i/17,y+i*3,1,2,'#ffdc6e')
  }
  oval(x,y,9,9,'#3e165c');oval(x,y,8,8,'#ff4984');oval(x,y,6,6,'#ffe488')
  star(x,y,5,'#fffbe1')
  for(let i=0;i<175;i++)oval(rand(W),106+rand(16),6+rand(7),6+rand(6),rand(2)?'#19163f':'#272053')
  function tent(cx,base,w,col) {
    rect(cx,base-w-8,1,11,'#482155')
    for(let i=0;i<9;i++)rect(cx+i,base-w-8,1,5-i/2,col)
    for(let j=0;j<w;j++){
      const u=Math.floor(.38*j+.62*j*j/w)
      rect(cx-u,base-w+j,u*2+1,1,col)
      for(let k=-1;k<2;k++)rect(cx+k*.67*u-.16*u,base-w+j,Math.ceil(.32*u),1,'#fff5c0')
    }
    rect(cx-w,base,w*2,20,'#471953')
    for(let a=cx-w;a<cx+w;a+=5){oval(a,base,2,2,'#ea4978');rect(a,base,1,1,'#fffa9c');rect(a,base+4,3,6,'#ffa545')}
  }
  tent(345,104,18,'#fc4277');tent(460,104,21,'#f55591');tent(503,101,25,'#c14ba2')
  rect(253,88,65,25,'#28154d');rect(250,85,70,4,'#ed57a4')
  rect(257,68,57,19,'#281845');rect(259,70,53,15,'#fc68af');rect(260,71,51,13,'#4c2071')
  label('PARK',263,74,1,'#fffab4','#ffd55d')
  for(let i=0;i<4;i++)star(294+i*5,77,1)
  for(let i=0;i<8;i++)rect(255+i*8,91,6,13,i%2?'#ff8791':'#ffce88')
  for(let i=0;i<W;i++){
    const yy=95+6*Math.sin(i/17)
    rect(i,yy,1,1,'#21113c')
    if(i%6===1)oval(i,yy+1,1,1,rand(2)?'#ffdb60':'#ff94da')
  }
  for(let x0=0;x0<W;x0+=3)oval(x0,114,4,rand(10)+3,'#131436')
  rect(0,0,340,H,grad(0,0,340,0,['#131337','#181943fa','#181742e6','#1f16477a','#1e164700']))
  for(let i=0;i<56;i++)rect(rand(245),rand(109),1,1,'#bfaaff66')
  for(const [u,v] of [[175,23],[121,87],[218,62],[26,14],[201,97]])star(u,v,1,'#fff6c6')
}
function cosmos(b) {
  const {W,H,rect,rand,grad,line,arc,oval,glow,star,c}=b
  rect(0,0,W,H,grad(0,0,W,H,['#211359','#4c1d97','#8b40cf','#281777']))
  for(let i=0;i<38;i++){
    const x=rand(W),y=rand(H)
    line(x,y,x+42,y-20,'#be80ff22',2+rand(3))
  }
  for(let i=0;i<146;i++)rect(rand(W),rand(H),1,1,i%2?'#e2c0ff':'#9a97fa')
  for(const [x,y,s] of [[18,22,2],[31,83,2],[80,10,1],[116,21,2],[131,76,3],[216,63,2],[204,81,3],[151,11,2],[90,87,2],[229,27,1]])star(x,y,s)
  for(let i=0;i<6;i++){
    const x=rand(W),y=rand(H)
    line(x,y,x+14,y-8,'#e492f9');star(x,y,1)
  }
  glow(192,45,60,'#ff72b9aa')
  oval(229,27,15,15,grad(216,12,230,43,['#fff299','#ff925e','#eb4496','#632489']))
  arc(229,27,25,5,'#371475',3,-.4,0,Math.PI)
  arc(229,27,25,5,'#ffd67c',2,-.4,0,Math.PI)
  arc(229,27,25,5,'#ff92dc',1,-.4,Math.PI-.5,Math.PI+.75)
  for(let i=0;i<4;i++){
    const x=219+i*5
    line(x,21,x+4,19,'#fff8a3')
  }
  for(let i=0;i<20;i++){
    const x=rand(W)
    oval(x,111+rand(6),18,14+rand(15),grad(0,81,0,114,['#f3a0fb','#8940d2','#412197']))
  }
  // Rocket sprite, inverse-mapped to the diagonal grid.
  const sprite=document.createElement('canvas')
  sprite.width=66;sprite.height=122
  const p=brush(sprite)
  for(let j=0;j<44;j++){
    const w=Math.round((44-j)*.25)+rand(3)
    p.rect(33-w,75+j,w*2+1,1,j<20?'#ff6d21':'#fb4294')
    p.rect(33-w*.7,75+j,w*1.4,1,'#ffbf31')
    if(j<28)p.rect(33-w*.44,75+j,w*.88,1,'#fffcb3')
  }
  for(let i=0;i<8;i++)p.rect(22+i*.4,70+i,23-i*.8,1,i<4?'#191441':'#6770aa')
  for(let j=0;j<32;j++){
    const w=14+Math.round(13*Math.sin(j/21))
    p.rect(33-w,44+j,2*w+1,1,'#221347')
    if(j>1&&j<29)p.rect(35-w,44+j,2*w-3,1,j<20?'#ff494e':'#b52060')
    if(j>10)p.rect(33-(j-10)*1.14,44+j,(j-10)*2.3,1,'#251649')
  }
  const shape=j=>Math.round(17*Math.sin(j/31)**.78)
  for(let j=1;j<72;j++){
    const w=shape(j)
    p.rect(33-w,2+j,w*2+1,1,'#221342')
    if(j>3&&j<70){
      const red=j<23||j>62
      p.rect(35-w,2+j,w*2-3,1,red?'#c51c4f':'#8e99db')
      p.rect(35-w,2+j,w*1.57-3,1,red?'#ff4344':'#d4ecff')
      p.rect(35-w,2+j,w*1.1-3,1,red?'#ff7858':'#fffdf0')
      if(j<20)p.rect(34-w*.62,j+2,2,1,'#ffd18f')
    }
  }
  for(const [r,color] of [[12,'#292058'],[10,'#5860ac'],[9,'#141c57'],[8,'#1261bf'],[6,'#0cd0fa']])p.oval(33,40,r,r,color)
  p.oval(30,37,3,3,'#fff');p.rect(34,34,2,2,'#fff')
  p.oval(33,65,4,14,'#482057');p.oval(33,65,3,12,'#f43246');p.rect(31,58,2,11,'#ff9369')
  const pixels=p.c.getImageData(0,0,66,122).data
  for(let y=0;y<H;y++)for(let x=106;x<W;x++){
    const u=Math.round(33+(x-176)*.78+(y-45)*.63),v=Math.round(39-(x-176)*.63+(y-45)*.78)
    if(u<0||u>=66||v<0||v>=122)continue
    const k=(v*66+u)*4
    if(pixels[k+3])rect(x,y,1,1,'rgb('+pixels[k]+','+pixels[k+1]+','+pixels[k+2]+')')
  }
  coin(b,136,32,7);coin(b,222,78,9);star(198,48,2)
}
function reef(b) {
  const {W,H,rect,rand,grad,line,arc,oval,glow,star,label}=b
  rect(0,0,W,H,grad(0,0,0,H,['#23dddb','#007eae','#094389','#081b54']))
  for(let i=0;i<14;i++){
    const x=rand(W+50)
    for(let j=0;j<92;j++)rect(x-j*.47,j,4+rand(2)+j/13,1,'rgba(123,255,249,'+(92-j)*.0015+')')
  }
  for(let i=0;i<72;i++)rect(rand(W),rand(10),2+rand(14),1,'#7effec80')
  for(let i=0;i<23;i++){
    const x=rand(W),y=rand(79)+6,r=1+rand(3)
    arc(x,y,r,r,'#6cffffa8')
    rect(x-1,y-r,2,1,'#dbfff3')
  }
  for(let x=0;x<W;x+=4)oval(x,97,8,10+rand(24),'#0b3772')
  rect(0,86,W,22,grad(0,86,0,108,['#00b09d','#026387','#12346b']))
  for(let i=0;i<90;i++)rect(rand(W),86+rand(20),rand(6),1,'#97ffe677')
  function coral(x,y,col,n=1){
    for(let i=0;i<6;i++){
      let u=x,v=y
      for(let j=0;j<4;j++){
        const dx=rand(9)-4+(i-3)*2,dy=-rand(7)-3
        line(u,v,u+dx,v+dy,col,n+1)
        u+=dx;v+=dy
      }
    }
  }
  coral(8,98,'#16b6ab',3);coral(255,92,'#12b89b',2);coral(234,96,'#ff6975',2)
  for(const [x,y] of [[123,22],[137,15],[226,33],[40,19],[64,84]]) {
    oval(x,y,5,3,'#ffad29');rect(x-1,y-3,2,7,'#fff4c5');rect(x-3,y-1,1,1,'#10254c')
    for(let j=0;j<4;j++)rect(x+4+j,y-j,1,2*j+1,'#ff853b')
  }
  glow(181,55,54,'#afff55aa')
  oval(182,91,49,6,'#022b57')
  // Raised lid with brass edging and rivets.
  const wood='#802f26',dark='#321939',gold='#ffc13c',light='#fff587'
  rect(143,35,77,28,dark);rect(146,30,71,6,dark);rect(151,27,61,5,dark)
  rect(145,36,73,24,gold);rect(148,32,67,5,gold);rect(151,29,61,4,light)
  rect(150,37,63,21,wood);rect(153,34,57,23,wood)
  for(let j=0;j<4;j++){rect(151,38+5*j,61,4,'#4e1e2c');rect(150,38+5*j,1,2,light)}
  for(let i=0;i<52;i++){
    const x=147+rand(69),y=59+rand(6)-Math.floor(Math.sin((x-147)/68*Math.PI)*rand(19))
    oval(x,y,4,2,'#ce5b11');oval(x,y-1,4,2,gold);rect(x-3,y-2,5,1,light)
  }
  coin(b,163,50,7);coin(b,197,48,6)
  function gem(x,y,col,hi){
    for(let j=0;j<13;j++){
      const w=j<4?j+5:12-j
      rect(x-w,y+j,2*w+1,1,col);rect(x-w,y+j,w,1,hi)
    }
    rect(x-4,y+1,6,2,'#fff')
  }
  gem(181,39,'#17b5fa','#99ffff');gem(207,51,'#eb257b','#ff7cb1')
  rect(143,60,77,31,dark);rect(145,62,73,27,wood)
  for(let i=0;i<4;i++){rect(146,64+6*i,71,4,'#c15924');rect(147,64+6*i,70,1,'#fa862d')}
  for(const y of [61,84]){
    rect(144,y,75,6,'#a44419');rect(144,y,75,4,gold);rect(144,y,75,1,light)
  }
  for(const x of [149,206]){
    rect(x,61,8,28,'#ad4a14');rect(x,61,6,26,gold);rect(x,61,2,26,light)
    for(let j=0;j<3;j++)rect(x+2,65+j*9,2,2,'#933513')
  }
  rect(173,62,17,16,dark);rect(174,62,15,14,gold);rect(175,62,13,2,light)
  oval(181,68,2,2,dark);rect(180,69,3,5,dark)
  for(let i=0;i<26;i++){
    const x=(i%2?128:204)+rand(25),y=86+rand(11)
    oval(x,y,4,2,'#b15619');oval(x,y-2,4,2,gold);rect(x-3,y-3,5,1,light)
  }
  coin(b,132,80,7);coin(b,218,86,7);coin(b,176,18,7)
  coral(14,112,'#ed4387',3);coral(246,114,'#fe9262',3);coral(97,119,'#17bdac',3)
  for(const [x,y,s] of [[146,37,3],[211,23,2],[175,54,4],[195,40,3],[151,66,2],[120,61,2],[224,46,2],[188,13,2]])star(x,y,s)
  rect(0,0,137,H,grad(0,0,137,0,['#09175277','#0c185044','#0a285200']))
}
export function draw(canvas) {
  const type=canvas.dataset.art
  const b=brush(canvas)
  if(type==='park')return park(b)
  if(type==='logo') {
    b.label('MEDAL',0,0,2,'#ffffff','#e5e6fe')
    b.label('PARK',64,0,2,'#ffdc54','#ffaf19')
    return
  }
  if(type==='coin')return coin(b,13,12,11)
  if(type==='rocket') cosmos(b)
  else reef(b)
  const top=type==='rocket'?'STAR':'AQUA', bottom=type==='rocket'?'ROCKET':'TREASURE'
  const accent=type==='rocket'?'#fac2ff':'#8fffee'
  b.label(top,18,22,4,'#fffef0',accent,3,.85)
  b.label(bottom,16,55,type==='rocket'?3:2.5,'#fff992','#ff9d23',3,.7)
}
