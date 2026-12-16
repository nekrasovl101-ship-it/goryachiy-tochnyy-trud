// Небо, солнце, облака, звёзды и смена времени суток.
import * as THREE from 'three';
import { clamp, lerp, smooth, TAU } from './util.js';

const C = (h) => new THREE.Color(h);
// Ключевые кадры: час, зенит, горизонт, цвет солнца, сила солнца, рассеянный свет, туман, экспозиция
const KEYS = [
  [0, C('#070d1f'), C('#1a2440'), C('#8fa8e0'), 0.42, 0.34, C('#131b2e'), 1.25],
  [4.6, C('#0c1530'), C('#2d3350'), C('#8fa8e0'), 0.4, 0.34, C('#1c2438'), 1.25],
  [6.2, C('#3a5689'), C('#f0a070'), C('#ffb070'), 1.7, 0.6, C('#b99a92'), 1.08],
  [8.5, C('#3f7cc4'), C('#c9dcec'), C('#ffe9cc'), 3.2, 0.85, C('#bccbd8'), 0.95],
  [13, C('#2f6fc0'), C('#bfd9ee'), C('#fff5e6'), 3.7, 0.95, C('#bdd0e0'), 0.9],
  [17, C('#3f74b5'), C('#ecd3b0'), C('#ffdca6'), 3.3, 0.8, C('#cfc4b4'), 0.95],
  [19.2, C('#3a4a80'), C('#ff9558'), C('#ff9a55'), 2.1, 0.6, C('#c08a72'), 1.08],
  [20.8, C('#141d42'), C('#6a4a6a'), C('#9aa5e0'), 0.5, 0.4, C('#3d3650'), 1.2],
  [24, C('#070d1f'), C('#1a2440'), C('#8fa8e0'), 0.42, 0.34, C('#131b2e'), 1.25],
];

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.hour = 17.2;
    this.cloud = 0.45;
    this.night = 0;
    this.envHour = -99;
    this.envCloud = -1;
    this.envTimer = 0;
    this.u = {
      uZen: { value: C('#000') },
      uHor: { value: C('#000') },
      uSunC: { value: C('#fff') },
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uCloud: { value: 0.45 },
      uNight: { value: 0 },
      uPow: { value: 1 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: true,
        uniforms: this.u,
        vertexShader:
          'varying vec3 vD; void main(){ vD=normalize(position); vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
        fragmentShader: /* glsl */ `
        varying vec3 vD; uniform vec3 uZen,uHor,uSunC,uSun; uniform float uTime,uCloud,uNight,uPow;
        float h(vec2 p){ p=fract(p*vec2(127.1,311.7)); p+=dot(p,p+34.5); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.); float sd=max(dot(d,uSun),0.);
          vec3 c=mix(uHor,uZen,pow(smoothstep(0.,.62,y),.62));
          c+=uSunC*(pow(sd,6.)*.13+pow(sd,90.)*.5)*uPow;
          if(uNight>.05&&d.y>0.){ vec2 q=d.xz/(d.y+.35)*70.; vec2 g=floor(q); float s=h(g); vec2 o=fract(q)-.5; c+=vec3(.8,.9,1.)*step(.972,s)*smoothstep(.16,.0,length(o))*uNight*(.5+.5*sin(uTime*2.+s*400.))*smoothstep(0.,.25,d.y); }
          float disc=smoothstep(.99962,.99985,dot(d,uSun)); c+=uSunC*disc*mix(14.,3.,uNight);
          if(d.y>.015){ vec2 p=d.xz/(d.y+.14)*1.15+uTime*vec2(.006,.003); float f=fbm(p*1.5); float cov=smoothstep(1.-uCloud-.18,1.-uCloud+.24,f+.1);
            float lit=clamp(.5+(f-fbm(p*1.5+uSun.xz*.16))*3.2,0.,1.); vec3 cc=mix(uZen*.55+uHor*.38,uSunC*(.55+.3*uPow)+uHor*.35,lit*(1.-uCloud*.5)); cc=mix(cc,uHor*.62,smoothstep(.7,1.,uCloud)*.85); cc*=mix(1.,.28,uNight);
            c=mix(c,cc,cov*smoothstep(.015,.2,d.y)*.93); }
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(4096, 4096);
    s.camera.near = 10;
    s.camera.far = 420;
    this.setShadowRange(95);
    s.bias = -0.0004;
    s.normalBias = 0.06;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#5c5248', 1);
    scene.add(this.hemi);
    scene.fog = new THREE.Fog('#ccc', 90, 620);
    // Мини-сцена для окружения: небо + силуэты домов, чтобы в кузове отражался город
    this.envScene = new THREE.Scene();
    const dome2 = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), this.dome.material);
    dome2.frustumCulled = false;
    this.envScene.add(dome2);
    this.envGround = new THREE.Mesh(
      new THREE.CircleGeometry(390, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#444' }),
    );
    this.envGround.position.y = -3;
    this.envScene.add(this.envGround);
    this.envBox = new THREE.MeshBasicMaterial({ color: '#777' });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU,
        b = new THREE.Mesh(new THREE.BoxGeometry(22 + ((i * 7) % 13), 20 + ((i * 11) % 24), 10), this.envBox);
      b.position.set(Math.cos(a) * 90, 2, Math.sin(a) * 90);
      b.lookAt(0, 2, 0);
      this.envScene.add(b);
    }
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }
  setShadowRange(r) {
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.updateProjectionMatrix();
    this.range = r;
  }
  update(dt, focus, rain) {
    const t = this.hour;
    let i = 0;
    while (i < KEYS.length - 2 && t >= KEYS[i + 1][0]) i++;
    const a = KEYS[i],
      b = KEYS[i + 1],
      k = (t - a[0]) / (b[0] - a[0]),
      u = this.u,
      gloom = smooth(0.6, 1, this.cloud);
    const grey = (c, g) => {
      const l = c.r * 0.3 + c.g * 0.5 + c.b * 0.2;
      return c.lerp(new THREE.Color(l * 0.86, l * 0.92, l), g);
    };
    grey(u.uZen.value.lerpColors(a[1], b[1], k), gloom * 0.8);
    grey(u.uHor.value.lerpColors(a[2], b[2], k), gloom * 0.8);
    u.uSunC.value.lerpColors(a[3], b[3], k);
    u.uZen.value.multiplyScalar(1 - gloom * 0.25);
    this.night = clamp(t < 12 ? 1 - smooth(5.2, 6.9, t) : smooth(18.9, 20.6, t));
    u.uNight.value = this.night;
    u.uCloud.value = this.cloud;
    u.uTime.value += dt;
    u.uPow.value = 1 - gloom;
    const isSun = t > 5.4 && t < 20.2,
      ang = isSun ? ((t - 5.4) / 14.8) * Math.PI : (((t + 24 - 20.2) % 24) / 9.2) * Math.PI;
    const el = Math.max(0.13, Math.sin(ang) * 0.95);
    u.uSun.value.set(Math.cos(ang) * 0.9, el, 0.42).normalize();
    this.sun.color.copy(u.uSunC.value);
    this.sun.intensity = lerp(a[4], b[4], k) * (1 - gloom * 0.82);
    this.hemi.intensity = lerp(a[5], b[5], k) * lerp(1.85, 1.2, this.night);
    this.hemi.color.copy(u.uZen.value).lerp(new THREE.Color('#fff'), 0.45);
    const f = this.scene.fog;
    f.color.lerpColors(a[6], b[6], k);
    grey(f.color, gloom * 0.7);
    f.far = lerp(680, 330, rain);
    f.near = lerp(80, 20, rain);
    this.exposure = lerp(a[7], b[7], k) * lerp(1.2, 1, this.night);
    // тень следует за игроком с шагом в тексель — без мерцания
    const step = ((this.range * 2) / this.sun.shadow.mapSize.x) * 4,
      fx = Math.round(focus.x / step) * step,
      fz = Math.round(focus.z / step) * step;
    this.sun.target.position.set(fx, 0, fz);
    this.sun.position.set(fx, 0, fz).addScaledVector(u.uSun.value, 200);
    this.sun.target.updateMatrixWorld();
    this.envTimer -= dt;
    if (
      (Math.abs(this.hour - this.envHour) > 0.35 || Math.abs(this.cloud - this.envCloud) > 0.08) &&
      this.envTimer <= 0
    )
      this.refreshEnv();
  }
  refreshEnv() {
    this.envTimer = 2;
    this.envHour = this.hour;
    this.envCloud = this.cloud;
    this.envBox.color.copy(this.u.uHor.value).multiplyScalar(0.34);
    this.envGround.material.color.copy(this.u.uHor.value).multiplyScalar(0.16);
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 1000);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = lerp(1.3, 1, this.night);
  }
}
