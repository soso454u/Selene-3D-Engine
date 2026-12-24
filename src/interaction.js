export function bindInteraction(canvas, {rotate, zoom, select}) {
  const controller = new AbortController(), signal=controller.signal, points=new Map();
  let gesture=null, pinch=0;
  const on=(name, fn, opts={})=>canvas.addEventListener(name,fn,{...opts,signal});
  const distance=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  canvas.style.touchAction='none';
  on('pointerdown',e=>{
    if(e.pointerType==='mouse' && e.button!==0)return;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if(points.size===1) gesture={x:e.clientX,y:e.clientY,moved:false};
    else {if(gesture)gesture.moved=true;if(points.size===2)pinch=distance();}
  });
  on('pointermove',e=>{
    const old=points.get(e.pointerId);if(!old)return;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(points.size===2){const d=distance();if(pinch>0&&d>0)zoom(pinch/d);pinch=d;return;}
    if(points.size!==1||!gesture)return;
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>5)gesture.moved=true;
    if(gesture.moved)rotate((e.clientX-old.x)*.008,(e.clientY-old.y)*.006);
  });
  const up=(e,allowSelect)=>{
    if(!points.has(e.pointerId))return;
    if(allowSelect&&points.size===1&&gesture&&!gesture.moved)select(e.clientX,e.clientY);
    points.delete(e.pointerId);
    if(!points.size){gesture=null;pinch=0;}
    else if(points.size===2)pinch=distance();
  };
  on('pointerup',e=>up(e,true));on('pointercancel',e=>up(e,false));on('lostpointercapture',e=>up(e,false));
  on('wheel',e=>{e.preventDefault();zoom(Math.exp(Math.max(-400,Math.min(400,e.deltaY))*.001));},{passive:false});
  return ()=>{controller.abort();points.clear();};
}
