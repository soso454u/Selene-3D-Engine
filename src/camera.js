export class OrbitCamera {
  constructor(T, options = {}) {
    this.camera = new T.OrthographicCamera(-10,10,10,-10,0.1,300);
    this.target = new T.Vector3();
    this.reset(options);
  }
  reset(options = {}) {
    this.angle = options.angle ?? Math.PI / 4;
    this.elevation = options.elevation ?? 0.68;
    this.span = options.span ?? 10;
    this.zoom = 1;
    this.target.set(...(options.target ?? [0,0,0]));
    this.aspect ??= 1;
    this.apply();
  }
  rotate(dx,dy=0) {
    this.angle -= dx;
    this.elevation = Math.max(.22,Math.min(1.38,this.elevation+dy));
    this.apply();
  }
  magnify(factor) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    this.zoom = Math.max(.45,Math.min(2.8,this.zoom*factor));
    this.apply();
  }
  resize(w,h) { this.aspect = w / Math.max(h,1); this.apply(); }
  apply() {
    const c=this.camera, a=this.angle,e=this.elevation,d=45;
    c.position.set(this.target.x+d*Math.sin(a)*Math.cos(e),this.target.y+d*Math.sin(e),this.target.z+d*Math.cos(a)*Math.cos(e));
    c.lookAt(this.target);
    const half=this.span*this.zoom/Math.min(1,this.aspect);
    c.left=-half*this.aspect; c.right=half*this.aspect; c.top=half; c.bottom=-half;
    c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
