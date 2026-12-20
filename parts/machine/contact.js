// Collision skin cut from one high-detail outer module. Every copy of it moves
// as a rigid body. The display LOD is never consulted by the solver.
globalThis.PrismContact=(()=>{
  'use strict'
  const {max,min,abs,hypot}=Math
  function triangle(a,b,c){
    const edges=[]
    let p=a
    for(const q of [b,c,a]){
      const x=q[0]-p[0],y=q[1]-p[1],z=q[2]-p[2],d=x*x+y*y+z*z
      if(d<1e-14)return null
      edges.push({x,y,z,inv:1/d,a:p[0],b:p[1],c:p[2]})
      p=q
    }
    const [u,v]=edges
    let nx=u.y*v.z-u.z*v.y,ny=u.z*v.x-u.x*v.z,nz=u.x*v.y-u.y*v.x
    const d=hypot(nx,ny,nz)
    if(d<1e-8)return null
    nx/=d;ny/=d;nz/=d
    for(const e of edges){
      e.i=ny*e.z-nz*e.y
      e.j=nz*e.x-nx*e.z
      e.k=nx*e.y-ny*e.x
    }
    const lo=a.map((t,i)=>min(t,b[i],c[i])),hi=a.map((t,i)=>max(t,b[i],c[i]))
    return {nx,ny,nz,edges,lo,hi}
  }
  function tree(list){
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
    for(const t of list)for(let i=0;i<3;i++){
      lo[i]=min(lo[i],t.lo[i])
      hi[i]=max(hi[i],t.hi[i])
    }
    const size=hi.map((x,i)=>x-lo[i])
    const node={x:lo[0],X:hi[0],y:lo[1],Y:hi[1],z:lo[2],Z:hi[2]}
    if(list.length<=6)return {...node,list}
    const axis=size.indexOf(max(...size)),mid=list.length>>1
    list.sort((a,b)=>a.lo[axis]+a.hi[axis]-b.lo[axis]-b.hi[axis])
    return {...node,left:tree(list.slice(0,mid)),right:tree(list.slice(mid))}
  }
  function lower(node,x,y,z){
    const a=max(node.x-x,0,x-node.X),b=max(node.y-y,0,y-node.Y),c=max(node.z-z,0,z-node.Z)
    return a*a+b*b+c*c
  }
  // Orthogonal projection within a face, otherwise test the clamped edge
  // projections. Distances and normals are in the module's local frame.
  function closest(t,x,y,z,q){
    const {nx,ny,nz,edges}=t
    const d=nx*(x-edges[0].a)+ny*(y-edges[0].b)+nz*(z-edges[0].c)
    if(d*d>=q.d2)return
    let inside=true
    for(let i=0;i<3;i++){
      const e=edges[i]
      if(e.i*(x-e.a)+e.j*(y-e.b)+e.k*(z-e.c)<0){inside=false;break}
    }
    if(inside){
      q.collar=t.collar;q.d2=d*d
      q.x=d*nx;q.y=d*ny;q.z=d*nz
      return
    }
    for(let i=0;i<3;i++){
      const e=edges[i],a=x-e.a,b=y-e.b,c=z-e.c
      const f=max(0,min(1,(a*e.x+b*e.y+c*e.z)*e.inv))
      const u=a-f*e.x,v=b-f*e.y,w=c-f*e.z,dist=u*u+v*v+w*w
      if(dist<q.d2){q.collar=t.collar;q.d2=dist;q.x=u;q.y=v;q.z=w}
    }
  }
  function visit(node,x,y,z,q){
    if(node.list){
      for(const t of node.list)closest(t,x,y,z,q)
      return
    }
    let a=node.left,b=node.right
    let da=lower(a,x,y,z),db=lower(b,x,y,z)
    if(db<da){const n=a;a=b;b=n;const d=da;da=db;db=d}
    if(da<q.d2)visit(a,x,y,z,q)
    if(db<q.d2)visit(b,x,y,z,q)
  }
  function surface(mesh){
    const {vertices:v,indices}=mesh
    const {start,count}=mesh.groups.pockets
    const list=[]
    const point=i=>[v[i],v[i+1],v[i+2]]
    // One moulding centred on +Y. Omit backing, screws and cosmetic floor.
    for(let i=start;i<start+count;i+=3){
      const j=indices[i]*11,k=indices[i+1]*11,l=indices[i+2]*11
      const collar=v[j+9]===12
      if(!collar&&v[j+9]!==0)continue
      const cx=v[j]+v[k]+v[l],cy=v[j+1]+v[k+1]+v[l+1]
      if(cy<=0||abs(cx)>cy*Math.tan(Math.PI/24)+1e-5)continue
      const t=triangle(point(j),point(k),point(l))
      if(t){t.collar=collar;list.push(t)}
    }
    if(!list.length)throw Error('Missing pocket geometry')
    const root=tree(list)
    const nearest=(x,y,z,r,q={})=>{
      q.d2=r*r
      if(lower(root,x,y,z)<q.d2)visit(root,x,y,z,q)
      return q.d2<r*r?q:null
    }
    return {nearest,triangles:list.length,top:root.Z}
  }
  return Object.freeze({surface})
})()
