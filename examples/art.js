/* Local watercolor sprite atlases and world-space texture maps. Source paintings are preserved as atlases. */
export const FarmArt = (() => {
  const loadImage = url => new Promise((resolve,reject) => {
    const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error("Cannot load "+url)); img.src = new URL(url,import.meta.url).href;
  });
  function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
  function crop(img,x,y,w,h,cutout=false,maxSize=1024){
    const sw=w,sh=h,f=Math.min(1,maxSize/Math.max(w,h));
    w=Math.max(1,Math.round(w*f));h=Math.max(1,Math.round(h*f));
    let c=canvas(w,h),q=c.getContext('2d',{willReadFrequently:!!cutout});
    q.drawImage(img,x,y,sw,sh,0,0,w,h);
    if(!cutout)return c;
    const image=q.getImageData(0,0,w,h),d=image.data;
    let x0=w,y0=h,x1=0,y1=0;
    for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
      const i=(yy*w+xx)*4,a=d[i+3];if(cutout==='botanical'){
        const rgbMin=Math.min(d[i],d[i+1],d[i+2]),rgbMax=Math.max(d[i],d[i+1],d[i+2]);
        // Keep the painted pigment, discard the faint paper-colored wash outside each plant.
        let k=a<48?0:a<150?(a-48)/102:1;
        if(rgbMin>164&&rgbMax-rgbMin<62&&a<225)k*=Math.min(1,Math.max(0,(a-85)/140));
        d[i+3]=Math.round(a*k);
      }else if(a<17)d[i+3]=0;
      else if(a<38)d[i+3]=Math.round((a-17)*1.75);
      if(d[i+3]>42){x0=Math.min(x0,xx);x1=Math.max(x1,xx);y0=Math.min(y0,yy);y1=Math.max(y1,yy)}
    }
    q.putImageData(image,0,0);
    if(x1<=x0||y1<=y0)return c;
    x0=Math.max(0,x0-3);y0=Math.max(0,y0-3);x1=Math.min(w-1,x1+3);y1=Math.min(h-1,y1+3);
    const out=canvas(x1-x0+1,y1-y0+1);out.getContext('2d').drawImage(c,x0,y0,out.width,out.height,0,0,out.width,out.height);return out;
  }
  function mirrorTile(source,maxSize){
    const side=Math.max(128,Math.floor(maxSize/2)),c=canvas(side*2,side*2),q=c.getContext('2d');
    for(let y=0;y<2;y++)for(let x=0;x<2;x++){q.save();q.translate((x?2:0)*side,(y?2:0)*side);q.scale(x?-1:1,y?-1:1);q.drawImage(source,0,0,side,side);q.restore()}
    return c;
  }
  function tex(T,c,repeating=false,anisotropy=2){
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=anisotropy;
    if(repeating)t.wrapS=t.wrapT=T.RepeatWrapping;
    return {canvas:c,texture:t,ratio:c.width/c.height};
  }
  async function load(T,{textureSize=768,mobile=false}={},include=['botanical','crops','surface','building']){
    const anisotropy=mobile?2:4;
    const [botanical,crops,surface,building]=await Promise.all(['botanical','crops','surface','building'].map(name=>include.includes(name)?loadImage('art/'+name+'.webp'):null));
    const sprites={},surfaces={},buildings={};
    function spritesheet(img,names,split,kind=true){
      if(!img)return;let w=Math.floor(img.width/3),h=img.height,y=Math.round(h*split);
      names.forEach((name,i)=>{let col=i%3,row=Math.floor(i/3);let from=row?y:0,to=row?h:y;let c=crop(img,col*w,from,w,to-from,kind,textureSize);sprites[name]=tex(T,c,false,anisotropy)});
    }
    spritesheet(botanical,['oak','apple','willow','shrub','grass','flowers'],.55,'botanical');
    spritesheet(crops,['carrot','wheat','cabbage','hen','lily','reeds'],.51);
    function quadrants(img,names,dest,repeat){
      if(!img)return;let w=Math.floor(img.width/2),h=Math.floor(img.height/2);
      names.forEach((name,i)=>{let c=crop(img,(i%2)*w+2,Math.floor(i/2)*h+2,w-4,h-4,false,repeat?textureSize/2:textureSize);dest[name]=tex(T,repeat?mirrorTile(c,textureSize):c,repeat,anisotropy)});
    }
    quadrants(surface,['grass','path','soil','water'],surfaces,true);
    quadrants(building,['roof','plaster','wood','stone'],buildings,false);
    return {sprites,surfaces,buildings};
  }
  return {load};
})();
