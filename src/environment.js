// Optional default environment. Scene packs may register another trusted style.
export function naturalLighting({THREE:T, scene}) {
  const sky=new T.HemisphereLight(0xfff5e6,0x8d9d72,2.0);
  const sun=new T.DirectionalLight(0xffedd4,2.5);
  sun.position.set(-10,18,8);
  scene.add(sky,sun);
  return {
    update(env) {
      const [h,m]=env.time.split(':').map(Number), hour=h+m/60;
      const sunlight=Math.max(0,Math.sin((hour-6)/12*Math.PI));
      const daylight=.18+.82*sunlight;
      const cloud=env.weather==='cloudy'?.55:1;
      sky.intensity=.5+1.5*daylight;
      sun.intensity=.12+2.4*sunlight*cloud;
      sky.color.set(hour<6||hour>=18?0xadc4ee:0xfff4e5);
      sun.color.set(hour>=16&&hour<19?0xffd5a2:0xffedd4);
      scene.background=new T.Color(hour<6||hour>=19?0x203947:env.weather==='cloudy'?0xc7d0cb:0xe3ebd8);
    }
  };
}
