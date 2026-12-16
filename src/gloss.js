// «Масло»: живые отражения улицы в кузовах и окнах, микрорельеф вблизи, потёки и грязь на стенах.
import * as THREE from 'three';
import { wet } from './wet.js';
import { makeRng, tileNoise } from './util.js';

const blank = new THREE.WebGLCubeRenderTarget(1);
export const gloss = {
  uCube: { value: blank.texture },
  uCubeOn: { value: 0 },
  uDetail: { value: null },
  uDay: { value: 1 }, // сколько дневного света попадает в комнаты
};

/** Мелкозернистая текстура для крупного плана: RG — наклон нормали, B — зерно, A — крупные крапинки. */
export function initDetail() {
  const n = 512,
    rng = makeRng(771),
    a = tileNoise(n, 64, 3, 772, 0.7),
    b = tileNoise(n, 170, 2, 773, 0.8),
    H = new Float32Array(n * n),
    P = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) H[i] = a[i] * 0.6 + b[i] * 0.4;
  // камешки: настоящие выпуклые бугорки
  for (let k = 0; k < 5200; k++) {
    const x = rng.int(0, n - 1),
      y = rng.int(0, n - 1),
      r = rng.range(1.5, 5),
      v = rng.range(0.12, 0.42),
      q = Math.ceil(r);
    for (let j = -q; j <= q; j++)
      for (let i = -q; i <= q; i++) {
        const d = (i * i + j * j) / (r * r);
        if (d >= 1) continue;
        const o = ((y + j + n) % n) * n + ((x + i + n) % n);
        H[o] = Math.max(H[o], 0.42 + v * Math.sqrt(1 - d));
        P[o] = v * 2;
      }
  }
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x,
        dx = H[y * n + ((x + 1) % n)] - H[y * n + ((x + n - 1) % n)],
        dy = H[((y + 1) % n) * n + x] - H[((y + n - 1) % n) * n + x];
      data[i * 4] = Math.max(0, Math.min(255, 127.5 - dx * 330));
      data[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 - dy * 330));
      data[i * 4 + 2] = Math.max(0, Math.min(255, H[i] * 255));
      data[i * 4 + 3] = P[i] * 255;
    }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  gloss.uDetail.value = t;
}

const VERT = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGP; varying vec3 vGN;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      { vec4 gq=vec4(transformed,1.); vec3 gn=objectNormal;
      #ifdef USE_INSTANCING
        gq=instanceMatrix*gq; gn=mat3(instanceMatrix)*gn;
      #endif
      vGP=(modelMatrix*gq).xyz; vGN=mat3(modelMatrix)*gn; }`,
    );
};
const HEAD = `
varying vec3 vGP; varying vec3 vGN; uniform samplerCube uCube; uniform float uCubeOn,uWet,uRain; uniform sampler2D uDetail,uPuddle;
vec3 liveEnv(vec3 n,float lod){ vec3 v=normalize(vGP-cameraPosition); vec3 r=reflect(v,n); return min(textureLod(uCube,r,lod).rgb,vec3(6.)); }
float fres(vec3 n,float b,float p){ float c=clamp(dot(normalize(cameraPosition-vGP),n),0.,1.); return b+(1.-b)*pow(1.-c,p); }
`;

/** Лаковая поверхность: отражает живую улицу, с металлической крошкой. */
export function oily(mat, { base = 0.07, power = 4, flake = 0, rough = 0 } = {}) {
  const U = { uOB: { value: base }, uOP: { value: power }, uFl: { value: flake }, uOR: { value: rough } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, gloss, { uWet: wet.uWet, uRain: wet.uRain, uPuddle: wet.uPuddle }, U);
    VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uOB,uOP,uFl,uOR;' + HEAD)
      .replace(
        '#include <opaque_fragment>',
        `if(uCubeOn>.5){ vec3 wn=normalize(inverseTransformDirection(normal,viewMatrix));
          float f=fres(wn,uOB,uOP); vec3 env=liveEnv(wn,uOR);
          if(uFl>0.){ vec2 q=gl_FragCoord.xy; float s=fract(sin(dot(floor(q*.5),vec2(12.9898,78.233)))*43758.5453); outgoingLight*=1.+uFl*(s-.5); }
          outgoingLight=mix(outgoingLight,env,clamp(f,0.,.94)); 
          #ifdef USE_TRANSMISSION
          #endif
          diffuseColor.a=mix(diffuseColor.a,1.,f*.75); }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'oily';
  return mat;
}

