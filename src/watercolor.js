// Pigment textures are authored assets, not generated from a style string.
// Blend two real painted texture maps along vertex masks without adding overlay draw calls.
export function createWatercolorMaterial(ctx,{map=null,pathMap=null,color=0xffffff,vertexColors=false,roughness=.94,...rest}={}) {
  const T=ctx.THREE;
  if(pathMap&&!map)throw new TypeError('A base map is required to blend paint');
  const material=new T.MeshStandardMaterial({map,color,vertexColors,roughness,metalness:0,flatShading:false,...rest});
  if(pathMap){
    material.onBeforeCompile=shader=>{
      shader.uniforms.selenePathMap={value:pathMap};
      shader.vertexShader=shader.vertexShader
        .replace('#include <common>','#include <common>\nattribute float paintMix; varying float vSelenePaint;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvSelenePaint = paintMix;');
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <common>','#include <common>\nuniform sampler2D selenePathMap; varying float vSelenePaint;')
        .replace('#include <map_fragment>',
          'vec3 seleneBase = diffuseColor.rgb;\n#include <map_fragment>\n#ifdef USE_MAP\nvec3 selenePath = texture2D(selenePathMap, vMapUv).rgb;\ndiffuseColor.rgb = mix(diffuseColor.rgb, seleneBase * selenePath, smoothstep(0.0,1.0,vSelenePaint));\n#endif');
    };
    material.customProgramCacheKey=()=> 'selene-watercolor-paint-v1';
  }
  return ctx.scope.own(material);
}
