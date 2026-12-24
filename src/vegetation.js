// Repeated painted grass/flowers use one pair of crossed, alpha-cut planes,
// one material and one InstancedMesh per texture. Trees can retain soft sprites.
export function createVegetationBatch(ctx,{map,ratio=1,plants,alphaTest=.34}){
  const T=ctx.THREE;
  if(!map||!Array.isArray(plants)||plants.length>20000||!Number.isFinite(ratio)||ratio<=0)throw new TypeError('Invalid vegetation batch');
  // Flat intersecting planes are upright in local coordinates, rooted at y=0.
  const r=ratio/2;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-r,0,0,r,0,0,r,1,0,-r,1,0,0,0,-r,0,0,r,0,1,r,0,1,-r],3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1,0,0,1,0,1,1,0,1],2));
  geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  geometry.computeVertexNormals();
  const material=ctx.scope.own(new T.MeshBasicMaterial({map,alphaTest,side:T.DoubleSide,transparent:false,depthWrite:true}));
  const mesh=new T.InstancedMesh(ctx.scope.own(geometry),material,plants.length);ctx.scope.own(mesh);
  const dummy=new T.Object3D();
  for(let i=0;i<plants.length;i++){
    const {position,height=1,angle=0}=plants[i];
    if(!Array.isArray(position)||position.length!==3||!position.every(Number.isFinite)||!Number.isFinite(height)||height<=0||!Number.isFinite(angle))throw new TypeError('Invalid plant');
    dummy.position.set(...position);dummy.rotation.set(0,angle,0);dummy.scale.setScalar(height);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.userData.selectable=false;return mesh;
}
