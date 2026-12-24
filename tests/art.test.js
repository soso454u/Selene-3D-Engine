import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AssetStore,ResourceScope,qualityProfile} from '../src/index.js';
import {artPresets,loadArt} from '../examples/art.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function setup(t,decode=async()=>{}){
  const requests=[],disposed=[],store=new AssetStore();
  const original=globalThis.Image;
  globalThis.Image=class {
    decode(){requests.push(this.src);return decode(this.src);}
  };
  t.after(()=>{if(original)globalThis.Image=original;else delete globalThis.Image;});
  const THREE={SRGBColorSpace:'srgb',MirroredRepeatWrapping:'mirror',Texture:class {
    constructor(image){this.image=image;}
    repeat={set:(x,y)=>{this.scale=[x,y];}};
    dispose(){disposed.push(this.image.src);}
  }};
  const context=(mode='auto',mobile=false)=>({THREE,scope:new ResourceScope(store),profile:qualityProfile(mode,mobile)});
  return {requests,disposed,store,context};
}

test('every quality loads only its prepared WebP variants, with mirrored ground and shared UV scale',async t=>{
  const {context,requests}=setup(t);
  for(const [mode,mobile,size] of [['low',false,256],['auto',true,256],['auto',false,384],['high',true,512]]){
    const ctx=context(mode,mobile);
    const art=await loadArt(ctx,Object.keys(artPresets));
    for(const name of ['turf','path','soil','water']){
      const map=art[name];
      assert.ok(map.image.src.endsWith('/ready/'+name+'-'+size+'.webp'));
      assert.equal(map.wrapS,'mirror');assert.equal(map.wrapT,'mirror');
      assert.deepEqual(map.scale,[2,2]);assert.equal(map.colorSpace,'srgb');
      assert.equal(map.anisotropy,mobile?2:4);
    }
    assert.equal(art.shrub.wrapS,undefined);
    assert.equal(requests.length,18);
    for(const url of requests.splice(0)){
      const file=readFileSync(new URL(url));
      assert.equal(file.toString('ascii',8,12),'WEBP');
    }
    ctx.scope.dispose();
    await tick();
  }
});

test('scenes share a single shrub until the last reference is released',async t=>{
  const {context,requests,disposed,store}=setup(t);
  const farm=context(),room=context();
  const [a,b]=await Promise.all([loadArt(farm,['shrub','soil']),loadArt(room,['shrub'])]);
  assert.equal(a.shrub,b.shrub);
  assert.equal(requests.length,2);
  farm.scope.dispose();await tick();
  assert.deepEqual(disposed,[a.soil.image.src]);assert.equal(store.size,1);
  room.scope.dispose();await tick();
  assert.equal(disposed[1],b.shrub.image.src);assert.equal(store.size,0);
});

test('failed WebP decodes retry and a late sibling is disposed after scene cancellation',async t=>{
  let retry=false,finish;
  const {context,disposed,store}=setup(t,async url=>{
    if(url.includes('/oak-'))await new Promise(resolve=>{finish=resolve;});
    else if(!retry)throw new Error('decode failed');
  });
  const a=context();
  await assert.rejects(loadArt(a,['oak','hen']),/Cannot decode .*hen-/);
  a.scope.dispose();finish();await tick();
  assert.equal(disposed.length,1);assert.equal(store.size,0);
  retry=true;
  const b=context();
  await loadArt(b,['hen']);
  b.scope.dispose();await tick();
  assert.equal(disposed.length,2);assert.equal(store.size,0);
});
