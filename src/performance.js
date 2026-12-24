const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function qualityProfile(quality='auto',mobile=false) {
  if(!['low','auto','high'].includes(quality))throw new TypeError('Invalid quality');
  const low=quality==='low',high=quality==='high';
  return Object.freeze({
    quality,mobile:!!mobile,maxDpr:low?1:high?2:mobile?1.35:1.65,
    minDpr:low?.75:.8,maxPixels:low?900000:high?3600000:mobile?1500000:2600000,
    textureSize:low?512:high?1024:mobile?512:768,
    terrainStep:low?1.0:high?.5:mobile?.8:.625,
    vegetationDensity:low?.55:high?1:mobile?.7:.9,
    animationFPS:low||mobile?30:60,adaptive:quality==='auto'
  });
}
// On sustained active frames, reduce scale quickly and recover slowly. Idle gaps
// (including background, dialogs, or static scenes) never count as slow frames.
export class AdaptiveResolution {
  #scale=1;#slow=0;#fast=0;#last=0;#cooldown=0;
  constructor(profile){this.profile=profile;}
  get scale(){return this.#scale;}
  resetTiming(){this.#slow=0;this.#fast=0;this.#last=0;}
  ratio(width,height,deviceDpr=1) {
    if(width<=0||height<=0)return 1;
    const cap=Math.min(deviceDpr||1,this.profile.maxDpr,Math.sqrt(this.profile.maxPixels/(width*height)));
    return Math.max(.1,Math.min(cap,Math.max(Math.min(cap,this.profile.minDpr),cap*this.#scale)));
  }
  observe(timestamp,cpuMs=0) {
    const dt=this.#last?timestamp-this.#last:0;this.#last=timestamp;
    if(!this.profile.adaptive||!Number.isFinite(dt)||dt<=0||dt>180){this.#slow=this.#fast=0;return false;}
    const target=1000/this.profile.animationFPS;
    if(dt>target*1.5||cpuMs>target*.85){this.#slow++;this.#fast=0;}
    else if(dt<=target*1.18&&cpuMs<target*.55){this.#fast++;this.#slow=0;}
    else {this.#slow=this.#fast=0;}
    if(timestamp<this.#cooldown)return false;
    let next=this.#scale;
    if(this.#slow>=8)next=clamp(this.#scale*.85,.6,1);
    else if(this.#fast>=90)next=clamp(this.#scale+.05,.6,1);
    if(next===this.#scale)return false;
    this.#scale=next;this.#slow=this.#fast=0;this.#cooldown=timestamp+1500;return true;
  }
}
