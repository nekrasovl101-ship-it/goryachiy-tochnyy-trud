// Мокрый город: лужи с настоящим зеркальным отражением, рябь, круги от капель, блеск асфальта.
import * as THREE from 'three';
import { puddleMask, PUDDLE_TILE, PUDDLE_N } from './textures.js';
import { smooth } from './util.js';
import { gloss } from './gloss.js';

export const wet = {
  uRefl: { value: null },
  uReflMat: { value: new THREE.Matrix4() },
  uPuddle: { value: null },
  uTime: { value: 0 },
  uWet: { value: 0.55 },
  uRain: { value: 0 },
  uReflOn: { value: 1 },
  uLevel: { value: 0.5 },
};
let depthMap = null;

export function initWet() {
  const p = puddleMask();
  wet.uPuddle.value = p.texture;
  depthMap = p.depth;
}

// Дороги повторяются с шагом 84 м — у бордюров вода собирается охотнее.
const curbBoost = (x, z) => {
  const f = (v) => {
    const m = Math.abs(((((v + 42) % 84) + 84) % 84) - 42);
    return m < 7.2 ? smooth(3.8, 6.6, m) : 0;
  };
  return Math.max(f(x), f(z)) * 0.075;
};
/** Глубина лужи в точке мира 0..1 — той же формулой, что и в шейдере. */
export function puddleAt(x, z) {
  const n = PUDDLE_N,
    i = ((Math.floor((x / PUDDLE_TILE) * n) % n) + n) % n,
    j = ((Math.floor((z / PUDDLE_TILE) * n) % n) + n) % n;
  return smooth(1 - wet.uLevel.value, 1 - wet.uLevel.value + 0.07, depthMap[j * n + i] + curbBoost(x, z));
}

const HEAD = /* glsl */ `
uniform sampler2D uRefl, uPuddle; uniform mat4 uReflMat; uniform sampler2D uDetail; uniform float uTime, uWet, uRain, uReflOn, uLevel, uPudAmt;
varying vec3 vWP; float gP,gNr; vec2 gRip; vec4 gDt;
float curbF(float v){ float m=abs(mod(v+42.,84.)-42.); return m<7.2?smoothstep(3.8,6.6,m):0.; }
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 drops(vec2 p){ vec2 r=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(k==0?1.3:2.1)+float(k)*7.3; vec2 c=floor(q),f=fract(q)-.5; float h=hash21(c+float(k)*13.); float t=fract(uTime*(.7+h*.5)+h*9.); vec2 o=f-(vec2(hash21(c+3.1),hash21(c+5.7))-.5)*.5; float d=length(o); r+=normalize(o+1e-4)*sin((d-t*.5)*42.)*smoothstep(.09,0.,abs(d-t*.5))*(1.-t); } return r; }
`;

