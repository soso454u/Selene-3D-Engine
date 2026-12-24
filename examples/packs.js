import {naturalLighting,createHeightField,createTerrainChunk,createOrganicPatch,createWatercolorMaterial,createVegetationBatch,smoothstep} from '../src/index.js';
import {FarmArt} from './art.js';

async function art(ctx,sets=['botanical','crops','surface','building']){
  const parts=await Promise.all(sets.map(name=>ctx.scope.asset(
    'selene.watercolor.v2.'+name+'.'+ctx.profile.textureSize+'.'+ctx.profile.mobile,
    ()=>FarmArt.load(ctx.THREE,ctx.profile,[name]),
    a=>{for(const group of Object.values(a))for(const entry of Object.values(group))entry.texture.dispose();}
  )));
  const merged={sprites:{},surfaces:{},buildings:{}};
  for(const part of parts)for(const key of Object.keys(merged))Object.assign(merged[key],part[key]);
  return merged;
}
function mesh(ctx,geo,color,position,scale=[1,1,1],extra={}){
  const T=ctx.THREE;
  const mat=createWatercolorMaterial(ctx,{color,...extra});
  const obj=new T.Mesh(ctx.scope.own(geo),mat);obj.position.set(...position);obj.scale.set(...scale);return obj;
}
function box(ctx,color,p,size,extra){return mesh(ctx,new ctx.THREE.BoxGeometry(1,1,1),color,p,size,extra);}
function sprite(ctx,entry,height){
  const T=ctx.THREE;
  const material=ctx.scope.own(new T.SpriteMaterial({map:entry.texture,transparent:true,alphaTest:.03,depthWrite:false}));
  const s=new T.Sprite(material);s.scale.set(height*entry.ratio,height,1);s.center.set(.5,0);return s;
}
// Same world-space sampler for the terrain and grounded farm objects.
const farmHeight=createHeightField({seed:3721,amplitude:2.2,frequency:.09,flatten:[
  {center:[-4,-2],radius:[2.8,2.4],height:.08,feather:.6},
  {center:[-1.3,4.3],radius:[4.1,2.8],height:.09,feather:.42},
  {center:[4,2],radius:[2.6,2.0],height:-.16,feather:.4}
]});
function pathAt(x,z){
  const mainX=-.7+.72*Math.sin(z*.29)-.2*Math.sin(z*.91);
  const edge=.72+.12*Math.sin(z*.85);
  const main=(1-smoothstep(edge,edge+.6,Math.abs(x-mainX)))*(1-smoothstep(8,12,Math.abs(z)));
  const branch=(1-smoothstep(.55,1,Math.abs(z-(-.35-.19*x+.27*Math.sin(x)))))*smoothstep(-5.7,-4.5,x)*(1-smoothstep(-.7,.7,x));
  return Math.max(main,branch);
}
function tintAt(x,z){
  const a=.5+.5*Math.sin(x*.33+Math.sin(z*.17)*1.6)*Math.cos(z*.41);
  return [.83+.17*a,.88+.12*a,.76+.24*a];
}
const make=(id,type,position,scale)=>({id,type,position,...(scale?{scale}:{})});
const grounded=(id,type,x,z,scale)=>make(id,type,[x,farmHeight(x,z),z],scale);
export const farm={version:1,scene:'farm',style:'watercolor',camera:'isometric',
  environment:{time:'15:30',weather:'sunny',season:'spring'},objects:[
  make('meadow','meadow',[0,0,0]),grounded('house','cottage',-4,-2),grounded('pond','pond',4,2),
  grounded('oak','oak',4,-5),grounded('willow','willow',7,1),grounded('apple','apple',-7,2),grounded('oak2','oak',-5,-6,[.76,.76,.76]),
  grounded('oak3','oak',-10,-5,[.8,.8,.8]),grounded('willow2','willow',9,-6,[.8,.8,.8]),grounded('apple2','apple',-8,7,[.7,.7,.7]),
  ...Array.from({length:6},(_,i)=>grounded('bed_'+i,'bed',-4.0+(i%3)*2.25,3.2+Math.floor(i/3)*2.2)),
  grounded('hen','hen',-2.4,1.4),grounded('hen2','hen',1,-2)
]};
export const room={version:1,scene:'room',style:'natural',camera:'isometric',environment:{time:'18:00',weather:'cloudy',season:'spring'},objects:[
  make('room_shell','room_shell',[0,0,0]),make('sofa','sofa',[-2,0,-2]),make('table','table',[1,0,1]),
  make('plant','houseplant',[4.25,0,-3]),make('lamp','lamp',[-4.2,0,1.5])
]};

