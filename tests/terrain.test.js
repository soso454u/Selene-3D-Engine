import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createHeightField,createTerrainGeometry,createOrganicPatch,createWatercolorMaterial,createVegetationBatch,qualityProfile,AdaptiveResolution,AssetStore,ResourceScope} from '../src/index.js';
const globals={console:{warn(){},log(){}},setTimeout,clearTimeout};
vm.createContext(globals);vm.runInContext(readFileSync(new URL('../examples/vendor/three.min.js',import.meta.url),'utf8'),globals);
const T=globals.THREE;
test('deterministic height fields and exact shared chunk boundary vertices, normals, colors and UVs',()=>{
  const heightAt=createHeightField({seed:42,flatten:[{center:[2,2],radius:[1,1],height:.3}]});
  assert.equal(heightAt(2,2),.3);assert.equal(heightAt(-10,5),createHeightField({seed:42,flatten:[{center:[2,2],radius:[1,1],height:.3}]})(-10,5));
  const opts={cells:[8,8],step:.5,heightAt,paintAt:(x,z)=>Math.sin(x+z)*.5+.5,tintAt:(x,z)=>[.8,.8+Math.cos(z)*.1,.9]};
  const a=createTerrainGeometry(T,{...opts,origin:[-4,0]}),b=createTerrainGeometry(T,{...opts,origin:[0,0]});
  for(let j=0;j<=8;j++){
    const ia=j*9+8,ib=j*9;
    for(const name of ['normal','uv','color','paintMix']){
      const aa=a.attributes[name],bb=b.attributes[name];
      assert.deepEqual(Array.from(aa.array.slice(ia*aa.itemSize,(ia+1)*aa.itemSize)),Array.from(bb.array.slice(ib*bb.itemSize,(ib+1)*bb.itemSize)));
    }
    assert.equal(a.attributes.position.getY(ia),b.attributes.position.getY(ib));
    assert.equal(a.attributes.position.getX(ia)-4,b.attributes.position.getX(ib));
  }
  assert.ok(a.attributes.normal.getY(0)>0);
  assert.throws(()=>createTerrainGeometry(T,{heightAt:()=>Infinity}));
  a.dispose();b.dispose();
});
test('organic patch has upward-facing normals and follows ground sampler',()=>{
  const mesh=createOrganicPatch(T,{radius:[2,1],heightAt:(x,z)=>x*.1+z*.05});
  const p=mesh.attributes.position,n=mesh.attributes.normal;
  for(let i=0;i<p.count;i++){
    assert.ok(Math.abs(p.getY(i)-(p.getX(i)*.1+p.getZ(i)*.05))<1e-6);
    assert.ok(n.getY(i)>.9);
  }
  mesh.dispose();
});
test('watercolor shader integrates Three.js r160 shader chunks; material and batch disposal scoped',()=>{
  const scope=new ResourceScope(new AssetStore()),ctx={THREE:T,scope},map=new T.Texture(),path=new T.Texture();
  const mat=createWatercolorMaterial(ctx,{map,pathMap:path,vertexColors:true});
  const shader={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
  mat.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/attribute float paintMix/);assert.match(shader.fragmentShader,/texture2D\(selenePathMap, vMapUv\)/);assert.equal(shader.uniforms.selenePathMap.value,path);
  assert.notEqual(mat.customProgramCacheKey(),createWatercolorMaterial(ctx,{map}).customProgramCacheKey());
  const plants=Array.from({length:120},(_,i)=>({position:[i,0,0],height:.5,angle:.3}));
  const batch=createVegetationBatch(ctx,{map,ratio:.8,plants});
  assert.equal(batch.count,120);assert.equal(batch.geometry.index.count,12);
  let disposed=0;batch.geometry.addEventListener('dispose',()=>disposed++);batch.material.addEventListener('dispose',()=>disposed++);batch.addEventListener('dispose',()=>disposed++);
  scope.dispose();scope.dispose();assert.equal(disposed,3);map.dispose();path.dispose();
});
test('mobile profile limits pixels, atlas dimensions and density; sustained frames downscale but idle does not',()=>{
  const p=qualityProfile('auto',true),desktop=qualityProfile('auto',false),r=new AdaptiveResolution(p);
  assert.ok(p.textureSize<desktop.textureSize);assert.ok(p.vegetationDensity<desktop.vegetationDensity);assert.equal(p.animationFPS,30);
  const original=r.ratio(390,844,3);assert.ok(original<=1.35);const big=r.ratio(1920,1080,3);assert.ok(big*big*1920*1080<=p.maxPixels+1);
  let t=100;for(let i=0;i<20;i++){r.observe(t,1);t+=1000;}
  assert.equal(r.scale,1);
  r.resetTiming();for(let i=0;i<10;i++){r.observe(t,34);t+=60;}
  assert.ok(r.scale<1);assert.ok(r.ratio(390,844,3)<original);
  const reduced=r.scale;r.resetTiming();for(let i=0;i<100;i++){r.observe(t,2);t+=1000/30;}
  assert.ok(r.scale>reduced);
  const fixed=new AdaptiveResolution(qualityProfile('high',true));for(let i=0;i<30;i++)fixed.observe(i*100,75);assert.equal(fixed.scale,1);
});