/** Добавляет материалу лужи и мокрый блеск. amount — сколько луж на этой поверхности. */
export function wetify(mat, amount = 1, breakTiling = false) {
  const amt = { value: amount };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wet, { uPudAmt: amt, uDetail: gloss.uDetail });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;',
      );
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD);
    f = f.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      ${breakTiling ? `{ vec3 alt=texture2D(map,vMapUv*.37+.31).rgb; float bm=texture2D(uPuddle,vWP.xz/61.).g; diffuseColor.rgb=mix(diffuseColor.rgb,alt,smoothstep(.35,.65,bm)*.7); diffuseColor.rgb*=.8+.45*texture2D(uPuddle,vWP.xz/210.).r; }` : ''}
      gNr=smoothstep(24.,4.,distance(cameraPosition,vWP)); gDt=texture2D(uDetail,vWP.xz*1.15); diffuseColor.rgb*=1.+((gDt.b-.55)*.95+gDt.a*.22)*gNr;
      { float d=texture2D(uPuddle,vWP.xz/${PUDDLE_TILE.toFixed(1)}).r+max(curbF(vWP.x),curbF(vWP.z))*.075;
        float th=1.-uLevel; gP=smoothstep(th,th+.07,d)*uPudAmt; float damp=smoothstep(th-.16,th,d);
        diffuseColor.rgb*=mix(1.,.52,max(damp*.8,uWet*.75)); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.56,.55),gP);
        vec2 a=texture2D(uPuddle,vWP.xz/7.+uTime*vec2(.013,.009)).gb-.5, b=texture2D(uPuddle,vWP.xz/4.3-uTime*vec2(.011,.016)).gb-.5; gRip=(a+b)*.11*mix(.22,1.,uRain)*smoothstep(95.,12.,distance(cameraPosition,vWP)); if(uRain>.01) gRip+=drops(vWP.xz*1.6)*.17*uRain; }`,
    );
    f = f.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor*mix(1.,.42,uWet),.05,gP);',
    );
    f = f.replace(
      '#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n { vec2 q=(gDt.rg-.5)*.8*gNr; normal=normalize(normal+(viewMatrix*vec4(q.x,0.,q.y,0.)).xyz); }\n normal=normalize(mix(normal,normalize((viewMatrix*vec4(gRip.x,1.,gRip.y,0.)).xyz),gP));',
    );
    f = f.replace(
      '#include <opaque_fragment>',
      `
      if(uReflOn>.5){ vec4 rc=uReflMat*vec4(vWP.x,0.,vWP.z,1.); vec2 ruv=rc.xy/rc.w; vec3 V=normalize(cameraPosition-vWP); float g=1.-clamp(V.y,0.,1.);
        float F=.07+.9*pow(g,3.2); vec3 sharpR=texture2D(uRefl,ruv+gRip*.22).rgb; outgoingLight=mix(outgoingLight,sharpR*.94,gP*F);
        
        // масляная плёнка: радужные разводы на лужах
        float oil=smoothstep(.5,.66,texture2D(uPuddle,vWP.xz/19.+gRip*.4).g); float th2=texture2D(uPuddle,vWP.xz/3.7+gRip*.5+uTime*.004).b*3.4+g*1.6;
        vec3 film=.5+.5*cos(6.2831*(th2*vec3(1.,1.23,1.52)+vec3(0.,.33,.62))); float lr=dot(sharpR,vec3(.33)); outgoingLight+=(film-.42)*oil*gP*(.02+.2*lr)*(1.-pow(g,2.));
        // масляный блеск асфальта: отражения вытягиваются к зрителю
        float sheen=uWet*(1.-gP)*(.02+.8*pow(g,3.2))*uPudAmt; if(sheen>.004){ vec2 j=normal.xz*.016; vec3 br=textureLod(uRefl,ruv+j,2.6).rgb*.4+textureLod(uRefl,ruv+j+vec2(0.,.025),3.4).rgb*.35+textureLod(uRefl,ruv+j+vec2(0.,.06),4.2).rgb*.25; outgoingLight=mix(outgoingLight,br,min(sheen,.62)*(.65+.35*gDt.b)); } }
      #include <opaque_fragment>`,
    );
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'wet' + breakTiling;
  return mat;
}

/** Рендер сцены, отражённой относительно земли (y = 0). */
export class GroundReflection {
  constructor(renderer, size = 768) {
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.set(0);
    this.rt = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    wet.uRefl.value = this.rt.texture;
    this.enabled = true;
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  }
  resize(w, h, k) {
    this.rt.setSize(Math.max(64, (w * k) | 0), Math.max(64, (h * k) | 0));
  }
  render(renderer, scene, camera) {
    wet.uReflOn.value = this.enabled ? 1 : 0;
    if (!this.enabled) return;
    const c = this.cam,
      e = camera.matrixWorld.elements;
    c.position.set(e[12], -e[13], e[14]);
    const d = new THREE.Vector3(-e[8], e[9], -e[10]);
    c.up.set(0, 1, 0);
    c.lookAt(c.position.clone().add(d));
    c.fov = camera.fov;
    c.aspect = camera.aspect;
    c.near = camera.near;
    c.far = 240;
    c.updateProjectionMatrix(); // дальше 240 м в лужах всё равно ничего не разглядеть
    c.updateMatrixWorld();
    wet.uReflMat.value.copy(this.bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const old = renderer.getRenderTarget(),
      sh = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(old);
    renderer.shadowMap.autoUpdate = sh;
  }
}
