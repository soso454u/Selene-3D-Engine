import {SeleneEngine} from '../src/index.js';
import {installPacks} from './packs.js';
const $=id=>document.getElementById(id);
let engine=null, generation=0,budgetFrame=0;
function budget(){cancelAnimationFrame(budgetFrame);budgetFrame=requestAnimationFrame(()=>{if(!engine)return;const d=engine.diagnostics;$('budget').textContent=d.pixelRatio.toFixed(2)+'× · '+d.drawCalls+' draw calls · '+d.triangles+' triangles';});}
function sync(){
  const data=engine?.serialize();if(!data)return;
  $('time').value=data.environment.time;$('weather').value=data.environment.weather;
  $('state').textContent=JSON.stringify({scene:data.scene,environment:data.environment,objects:data.objects.length},null,2);
  $('farm').classList.toggle('active',data.scene==='farm');$('room').classList.toggle('active',data.scene==='room');
  $('status').textContent=data.scene==='farm'?'山野 · 水彩农场':'林间 · 虚拟住宅';budget();
}
function mount(){
  if(engine)return engine;
  const e=installPacks(new SeleneEngine({container:$('world'),THREE:window.THREE,quality:$('quality').value}));engine=e;
  e.on('select',({id})=>{$('selected').textContent=id??'未选中对象';budget();});
  e.on('statechange',sync);e.on('contextlost',()=>$('status').textContent='图形上下文丢失，等待浏览器恢复');
  e.on('contextrestored',sync);e.on('error',err=>{$('error').textContent=String(err);});
  $('close').textContent='关闭引擎';
  return e;
}
async function load(name){
  const request=++generation;$('error').textContent='';$('status').textContent='正在载入场景…';
  try{await mount().loadScene(name);if(request!==generation)return;$('selected').textContent='点击场景对象';sync();}
  catch(e){if(request!==generation||e.name==='AbortError')return;$('status').textContent='场景未能加载';$('error').textContent=String(e);}
}
$('quality').onchange=()=>{const id=engine?.sceneId??'farm',state=engine?.serialize();generation++;engine?.dispose();engine=null;load(state??id);};
$('farm').onclick=()=>load('farm');$('room').onclick=()=>load('room');
$('time').onchange=()=>{if($('time').value&&engine?.sceneId)engine.setTime($('time').value);};
$('weather').onchange=()=>{if(engine?.sceneId)engine.setWeather($('weather').value);};
$('left').onclick=()=>engine?.rotate(.32);$('right').onclick=()=>engine?.rotate(-.32);
$('zoomIn').onclick=()=>engine?.zoom(.85);$('zoomOut').onclick=()=>engine?.zoom(1.18);$('reset').onclick=()=>engine?.resetCamera();
$('close').onclick=()=>{if(!engine){load('farm');return;}generation++;engine.dispose();engine=null;$('status').textContent='引擎已关闭，GPU 及监听器已释放';$('close').textContent='启动引擎';$('state').textContent='无活动场景';$('selected').textContent='—';$('farm').classList.remove('active');$('room').classList.remove('active');};
window.addEventListener('pagehide',e=>{if(e.persisted)engine?.pause();else engine?.dispose();});
window.addEventListener('pageshow',e=>{if(e.persisted)engine?.resume();});
load('farm');
