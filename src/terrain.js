// Deterministic world-space height field. Adjacent chunks share heights, UVs and
// normals when they use the same field and grid spacing, regardless of load order.
const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
export const smoothstep = (a,b,v) => { const t=clamp((v-a)/(b-a)); return t*t*(3-2*t); };
function hash(x,z,seed) {
  let h=Math.imul(x,374761393)^Math.imul(z,668265263)^Math.imul(seed,1442695041);
  h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;
}
function noise(x,z,seed) {
  const i=Math.floor(x),j=Math.floor(z),u=smoothstep(0,1,x-i),v=smoothstep(0,1,z-j);
  const a=hash(i,j,seed),b=hash(i+1,j,seed),c=hash(i,j+1,seed),d=hash(i+1,j+1,seed);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
export function createHeightField({seed=1,amplitude=1.5,frequency=.08,flatten=[]}={}) {
  if(!Number.isInteger(seed)||!Number.isFinite(amplitude)||amplitude<0||!Number.isFinite(frequency)||frequency<=0)throw new TypeError('Invalid terrain parameters');
  const flats=flatten.map(({center,radius,height=0,feather=.5})=>{
    if(!Array.isArray(center)||center.length!==2||!center.every(Number.isFinite)||!Array.isArray(radius)||radius.length!==2||!radius.every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(height)||!Number.isFinite(feather)||feather<=0)throw new TypeError('Invalid flatten region');
    return {center:[...center],radius:[...radius],height,feather};
  });
  return (x,z)=>{
    let y=0,f=frequency,a=amplitude;
    for(let i=0;i<4;i++,f*=2.03,a*=.42)y+=(noise(x*f,z*f,seed+i*73)-.5)*a;
    for(const r of flats){const d=Math.hypot((x-r.center[0])/r.radius[0],(z-r.center[1])/r.radius[1]);const w=1-smoothstep(1,1+r.feather,d);y+=(r.height-y)*w;}
    return y;
  };
}
// Build geometry in local coordinates, sample attributes in absolute coordinates.
// All chunks use the same positive step and derivative distance for exact seams.
export function createTerrainGeometry(T,{origin=[0,0],cells=[32,32],step=1,heightAt,paintAt=()=>0,tintAt=()=>[1,1,1],tileSize=6,normalStep=.08}={}) {
  if(!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||!Array.isArray(cells)||cells.length!==2||!cells.every(n=>Number.isInteger(n)&&n>0&&n<=192)||!Number.isFinite(step)||step<=0||!Number.isFinite(tileSize)||tileSize<=0||!Number.isFinite(normalStep)||normalStep<=0||typeof heightAt!=='function')throw new TypeError('Invalid terrain chunk');
  const [nx,nz]=cells, [ox,oz]=origin,n=(nx+1)*(nz+1),p=new Float32Array(n*3),norm=new Float32Array(n*3),rgb=new Float32Array(n*3),uv=new Float32Array(n*2),mix=new Float32Array(n),indices=new (n>65535?Uint32Array:Uint16Array)(nx*nz*6);
  const normal=new T.Vector3();let idx=0;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const k=j*(nx+1)+i,x=ox+i*step,z=oz+j*step,y=heightAt(x,z);
    const dx=(heightAt(x+normalStep,z)-heightAt(x-normalStep,z))/(2*normalStep),dz=(heightAt(x,z+normalStep)-heightAt(x,z-normalStep))/(2*normalStep);
    const color=tintAt(x,z),paint=paintAt(x,z);
    if(![y,dx,dz,paint].every(Number.isFinite)||!Array.isArray(color)||color.length!==3||!color.every(Number.isFinite))throw new TypeError('Terrain sampler returned invalid data');
    p.set([i*step,y,j*step],k*3);normal.set(-dx,1,-dz).normalize();norm.set([normal.x,normal.y,normal.z],k*3);
    uv.set([x/tileSize,z/tileSize],k*2);rgb.set(color.map(c=>clamp(c,0,1)),k*3);mix[k]=clamp(paint);
    if(i<nx&&j<nz){const a=k,b=k+1,c=k+nx+1,d=c+1;indices.set([a,c,b,b,c,d],idx);idx+=6;}
  }
  const g=new T.BufferGeometry();
  for(const [name,array,size] of [['position',p,3],['normal',norm,3],['uv',uv,2],['color',rgb,3],['paintMix',mix,1]])g.setAttribute(name,new T.BufferAttribute(array,size));
  g.setIndex(new T.BufferAttribute(indices,1));g.computeBoundingSphere();g.computeBoundingBox();return g;
}
export function createTerrainChunk(ctx,options,material) {
  const g=ctx.scope.own(createTerrainGeometry(ctx.THREE,options)),mesh=new ctx.THREE.Mesh(g,material);
  mesh.position.set(options.origin?.[0]??0,0,options.origin?.[1]??0);
  mesh.userData.selectable=false;return mesh;
}
// Organic continuous patch for beds, puddles and worn paths; perimeter follows
// sampled ground, never a rigid floating square. Radius is in world units.
export function createOrganicPatch(T,{radius=[1,1],segments=32,rings=5,seed=1,heightAt=()=>0,uvScale=1}={}) {
  if(!Array.isArray(radius)||radius.length!==2||!radius.every(n=>Number.isFinite(n)&&n>0)||!Number.isInteger(segments)||segments<8||segments>128||!Number.isInteger(rings)||rings<1||rings>16||!Number.isFinite(uvScale)||uvScale<=0)throw new TypeError('Invalid patch');
  const p=[],uv=[],indices=[];let add=(x,z)=>{const h=heightAt(x,z);if(!Number.isFinite(h))throw new TypeError('Invalid patch height');p.push(x,h,z);uv.push(x/uvScale+.5,z/uvScale+.5);};
  add(0,0);
  for(let r=1;r<=rings;r++)for(let i=0;i<segments;i++){
    const a=i/segments*Math.PI*2,k=r/rings,w=1+.07*Math.sin(a*3+seed)+.045*Math.cos(a*5-seed*.7);
    add(Math.cos(a)*radius[0]*k*w,Math.sin(a)*radius[1]*k*w);
  }
  for(let i=0;i<segments;i++)indices.push(0,1+(i+1)%segments,1+i);
  for(let r=1;r<rings;r++)for(let i=0;i<segments;i++){
    const a=1+(r-1)*segments+i,b=1+(r-1)*segments+(i+1)%segments,c=a+segments,d=b+segments;
    indices.push(a,b,c,b,d,c);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
