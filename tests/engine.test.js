import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {AssetStore,ResourceScope,validateScene,validatePatch,SeleneEngine} from '../src/index.js';

const globals={console:{warn(){},log(){}},setTimeout,clearTimeout};
vm.createContext(globals);vm.runInContext(readFileSync(new URL('../examples/vendor/three.min.js',import.meta.url),'utf8'),globals);
const T=globals.THREE;
const definition=(scene='a')=>({version:1,scene,style:'natural',camera:'isometric',objects:[{id:'tree_1',type:'box',position:[0,0,0]}]});
const delay=()=>new Promise(r=>setImmediate(r));

test('SSF normalizes, rejects unknown fields/duplicate ids/unsafe transforms and retains old state',()=>{
  const state=validateScene(definition());
  assert.equal(state.environment.time,'15:30');
  assert.throws(()=>validateScene({...definition(),url:'https://example.com'}));
  assert.throws(()=>validateScene({...definition(),objects:[...definition().objects,...definition().objects]}));
  assert.throws(()=>validateScene({...definition(),objects:[{...definition().objects[0],position:[1,2,Infinity]}]}));
  assert.throws(()=>validateScene({...definition(),objects:[{...definition().objects[0],scale:[1,0,1]}]}));
  assert.throws(()=>validateScene(JSON.parse('{"version":1,"scene":"a","style":"natural","camera":"orbit","objects":[],"__proto__":{}}')));
  assert.throws(()=>validatePatch(state,{objects:[{id:'not_registered',position:[1,2,3]}]}));
  assert.throws(()=>validatePatch(state,{environment:{time:'25:11'}}));
  assert.throws(()=>validatePatch(state,{objects:[{id:'tree_1',type:'script'}]}));
  const next=validatePatch(state,{environment:{time:'18:30'},objects:[{id:'tree_1',position:[1,2,3]}]});
  assert.equal(next.environment.time,'18:30');assert.deepEqual(next.objects[0].position,[1,2,3]);assert.deepEqual(state.objects[0].position,[0,0,0]);
});
test('asset scopes deduplicate concurrent loads and release only after final reference',async()=>{
  const store=new AssetStore(),a=new ResourceScope(store),b=new ResourceScope(store);
  let loads=0,disposals=0;const load=async()=>{loads++;return {dispose(){disposals++;}};};
  const refs=await Promise.all([a.asset('x',load),a.asset('x',load),b.asset('x',load)]);
  assert.equal(loads,1);assert.equal(refs[0],refs[2]);
  a.dispose();await delay();assert.equal(disposals,0);
  b.dispose();await delay();assert.equal(disposals,1);assert.equal(store.size,0);
});
test('pending asset releases after late resolution; failed loads can retry',async()=>{
  const store=new AssetStore(),a=new ResourceScope(store);let resolve,disposals=0;
  const pending=a.asset('x',()=>new Promise(r=>{resolve=r;}));
  const rejection=assert.rejects(pending,/Scope closed/);await delay();a.dispose();
  resolve({dispose(){disposals++;}});await rejection;await delay();
  assert.equal(disposals,1);assert.equal(store.size,0);
  const b=new ResourceScope(store);
  await assert.rejects(b.asset('bad',()=>{throw new Error('failed');}),/failed/);
  assert.equal(store.size,0);await b.asset('bad',()=>({dispose(){disposals++;}}));b.dispose();await delay();assert.equal(disposals,2);
});