export function installPacks(engine){
  engine.registerStyle('watercolor', naturalLighting);
  for(const [type,height] of Object.entries({oak:5.1,apple:4.2,willow:5.6,flowers:.9,grass:.8,hen:.82}))
    engine.registerType(type,async ctx=>{const a=await art(ctx,[type==='hen'?'crops':'botanical']),g=new ctx.THREE.Group();g.add(sprite(ctx,a.sprites[type],height));return g;});
  engine.registerType('meadow',async ctx=>{
    const a=await art(ctx,['botanical','surface']),T=ctx.THREE,group=new T.Group(),cells=Math.round(16/ctx.profile.terrainStep),step=16/cells;
    const material=createWatercolorMaterial(ctx,{map:a.surfaces.grass.texture,pathMap:a.surfaces.path.texture,vertexColors:true});
    // Four adjoining chunks, using identical world-space sampling. More chunks
    // may be appended by the trusted scene pack without seams or new materials.
    for(let z=-1;z<=0;z++)for(let x=-1;x<=0;x++)group.add(createTerrainChunk(ctx,{origin:[x*16,z*16],cells:[cells,cells],step,heightAt:farmHeight,paintAt:pathAt,tintAt,tileSize:7},material));
    let seed=3721;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const plants={grass:[],flowers:[],shrub:[]};
    for(let i=0;i<Math.round(420*ctx.profile.vegetationDensity);i++){
      const x=(rand()-.5)*28,z=(rand()-.5)*26;
      // Keep walkways, home, cultivated plots and pond clear.
      if(pathAt(x,z)>.18||Math.hypot((x+4)/2.5,(z+2)/2.1)<1.2||Math.hypot((x+1.8)/4.4,(z-4.3)/2.7)<1.15||Math.hypot((x-4)/2.6,(z-2)/2.0)<1.2)continue;
      const r=rand(),type=r<.73?'grass':r<.94?'flowers':'shrub',height=type==='shrub'?.65+rand()*.55:.25+rand()*.5;
      plants[type].push({position:[x,farmHeight(x,z)-.025,z],height,angle:rand()*Math.PI});
    }
    for(const [type,list] of Object.entries(plants)){const a1=a.sprites[type];group.add(createVegetationBatch(ctx,{map:a1.texture,ratio:a1.ratio,plants:list}));}
    group.userData.selectable=false;return group;
  });
  engine.registerType('cottage',async ctx=>{
    const a=await art(ctx,['building']),T=ctx.THREE,g=new T.Group();
    g.add(box(ctx,0xfff5db,[0,1,0],[3,2,2.7],{map:a.buildings.plaster.texture}));
    // Gabled roof with two textured planes; separate chimney, doorway and window frames.
    for(const sign of [-1,1]){
      const o=box(ctx,0xf4c1a2,[0,2.45,sign*.72],[3.4,.16,1.82],{map:a.buildings.roof.texture});
      o.rotation.x=sign*.55;g.add(o);
    }
    const pediment=new T.Shape();pediment.moveTo(-1.5,0);pediment.lineTo(1.5,0);pediment.lineTo(0,1);pediment.closePath();
    // Roof ridge follows x-axis; use a triangular gable at each x end.
    for(const sign of [-1,1]){
      const geo=new T.ShapeGeometry(pediment);
      const o=mesh(ctx,geo,0xfff0d5,[sign*1.501,1.97,0],[.93,1,1],{map:a.buildings.plaster.texture,side:T.DoubleSide});o.rotation.y=Math.PI/2;g.add(o);
    }
    g.add(box(ctx,0xaa8067,[.85,2.9,-.4],[.34,1.25,.38],{map:a.buildings.stone.texture}));
    g.add(box(ctx,0x906c50,[0,.64,1.365],[.66,1.28,.08],{map:a.buildings.wood.texture}));
    for(const x of [-.95,.95]){
      g.add(box(ctx,0xb29265,[x,1.15,1.37],[.61,.7,.07]));
      g.add(box(ctx,0x6d8b8b,[x,1.15,1.42],[.48,.56,.035]));
      g.add(box(ctx,0xf3e2be,[x,1.15,1.45],[.045,.56,.025]));
    }
    return g;
  });
  engine.registerType('bed',async (ctx,def)=>{
    const a=await art(ctx,['crops','surface']),T=ctx.THREE,g=new T.Group(),[x,y,z]=def.position;
    const soil=createOrganicPatch(T,{radius:[1.04,.92],seed:x+z,segments:40,rings:5,uvScale:1.7,heightAt:(dx,dz)=>farmHeight(x+dx,z+dz)-y+.026+.07*Math.max(0,1-Math.hypot(dx/1.04,dz/.92))});
    g.add(mesh(ctx,soil,0xffffff,[0,0,0],[1,1,1],{map:a.surfaces.soil.texture}));
    for(let i=0;i<6;i++){const s=sprite(ctx,a.sprites[i%2?'cabbage':'carrot'],.48),dx=(i%3-1)*.5,dz=(Math.floor(i/3)-.5)*.65;s.position.set(dx,farmHeight(x+dx,z+dz)-y+.095,dz);g.add(s);}
    return g;
  });
  engine.registerType('pond',async (ctx,def)=>{
    const a=await art(ctx,['crops','surface']),T=ctx.THREE,g=new T.Group(),[x,y,z]=def.position;
    const edge=createOrganicPatch(T,{radius:[2.43,1.72],segments:64,rings:8,seed:3,uvScale:4,heightAt:(dx,dz)=>farmHeight(x+dx,z+dz)-y+.018});
    g.add(mesh(ctx,edge,0xc2ca9d,[0,0,0],[1,1,1],{map:a.surfaces.path.texture}));
    const water=createOrganicPatch(T,{radius:[2.19,1.5],segments:64,rings:4,seed:3,uvScale:4,heightAt:()=>.042});
    g.add(mesh(ctx,water,0xe7f6e7,[0,0,0],[1,1,1],{map:a.surfaces.water.texture,roughness:.74}));
    for(let i=0;i<5;i++){const s=sprite(ctx,a.sprites.lily,.43);s.position.set(Math.cos(i*2)*1.3,.065,Math.sin(i*2)*.93);g.add(s);}
    return g;
  });
  engine.registerType('room_shell',ctx=>{
    const T=ctx.THREE,g=new T.Group();g.add(box(ctx,0xc7a682,[0,-.14,0],[10,.28,9]));
    for(let i=0;i<10;i++)g.add(box(ctx,i%2?0xc2a17c:0xd6b895,[-4.5+i,.01,0],[.96,.035,8.9]));
    g.add(box(ctx,0xe5ded0,[0,1.8,-4.45],[10,3.6,.18]));
    g.add(box(ctx,0xe9ddc7,[-4.9,1.8,0],[.18,3.6,9]));
    g.add(box(ctx,0x8ca7a8,[2.55,2.15,-4.32],[2.25,1.65,.08]));
    for(const x of [1.42,2.55,3.68])g.add(box(ctx,0xf6f1e3,[x,2.15,-4.22],[.08,1.8,.09]));
    for(const y of [1.3,2.15,3])g.add(box(ctx,0xf6f1e3,[2.55,y,-4.22],[2.34,.08,.09]));
    g.userData.selectable=false;return g;
  });
  engine.registerType('sofa',ctx=>{
    const g=new ctx.THREE.Group();
    g.add(box(ctx,0x8aa393,[0,.38,0],[3.8,.55,1.55]),box(ctx,0x8aa393,[0,.93,-.61],[3.8,1.04,.32]));
    for(const x of [-1.68,1.68])g.add(box(ctx,0x9ab2a2,[x,.68,0],[.43,.78,1.55]));
    for(const x of [-1,0,1])g.add(box(ctx,0xb1c6ae,[x,.73,.12],[.92,.22,1.06]));
    return g;
  });
  engine.registerType('table',ctx=>{
    const g=new ctx.THREE.Group(),T=ctx.THREE;
    g.add(mesh(ctx,new T.CylinderGeometry(1.3,1.3,.16,48),0xad8159,[0,.75,0],[1,1,.68]));
    for(const x of [-.67,.67])for(const z of [-.44,.44])g.add(box(ctx,0x876243,[x,.35,z],[.13,.72,.13]));
    g.add(box(ctx,0xe7d4ae,[.25,.86,0],[.53,.1,.36]));return g;
  });
  engine.registerType('houseplant',async ctx=>{
    const T=ctx.THREE,g=new T.Group(),a=await art(ctx,['botanical']);
    g.add(mesh(ctx,new T.CylinderGeometry(.45,.32,.58,20),0xc78d71,[0,.29,0]));
    const s=sprite(ctx,a.sprites.shrub,1.55);s.position.y=.48;g.add(s);return g;
  });
  engine.registerType('lamp',ctx=>{
    const T=ctx.THREE,g=new T.Group();
    g.add(mesh(ctx,new T.CylinderGeometry(.34,.34,.1,24),0x947960,[0,.05,0]),
      mesh(ctx,new T.CylinderGeometry(.05,.05,1.55,12),0x947960,[0,.8,0]),
      mesh(ctx,new T.CylinderGeometry(.28,.52,.56,32),0xf4d3a0,[0,1.65,0]));
    return g;
  });
  engine.registerScene('farm',farm).registerScene('room',room);
  return engine;
}
