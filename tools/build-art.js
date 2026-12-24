// Offline only. Run from the repository root with sharp installed.
import {mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {artPresets} from '../examples/art.js';
const sharp=createRequire(import.meta.url)('sharp');
const root='examples/art';
await mkdir(root+'/ready',{recursive:true});

const clamp=value=>Math.max(0,Math.min(1,value));
function cutout({data,info:{width,height,channels}},botanical){
  if(channels!==4)throw new Error('Expected RGBA sprite atlas');
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4,a=data[i+3];
    if(botanical){
      const min=Math.min(data[i],data[i+1],data[i+2]);
      const chroma=Math.max(data[i],data[i+1],data[i+2])-min;
      // Remove the light, low-chroma paper wash gradually, before resizing.
      // Keep opaque highlights and saturated petals.
      const paper=clamp((min-146)/62)*clamp((90-chroma)/48)*clamp((250-a)/20);
      data[i+3]=Math.round(a*clamp((a-48)/102)*(1-paper));
    }else if(a<38)data[i+3]=Math.max(0,Math.round((a-17)*1.75));
    if(data[i+3]>42){
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
  }
  if(right<left)throw new Error('Empty sprite');
  left=Math.max(0,left-3);top=Math.max(0,top-3);
  return sharp(data,{raw:{width,height,channels}}).extract({
    left,top,width:Math.min(right+4,width)-left,height:Math.min(bottom+4,height)-top
  });
}

async function split(atlas,names,splitY){
  const source=sharp(root+'/'+atlas+'.webp');
  const {width,height}=await source.metadata();
  const cols=splitY?3:2,w=Math.floor(width/cols),mid=Math.round(height*(splitY||.5));
  const inset=splitY?0:2;
  for(const [i,name] of names.entries()){
    if(!name)continue;
    const row=i>=cols;
    let tile=source.clone().extract({left:i%cols*w+inset,top:(row?mid:0)+inset,
      width:w-2*inset,height:(row?height-mid:mid)-2*inset});
    if(splitY)tile=cutout(await tile.raw().toBuffer({resolveWithObject:true}),atlas==='botanical');
    for(const size of new Set(artPresets[name].sizes)){
      await tile.clone().resize(size,size,{fit:'inside',withoutEnlargement:true})
        .webp({quality:92,alphaQuality:100,effort:5,smartSubsample:true})
        .toFile(root+'/ready/'+name+'-'+size+'.webp');
    }
  }
}
await split('botanical',['oak','apple','willow','shrub','grass','flowers'],.55);
await split('crops',['carrot',null,'cabbage','hen','lily',null],.51);
await split('surface',['turf','path','soil','water']);
await split('building',['roof','plaster','wood','stone']);
