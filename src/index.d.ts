import type * as T from 'three';
export type Vec3 = [number,number,number];
export type Weather = 'sunny'|'cloudy';
export interface Environment {time:string;weather:Weather;season:'spring'|'summer'|'autumn'|'winter'}
export interface SceneObject {id:string;type:string;position:Vec3;rotation?:Vec3;scale?:Vec3}
export interface SceneDefinition {version:1;scene:string;style:string;camera:'isometric'|'orbit';environment?:Partial<Environment>;objects:SceneObject[]}
export interface ScenePatch {environment?:Partial<Environment>;objects?:Array<Pick<SceneObject,'id'>&Partial<Pick<SceneObject,'position'|'rotation'|'scale'>>>}
export interface NormalizedScene extends Omit<SceneDefinition,'environment'|'objects'> {environment:Environment;objects:Required<SceneObject>[]}
export class AssetStore {
  acquire<V>(key:string,load:()=>V|Promise<V>,dispose:(value:V)=>void):Promise<{value:V;release:()=>void}>;
  readonly size:number;
}
export class ResourceScope {
  constructor(store:AssetStore);
  readonly closed:boolean;
  own<V extends {dispose():void}>(value:V):V;
  asset<V>(key:string,load:()=>V|Promise<V>,dispose?:(value:V)=>void):Promise<V>;
  dispose():void;
}
export interface FactoryContext {
  THREE:typeof T;scene:T.Scene;scope:ResourceScope;signal:AbortSignal;profile:QualityProfile;
  animate(fn:(deltaSeconds:number,elapsedSeconds:number)=>void):()=>void;
}
export type ObjectFactory=(context:FactoryContext,def:Required<SceneObject>)=>T.Object3D|Promise<T.Object3D>;
export interface EnvironmentController {update?(value:Environment):void}
export type StyleFactory=(context:FactoryContext,def:NormalizedScene)=>EnvironmentController|void|Promise<EnvironmentController|void>;
export function validateScene(value:unknown):NormalizedScene;
export function validatePatch(current:NormalizedScene,patch:unknown):NormalizedScene;
export function naturalLighting(context:FactoryContext):EnvironmentController;
export class SeleneEngine {
  constructor(options:{container:HTMLElement;THREE:typeof T;quality?:'auto'|'low'|'high';createRenderer?:(THREE:typeof T)=>T.WebGLRenderer});
  readonly disposed:boolean;readonly sceneId:string|null;readonly canvas:HTMLCanvasElement;
  readonly diagnostics:{scene:string|null;assets:number;pending:boolean;paused:boolean;contextLost:boolean;disposed:boolean;profile:QualityProfile;pixelRatio:number;drawCalls:number;triangles:number;textures:number};
  registerScene(id:string,definition:SceneDefinition):this;
  registerType(type:string,factory:ObjectFactory):this;
  registerStyle(style:string,factory:StyleFactory):this;
  on(name:'select',handler:(detail:{id:string|null})=>void):()=>void;
  on(name:'scenechange',handler:(detail:{scene:string|null})=>void):()=>void;
  on(name:'statechange',handler:(detail:NormalizedScene)=>void):()=>void;
  on(name:'error',handler:(error:unknown)=>void):()=>void;
  on(name:'contextlost'|'contextrestored',handler:(detail:object)=>void):()=>void;
  loadScene(input:string|SceneDefinition):Promise<NormalizedScene|null>;
  unloadScene():void;serialize():NormalizedScene|null;
  applyPatch(patch:ScenePatch):NormalizedScene;
  setTime(time:string):NormalizedScene;setWeather(weather:Weather):NormalizedScene;
  rotate(dx:number,dy?:number):void;zoom(factor:number):void;resetCamera():void;
  pick(clientX:number,clientY:number):string|null;
  setAnimation(enabled:boolean):void;pause():void;resume():void;invalidate():void;dispose():void;
}


export interface QualityProfile {
  readonly quality:'low'|'auto'|'high'; readonly mobile:boolean; readonly maxDpr:number; readonly minDpr:number;
  readonly maxPixels:number; readonly textureSize:number; readonly terrainStep:number; readonly vegetationDensity:number;
  readonly animationFPS:number; readonly adaptive:boolean;
}
export function qualityProfile(quality?:'low'|'auto'|'high',mobile?:boolean):QualityProfile;
export class AdaptiveResolution {
  constructor(profile:QualityProfile);
  readonly scale:number; readonly profile:QualityProfile;
  resetTiming():void;
  ratio(width:number,height:number,deviceDpr?:number):number;
  observe(timestamp:number,cpuMs?:number):boolean;
}
export type HeightSampler=(x:number,z:number)=>number;
export function smoothstep(a:number,b:number,v:number):number;
export function createHeightField(options?:{seed?:number;amplitude?:number;frequency?:number;flatten?:Array<{center:[number,number];radius:[number,number];height?:number;feather?:number}>}):HeightSampler;
export interface TerrainOptions {origin?:[number,number];cells?:[number,number];step?:number;heightAt:HeightSampler;paintAt?:HeightSampler;tintAt?:(x:number,z:number)=>Vec3;tileSize?:number;normalStep?:number}
export function createTerrainGeometry(THREE:typeof T,options:TerrainOptions):T.BufferGeometry;
export function createTerrainChunk(ctx:FactoryContext,options:TerrainOptions,material:T.Material):T.Mesh;
export function createOrganicPatch(THREE:typeof T,options?:{radius?:[number,number];segments?:number;rings?:number;seed?:number;heightAt?:HeightSampler;uvScale?:number}):T.BufferGeometry;
export function createWatercolorMaterial(ctx:FactoryContext,options?:T.MeshStandardMaterialParameters&{pathMap?:T.Texture|null}):T.MeshStandardMaterial;
export function createVegetationBatch(ctx:FactoryContext,options:{map:T.Texture;ratio?:number;alphaTest?:number;plants:Array<{position:Vec3;height?:number;angle?:number}>}):T.InstancedMesh;