class Canvas extends EventTarget {
  style={};removed=false;
  remove(){this.removed=true;}
  getBoundingClientRect(){return {left:0,top:0,width:600,height:500};}
}
function harness(){
  globalThis.document=new EventTarget();document.hidden=false;
  const frames=new Map();let id=0;
  globalThis.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
  globalThis.cancelAnimationFrame=id=>frames.delete(id);
  let observeResize;globalThis.ResizeObserver=class {constructor(fn){observeResize=fn;} observe(){} disconnect(){this.disconnected=true;}};
  const canvas=new Canvas(),renderer={domElement:canvas,renders:0,disposed:0,bufferResizes:0,setDrawingBufferSize(){this.bufferResizes++;},setSize(){throw new Error('unexpected redundant resize');},setPixelRatio(){throw new Error('unexpected redundant DPR change');},render(){this.renders++;},clear(){},dispose(){this.disposed++;}};
  const container={clientWidth:600,clientHeight:500,append(){}};
  const engine=new SeleneEngine({container,THREE:T,createRenderer:()=>renderer});
  let disposalCount=0;
  engine.registerType('box',ctx=>{const geo=ctx.scope.own(new T.BoxGeometry());const mat=ctx.scope.own(new T.MeshBasicMaterial());geo.addEventListener('dispose',()=>disposalCount++);return new T.Mesh(geo,mat);});
  let time=100;const flush=()=>{time+=34;const list=[...frames.values()];frames.clear();for(const fn of list)fn(time);};
  return {engine,renderer,canvas,frames,flush,container,resize:()=>observeResize(),get disposedGeos(){return disposalCount;}};
}
test('engine renders static scenes on demand, pauses, switches and disposes exactly once',async()=>{
  const h=harness(),e=h.engine;
  e.registerScene('a',definition()).registerScene('b',definition('b'));
  await e.loadScene('a');h.flush();assert.equal(h.renderer.renders,1);assert.equal(h.frames.size,0);
  e.setTime('19:15');assert.equal(e.serialize().environment.time,'19:15');h.flush();assert.equal(h.renderer.renders,2);
  assert.throws(()=>e.applyPatch({objects:[{id:'bogus',position:[1,1,1]}]}));assert.equal(e.serialize().scene,'a');
  e.pause();e.rotate(.3);assert.equal(h.frames.size,0);e.resume();h.flush();assert.equal(h.renderer.renders,3);
  document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));e.rotate(.2);assert.equal(h.frames.size,0);
  document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));h.flush();
  h.canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));assert.equal(e.diagnostics.contextLost,true);e.rotate(.3);assert.equal(h.frames.size,0);
  h.canvas.dispatchEvent(new Event('webglcontextrestored'));h.flush();assert.equal(e.diagnostics.contextLost,false);
  await e.loadScene('b');assert.equal(e.sceneId,'b');assert.equal(h.disposedGeos,1);
  e.dispose();e.dispose();assert.equal(h.renderer.disposed,1);assert.equal(h.disposedGeos,2);assert.equal(h.frames.size,0);assert.equal(h.canvas.removed,true);
  assert.throws(()=>e.setTime('10:00'),/disposed/);
});
test('failed or superseded scene loading does not replace active scene',async()=>{
  const h=harness(),e=h.engine;await e.loadScene(definition());
  e.registerType('fail',()=>{throw new Error('factory failure');});
  const broken=definition('b');broken.objects[0].type='fail';
  await assert.rejects(e.loadScene(broken),/factory failure/);assert.equal(e.sceneId,'a');
  let finish;let slow=definition('slow');slow.objects[0].type='slow';
  e.registerType('slow',()=>new Promise(r=>{finish=r;}));
  const pending=e.loadScene(slow);const rejected=assert.rejects(pending,{name:'AbortError'});await delay();
  await e.loadScene(definition('b'));finish(new T.Group());await rejected;assert.equal(e.sceneId,'b');e.dispose();
});
test('raycast selection resolves registered object; camera input does not mutate saved scene',async()=>{
  const h=harness(),e=h.engine;let selected;
  await e.loadScene(definition());h.flush();
  const unsubscribe=e.on('select',({id})=>selected=id);
  assert.equal(e.pick(300,250),'tree_1');assert.equal(selected,'tree_1');
  const before=e.serialize();e.rotate(.2,.1);e.zoom(.9);h.flush();assert.deepEqual(e.serialize(),before);
  unsubscribe();e.dispose();
});
test('animation loop is opt-in per scene and hidden/paused stops it',async()=>{
  const h=harness(),e=h.engine;let ticks=0;
  e.registerType('animated',ctx=>{ctx.animate(()=>ticks++);return new T.Group();});
  const scene=definition();scene.objects[0].type='animated';
  await e.loadScene(scene);h.flush();h.flush();assert.equal(ticks,2);assert.equal(h.frames.size,1);
  e.setAnimation(false);h.flush();assert.equal(ticks,2);assert.equal(h.frames.size,0);
  e.setAnimation(true);h.flush();e.pause();assert.equal(h.frames.size,0);
  e.resume();h.flush();assert.equal(h.frames.size,1);
  e.dispose();assert.equal(h.frames.size,0);
});

test('identical resize notifications do not render or reallocate canvas buffers',async()=>{
  const h=harness(),e=h.engine;
  assert.equal(h.renderer.bufferResizes,1);await e.loadScene(definition());h.flush();
  for(let i=0;i<8;i++)h.resize();
  assert.equal(h.frames.size,0);assert.equal(h.renderer.bufferResizes,1);
  h.container.clientWidth=500;h.resize();h.resize();assert.equal(h.renderer.bufferResizes,2);
  h.flush();assert.equal(h.renderer.renders,2);e.dispose();
});