/** Комната за стеклом: луч взгляда пересекает стены, пол и потолок коробки — видно настоящую глубину. */
const ROOM = `
float rh(vec2 p){ p=fract(p*vec2(127.31,311.7)); p+=dot(p,p+34.5); return fract(p.x*p.y); }
vec3 roomAt(vec2 uv,vec2 size,vec3 v,vec3 n){
  vec2 id=floor(uv), f=fract(uv); vec3 T=normalize(cross(vec3(0.,1.,0.),n));
  vec3 d=vec3(dot(v,T),v.y,-dot(v,n)); d.z=max(d.z,.02); float D=3.6+rh(id+7.)*1.6;
  vec3 b=vec3(size,D), p=vec3(f*size,0.);
  vec3 t=(step(0.,d)*b-p)/(d+sign(d)*1e-4+step(abs(d),vec3(1e-5))*1e-4);
  float m=min(t.x,min(t.y,t.z)); vec3 q=p+d*m; float h1=rh(id), h2=rh(id+3.3), h3=rh(id+9.1);
  vec3 wall=mix(vec3(.62,.5,.36),vec3(.42,.5,.52),h1); wall=mix(wall,vec3(.66,.42,.36),step(.8,h2)); vec3 c;
  if(m==t.y){ c=d.y>0.?vec3(.78,.75,.7):mix(vec3(.3,.17,.09),vec3(.4,.3,.2),step(.5,fract(q.x*2.5)))*(h3>.5?1.:.8); }
  else { vec2 w=m==t.z?q.xy:q.zy; c=wall*(.93+.07*step(.5,fract(w.x*3.)));
    float ww=m==t.z?size.x:D; vec2 o=vec2(ww*(.25+.4*h2),0.);
    if(w.y<.12) c*=.5;
    vec2 a=abs(w-vec2(o.x,.75+h3*.3)); if(a.x<.55+h1*.3&&a.y<.75+h3*.3&&m==t.z){ c=mix(vec3(.2,.1,.05),vec3(.34,.2,.11),step(.04,abs(fract(w.x*1.6)-.5))); if(h1>.5) c=mix(c,vec3(rh(floor(w*vec2(9.,3.))),rh(floor(w*vec2(9.,3.))+5.),.3)*.6,step(.3,fract(w.y*3.))); }
    vec2 e=abs(w-vec2(ww*.78,1.75)); if(e.x<.28&&e.y<.2) c=e.x<.24&&e.y<.16?vec3(h1,h2,h3)*.6+.1:vec3(.15,.1,.06); }
  vec3 L=vec3(size.x*.5,size.y-.45,D*.5); float l=1.1/(.55+dot(q-L,q-L)*.32);
  float g=dot(normalize(L-p),normalize(d)); c=c*(.35+l); c+=vec3(1.,.8,.5)*smoothstep(.9985,.9995,g)*2.;
  return c*mix(1.,.55,q.z/D);
}
`;
/** Стены, бетон, дерево: зерно вблизи, неровный тон, грязь у земли, мокрые потёки, окна с отражением улицы. */
export function weather(mat, { scale = 1.3, bump = 0.55, dirt = 1, cells = [0, 0, 1, 1] } = {}) {
  const U = {
    uDS: { value: scale },
    uDB: { value: bump },
    uDirt: { value: dirt },
    uCell: { value: new THREE.Vector4(...cells) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, gloss, { uWet: wet.uWet, uRain: wet.uRain, uPuddle: wet.uPuddle }, U);
    VERT(sh);
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uDS,uDB,uDirt,uDay; uniform vec4 uCell; vec4 gDet; float gNear,gStreak,gWin,gDark; vec3 gAx;' +
          HEAD +
          ROOM,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        gDark=smoothstep(.2,.07,dot(diffuseColor.rgb,vec3(.33)));
        { vec3 an=abs(normalize(vGN)); gAx=an.y>.6?vec3(0.,1.,0.):an.x>an.z?vec3(1.,0.,0.):vec3(0.,0.,1.);
          vec2 u=gAx.y>.5?vGP.xz:gAx.x>.5?vGP.zy:vGP.xy; gNear=smoothstep(26.,5.,distance(cameraPosition,vGP));
          gDet=texture2D(uDetail,u*uDS); float lum=dot(diffuseColor.rgb,vec3(.33));
          diffuseColor.rgb*=1.+(gDet.b-.55)*.7*gNear;
          float m=texture2D(uPuddle,u/23.).g, m2=texture2D(uPuddle,vec2(u.x/5.,u.y/61.)).b;
          diffuseColor.rgb*=.8+.4*m;
          gStreak=gAx.y>.5?1.:smoothstep(.38,.82,m2);
          float low=gAx.y>.5?0.:smoothstep(1.9,.1,vGP.y+(m2-.5)*1.6);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.5,.45,.39),low*.75*uDirt);
          diffuseColor.rgb*=1.-gStreak*(1.-gAx.y)*.13*uDirt; diffuseColor.rgb*=mix(1.,.72,uRain*(.6+.4*gStreak)); }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        gWin=smoothstep(.24,.1,roughnessFactor); roughnessFactor=mix(roughnessFactor,max(.2,roughnessFactor*.45),(1.-gWin)*(.3*uWet*gStreak+.55*uRain)*step(.01,roughnessFactor));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        { vec2 q=(gDet.rg-.5)*uDB*gNear*(1.-gWin); vec3 o=gAx.y>.5?vec3(q.x,0.,q.y):gAx.x>.5?vec3(0.,q.y,q.x):vec3(q,0.); normal=normalize(normal+(viewMatrix*vec4(o,0.)).xyz); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#ifdef USE_MAP
        if(uCell.x>.5&&gWin>.01&&gDark>.01&&gAx.y<.5){ float far=smoothstep(170.,90.,distance(cameraPosition,vGP)); if(far>0.){ float lit=dot(totalEmissiveRadiance,vec3(.4)); vec3 rc=roomAt(vMapUv*uCell.xy,uCell.zw,normalize(vGP-cameraPosition),normalize(vGN)); outgoingLight=mix(outgoingLight,rc*(uDay*.2+lit*1.5),gWin*gDark*far*.92); } }
        #endif
        if(uCubeOn>.5&&gWin>.01){ vec3 wn=normalize(mix(normalize(vGN),inverseTransformDirection(normal,viewMatrix),.1)); outgoingLight=mix(outgoingLight,liveEnv(wn,1.2),gWin*fres(wn,.2,3.)*.85); }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'weather';
  return mat;
}

