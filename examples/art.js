// Long-edge limits for the 512 / 768 / 1024 profiles. A repeated limit
// shares the same file. The original paintings are only used by build:art.
const trees={sizes:[448,512,512]}, small={sizes:[192,288,512]}, shrub={sizes:[256,384,512]};
const ground={sizes:[256,384,512],mirror:true}, building={sizes:[512,623,623]};
export const artPresets={
  oak:trees,apple:trees,willow:trees,shrub,grass:small,flowers:small,
  carrot:small,cabbage:small,hen:shrub,lily:small,
  turf:ground,path:ground,soil:ground,water:ground,
  roof:building,plaster:building,wood:building,stone:building
};

async function texture(T,url,mirror,mobile){
  const image=new Image();
  image.decoding='async';
  image.src=url.href;
  try{await image.decode();}
  catch(cause){throw new Error('Cannot decode '+url.href,{cause});}
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=mobile?2:4;
  if(mirror){
    // A single quadrant plus sampler mirroring replaces the 2x2 canvas.
    map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
    map.repeat.set(2,2);
  }
  map.needsUpdate=true;
  return map;
}

export async function loadArt({THREE,scope,profile},names){
  const tier=profile.textureSize<=512?0:profile.textureSize<=768?1:2;
  const maps={};
  await Promise.all(Array.from(names,async name=>{
    const {sizes,mirror}=artPresets[name];
    const url=new URL('./art/ready/'+name+'-'+sizes[tier]+'.webp',import.meta.url);
    maps[name]=await scope.asset(url.href+'#'+profile.mobile,
      ()=>texture(THREE,url,mirror,profile.mobile));
  }));
  return maps;
}
