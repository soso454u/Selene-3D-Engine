import {SeleneEngine} from '../src/index.js';
import {installPacks} from '../examples/packs.js';

const stage=document.querySelector('#stage'),report=document.querySelector('#report');
const start=document.querySelector('#start'),quality=document.querySelector('#quality');
const frame=()=>new Promise(requestAnimationFrame);
const round=ms=>Math.round(ms*10)/10;

async function cycle(result,first){
  let renderer,failed;
  const engine=installPacks(new SeleneEngine({container:stage,THREE,quality:result.quality,
    createRenderer:T=>renderer=new T.WebGLRenderer({
      antialias:result.quality==='high'||(result.quality==='auto'&&!result.mobile),powerPreference:'low-power'
    })
  }));
  engine.on('error',error=>{failed=error;});
  engine.on('contextlost',()=>{failed=new Error('WebGL context lost');});
  const memory=()=>({assets:engine.diagnostics.assets,...renderer.info.memory});
  const check=()=>{
    if(failed)throw failed;
    if(result.interrupted||stage.clientWidth!==result.width||stage.clientHeight!==result.height)
      throw new Error('页面进入后台或尺寸变化，请重新测试');
  };
  try{
    const before=performance.now();
    await engine.loadScene('farm');
    await frame();
    check();
    const sample={farmSubmitMs:round(performance.now()-before),farm:memory()};
    if(first){
      const {drawCalls,triangles,pixelRatio,profile}=engine.diagnostics;
      Object.assign(result,{drawCalls,triangles,pixelRatio,textureSize:profile.textureSize});
      const intervals=[];
      let last=await frame();
      for(let i=0;i<120;i++){
        engine.rotate(Math.PI/60);
        engine.zoom(i<60?.99:1/.99);
        const now=await frame();
        intervals.push(now-last);
        last=now;
      }
      check();
      intervals.sort((a,b)=>a-b);
      result.activeIntervalMs={p50:round(intervals[59]),p95:round(intervals[113])};
      engine.resetCamera();
      await frame();
      report.textContent='静置 30 秒…';
      const count=renderer.info.render.frame;
      await new Promise(resolve=>setTimeout(resolve,30000));
      check();
      result.idleDrawFrames=renderer.info.render.frame-count;
    }
    await engine.loadScene('room');
    await frame();
    check();
    sample.room=memory();
    engine.unloadScene();
    await frame();
    sample.unloaded=memory();
    result.cycles.push(sample);
  }finally{
    engine.dispose();
  }
}

start.onclick=async()=>{
  start.disabled=quality.disabled=true;
  const result={browser:navigator.userAgent,quality:quality.value,mobile:matchMedia('(pointer: coarse)').matches,width:stage.clientWidth,
    height:stage.clientHeight,cycles:[]};
  const interrupt=()=>{result.interrupted=true;};
  document.addEventListener('visibilitychange',interrupt);
  try{
    for(let i=0;i<3;i++){
      report.textContent='第 '+(i+1)+' / 3 回合';
      await cycle(result,i===0);
    }
  }catch(error){result.error=String(error);}
  finally{
    document.removeEventListener('visibilitychange',interrupt);
    result.remainingCanvases=stage.querySelectorAll('canvas').length;
    report.textContent=JSON.stringify(result,null,2);
    start.disabled=quality.disabled=false;
  }
};