/** Кубическая камера, которая едет с игроком: каждый кадр обновляется одна-две грани. */
export class LiveCube {
  constructor(size = 128) {
    const mk = () =>
      new THREE.WebGLCubeRenderTarget(size, {
        type: THREE.HalfFloatType,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
    this.rt = [mk(), mk()];
    this.cams = this.rt.map((r) => {
      const c = new THREE.CubeCamera(0.3, 260, r);
      c.layers.enable(1);
      c.children.forEach((k) => k.layers.enable(1));
      return c;
    });
    this.back = 0;
    this.face = 0;
    this.enabled = true;
    this.ready = false;
  }
  render(r, scene, pos, count = 1) {
    if (!this.enabled) {
      gloss.uCubeOn.value = 0;
      return;
    }
    const keep = r.getRenderTarget(),
      au = r.shadowMap.autoUpdate,
      rf = wet.uReflOn.value;
    r.shadowMap.autoUpdate = false;
    wet.uReflOn.value = 0;
    if (!this.ready) count = 6;
    for (let k = 0; k < count; k++) {
      const c = this.cams[this.back],
        t = this.rt[this.back];
      if (!this.face) {
        c.position.copy(pos);
        if (c.coordinateSystem !== r.coordinateSystem) {
          c.coordinateSystem = r.coordinateSystem;
          c.updateCoordinateSystem();
        }
        c.updateMatrixWorld(true);
      }
      t.texture.generateMipmaps = this.face === 5;
      r.setRenderTarget(t, this.face);
      r.clear();
      r.render(scene, c.children[this.face]);
      if (++this.face > 5) {
        this.face = 0;
        gloss.uCube.value = t.texture;
        gloss.uCubeOn.value = 1;
        this.back ^= 1;
        this.ready = true;
      }
    }
    r.setRenderTarget(keep);
    r.shadowMap.autoUpdate = au;
    wet.uReflOn.value = rf;
  }
}
