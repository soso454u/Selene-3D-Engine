import {AssetStore, ResourceScope} from './assets.js';
import {validateScene, validatePatch} from './format.js';
import {OrbitCamera} from './camera.js';
import {bindInteraction} from './interaction.js';
import {naturalLighting} from './environment.js';
import {qualityProfile,AdaptiveResolution} from './performance.js';
export {qualityProfile,AdaptiveResolution} from './performance.js';
export {createHeightField,createTerrainGeometry,createTerrainChunk,createOrganicPatch,smoothstep} from './terrain.js';
export {createWatercolorMaterial} from './watercolor.js';
export {createVegetationBatch} from './vegetation.js';
export {validateScene,validatePatch,AssetStore,ResourceScope,naturalLighting};

const abortError=()=>new DOMException('Scene load superseded or engine disposed','AbortError');
const copy=structuredClone;
export class SeleneEngine {
  #T; #renderer; #container; #orbit; #current=null; #pending=null;
  #scenes=new Map(); #factories=new Map(); #styles=new Map(); #assets=new AssetStore();
  #abort=new AbortController(); #resize; #unbind; #raf=0; #dirty=true; #paused=false;
  #lost=false; #disposed=false; #animate=true; #lastFrame=0; #lastDraw=0; #events=new Map(); #profile; #resolution; #ratio=0; #size=[0,0];
  constructor({container,THREE,quality='auto',createRenderer}={}) {
    if(!container?.append||!THREE?.Scene||!THREE?.WebGLRenderer)throw new TypeError('container and THREE required');
    if(!['auto','low','high'].includes(quality))throw new TypeError('Invalid quality');
    this.#container=container;this.#T=THREE;
    const mobile=globalThis.matchMedia?.('(pointer: coarse)').matches??false;
    this.#profile=qualityProfile(quality,mobile);this.#resolution=new AdaptiveResolution(this.#profile);
    this.#orbit=new OrbitCamera(THREE);
    this.#renderer=createRenderer?createRenderer(THREE):new THREE.WebGLRenderer({antialias:quality==='high'||(quality==='auto'&&!mobile),powerPreference:'low-power'});
    const r=this.#renderer,c=r.domElement;
    try {
      r.outputColorSpace=THREE.SRGBColorSpace;
      r.toneMapping=THREE.ACESFilmicToneMapping;
      r.toneMappingExposure=1.06;
      c.style.display='block';c.style.width='100%';c.style.height='100%';
      container.append(c);
      this.registerStyle('natural',naturalLighting);
      this.#unbind=bindInteraction(c,{rotate:(x,y)=>this.rotate(x,y),zoom:f=>this.zoom(f),select:(x,y)=>this.pick(x,y)});
      const {signal}=this.#abort;
      document.addEventListener('visibilitychange',()=>{this.#resetTiming();this.#cancelFrame();this.invalidate();},{signal});
      c.addEventListener('webglcontextlost',e=>{e.preventDefault();this.#lost=true;this.#resetTiming();this.#cancelFrame();this.#emit('contextlost',{});},{signal});
      c.addEventListener('webglcontextrestored',()=>{this.#lost=false;this.#resetTiming();this.invalidate();this.#emit('contextrestored',{});},{signal});
      if(typeof ResizeObserver!=='undefined'){this.#resize=new ResizeObserver(()=>this.#onResize());this.#resize.observe(container);}
      else globalThis.addEventListener('resize',()=>this.#onResize(),{signal});
      this.#onResize();
    }catch(error){this.dispose();throw error;}
  }
  get disposed(){return this.#disposed;}
  get sceneId(){return this.#current?.data.scene??null;}
  get canvas(){return this.#renderer.domElement;}
  get diagnostics(){const info=this.#renderer.info;return {scene:this.sceneId,assets:this.#assets.size,pending:!!this.#pending,paused:this.#paused,contextLost:this.#lost,disposed:this.#disposed,profile:this.#profile,pixelRatio:this.#ratio,drawCalls:info?.render?.calls??0,triangles:info?.render?.triangles??0,textures:info?.memory?.textures??0};}
  #live(){if(this.#disposed)throw new Error('Engine disposed');}
  registerScene(id,definition){this.#live();const scene=validateScene(definition);if(id!==scene.scene)throw new Error('Scene id mismatch');this.#scenes.set(id,scene);return this;}
  registerType(type,factory){this.#live();if(typeof factory!=='function')throw new TypeError('Factory must be a function');this.#factories.set(type,factory);return this;}
  registerStyle(style,factory){this.#live();if(typeof factory!=='function')throw new TypeError('Style must be a function');this.#styles.set(style,factory);return this;}
  on(name,handler){this.#live();if(typeof handler!=='function')throw new TypeError('Listener must be a function');const listeners=this.#events.get(name)??new Set();listeners.add(handler);this.#events.set(name,listeners);return()=>listeners.delete(handler);}
  #emit(name,detail){for(const handler of [...(this.#events.get(name)??[])])try{handler(detail);}catch(error){console.error('Selene event handler failed',error);}}
  async loadScene(input){
    this.#live();
    const value=typeof input==='string'?this.#scenes.get(input):input;
    const data=validateScene(value);
    const style=this.#styles.get(data.style);
    if(!style)throw new Error('Unregistered style: '+data.style);
    for(const o of data.objects)if(!this.#factories.has(o.type))throw new Error('Unregistered object type: '+o.type);
    this.#cancelLoad();
    const task={scope:new ResourceScope(this.#assets),controller:new AbortController()};
    this.#pending=task;
    const world=new this.#T.Scene(), objects=new Map(), ticks=new Set();
    const context={THREE:this.#T,scene:world,scope:task.scope,signal:task.controller.signal,profile:this.#profile,
      animate:fn=>{if(typeof fn!=='function')throw new TypeError('Animation callback required');ticks.add(fn);return()=>ticks.delete(fn);}};
    const check=()=>{if(task.controller.signal.aborted||this.#disposed||this.#pending!==task)throw abortError();};
    try{
      const environment=await style(context,copy(data)); check();
      for(const def of data.objects){
        const node=await this.#factories.get(def.type)(context,copy(def));check();
        if(!node?.isObject3D||node.parent)throw new TypeError('Factory must return a detached Three.js Object3D');
        this.#transform(node,def);world.add(node);objects.set(def.id,node);
      }
      environment?.update?.(copy(data.environment));check();
      const old=this.#current;
      this.#current={data,world,objects,ticks,environment,scope:task.scope,controller:task.controller};
      this.#pending=null;
      this.#orbit.reset({angle:data.camera==='isometric'?Math.PI/4:0,elevation:data.camera==='isometric'?.72:.38,span:10});
      this.#resetTiming();
      old?.controller.abort();old?.scope.dispose();old?.world.clear();
      this.invalidate();this.#emit('scenechange',{scene:data.scene});
      return this.serialize();
    }catch(error){
      const superseded=task.controller.signal.aborted||this.#disposed;
      if(this.#pending===task)this.#pending=null;
      task.controller.abort();task.scope.dispose();world.clear();
      if(superseded||error.name==='AbortError')throw abortError();
      throw error;
    }
  }
  #transform(node,def){node.position.set(...def.position);node.rotation.set(...def.rotation);node.scale.set(...def.scale);}
  #cancelLoad(){if(this.#pending){this.#pending.controller.abort();this.#pending.scope.dispose();this.#pending=null;}}
  unloadScene(){this.#live();this.#cancelLoad();this.#current?.controller.abort();this.#current?.scope.dispose();this.#current?.world.clear();this.#current=null;this.#cancelFrame();this.#renderer.clear?.();this.#emit('scenechange',{scene:null});}
  serialize(){return this.#current?copy(this.#current.data):null;}
  // Validates the entire candidate before mutating any Three.js object.
  applyPatch(patch){
    this.#live();const current=this.#current;if(!current)throw new Error('No active scene');
    const next=validatePatch(current.data,patch);
    current.environment?.update?.(copy(next.environment));
    for(const def of next.objects)this.#transform(current.objects.get(def.id),def);
    current.data=next;this.invalidate();this.#emit('statechange',this.serialize());return this.serialize();
  }
  setTime(time){return this.applyPatch({environment:{time}});}
  setWeather(weather){return this.applyPatch({environment:{weather}});}
  rotate(dx,dy=0){this.#live();if(!Number.isFinite(dx)||!Number.isFinite(dy))return;this.#orbit.rotate(dx,dy);this.invalidate();}
  zoom(factor){this.#live();this.#orbit.magnify(factor);this.invalidate();}
  resetCamera(){this.#live();const isometric=this.#current?.data.camera!=='orbit';this.#orbit.reset({angle:isometric?Math.PI/4:0,elevation:isometric?.72:.38});this.invalidate();}
  pick(x,y){
    if(!this.#current||this.#disposed)return null;
    const rect=this.canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
    const {world,objects}=this.#current;
    world.updateMatrixWorld(true);
    const ray=new this.#T.Raycaster();ray.setFromCamera(new this.#T.Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),this.#orbit.camera);
    const candidates=[...objects].filter(([,node])=>node.visible&&node.userData.selectable!==false);
    const hits=ray.intersectObjects(candidates.map(([,node])=>node),true);let id=null;
    if(hits.length){let node=hits[0].object;while(node&&!id){id=candidates.find(([,root])=>root===node)?.[0]??null;node=node.parent;}}
    this.#emit('select',{id});return id;
  }
  setAnimation(enabled){this.#live();this.#animate=!!enabled;this.#resetTiming();this.invalidate();}
  pause(){this.#live();this.#paused=true;this.#cancelFrame();this.#resetTiming();}
  resume(){this.#live();this.#paused=false;this.#resetTiming();this.invalidate();}
  #resetTiming(){this.#lastFrame=0;this.#lastDraw=0;this.#resolution.resetTiming();}
  #resizeBuffer(w,h){
    const ratio=this.#resolution.ratio(w,h,globalThis.devicePixelRatio||1);
    const changed=Math.abs(ratio-this.#ratio)>.005, resized=w!==this.#size[0]||h!==this.#size[1];
    if(!changed&&!resized)return false;
    // Three.js setPixelRatio() internally resizes its canvas. Set dimensions
    // and DPR together when supported, avoiding redundant buffer reallocations.
    if(typeof this.#renderer.setDrawingBufferSize==='function'){
      this.#renderer.setDrawingBufferSize(w,h,ratio);
    }else{
      if(changed)this.#renderer.setPixelRatio(ratio);
      if(resized)this.#renderer.setSize(w,h,false);
    }
    this.#ratio=ratio;this.#size=[w,h];return true;
  }
  #onResize(){
    if(this.#disposed)return;const w=this.#container.clientWidth,h=this.#container.clientHeight;
    if(!w||!h){this.#cancelFrame();this.#resetTiming();return;}
    if(this.#resizeBuffer(w,h)){this.#orbit.resize(w,h);this.invalidate();}
    else if(this.#dirty)this.#schedule();
  }
  #canRender(){return !!(!this.#disposed&&!this.#paused&&!this.#lost&&!document.hidden&&this.#current&&this.#container.clientWidth&&this.#container.clientHeight);}
  #cancelFrame(){if(this.#raf){cancelAnimationFrame(this.#raf);this.#raf=0;}}
  #schedule(){if(!this.#raf&&this.#canRender())this.#raf=requestAnimationFrame(t=>this.#frame(t));}
  invalidate(){this.#dirty=true;this.#schedule();}
  #frame(t){
    this.#raf=0;if(!this.#canRender())return;
    const c=this.#current, animated=this.#animate&&c.ticks.size>0;
    const frameInterval=1000/this.#profile.animationFPS;
    // Explicit input/state updates are rendered promptly; only animation-only
    // frames are throttled. Never render continuously for a static scene.
    if(animated&&!this.#dirty&&this.#lastDraw&&t-this.#lastDraw<frameInterval-2){this.#schedule();return;}
    const dt=this.#lastFrame?Math.min(.1,(t-this.#lastFrame)/1000):0;this.#lastFrame=t;
    try{
      if(animated)for(const tick of c.ticks)tick(dt,t/1000);
      if(this.#dirty||animated){
        this.#dirty=false;
        const before=performance.now();
        this.#renderer.render(c.world,this.#orbit.camera);this.#lastDraw=t;
        if(this.#resolution.observe(t,performance.now()-before)&&this.#resizeBuffer(this.#container.clientWidth,this.#container.clientHeight))this.invalidate();
      }
    }catch(error){this.#paused=true;this.#emit('error',error);return;}
    if(animated)this.#schedule();else this.#lastFrame=0;
  }
  dispose(){
    if(this.#disposed)return;
    this.#disposed=true;this.#cancelFrame();this.#cancelLoad();this.#abort.abort();this.#resize?.disconnect();this.#unbind?.();
    this.#current?.controller.abort();this.#current?.scope.dispose();this.#current?.world.clear();this.#current=null;
    try{this.#renderer.dispose();this.#renderer.forceContextLoss?.();}
    finally{this.#renderer.domElement.remove();this.#events.clear();this.#scenes.clear();this.#factories.clear();this.#styles.clear();}
  }
}
