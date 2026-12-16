// Киношная картинка: затенение в углах, лучи солнца сквозь дома, цветокор, резкость, виньетка и зерно.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms, fragmentShader) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VS,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

/** Рисует сцену и сразу добавляет контактные тени и солнечные лучи. */
export class ScenePass extends Pass {
  constructor(scene, cam) {
    super();
    this.scene = scene;
    this.cam = cam;
    this.taps = 10;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.u = {
      tD: { value: this.rt.depthTexture },
      tC: { value: this.rt.texture },
      uP: { value: new THREE.Matrix4() },
      uPI: { value: new THREE.Matrix4() },
      uRes: { value: new THREE.Vector2(4, 4) },
      uSunP: { value: new THREE.Vector3() },
      uRays: { value: 0 },
      uAO: { value: new THREE.Vector2(0.95, 0.2) }, // радиус и сила затенения
    };
    this.ao = new FullScreenQuad(
      mat(
        this.u,
        /* glsl */ `varying vec2 vUv; uniform sampler2D tD,tC; uniform mat4 uP,uPI; uniform vec2 uRes; uniform vec3 uSunP; uniform float uRays; uniform vec2 uAO;
        vec3 vp(vec2 u){ u=(floor(u*uRes*2.-.01)+.5)/(uRes*2.); float d=texture2D(tD,u).r; vec4 p=uPI*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }
        float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
        void main(){ float d0=texture2D(tD,vUv).r; float ao=1.; float r0=ign(gl_FragCoord.xy);
          if(d0<.99999){ vec3 p=vp(vUv); vec2 e=1./uRes;
            vec3 a=vp(vUv+vec2(e.x,0.))-p,b=p-vp(vUv-vec2(e.x,0.)),c=vp(vUv+vec2(0.,e.y))-p,d=p-vp(vUv-vec2(0.,e.y));
            vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
            float occ=0.; float R=uAO.x; float sc=R*uP[1][1]*.5/-p.z; sc=min(sc,.16);
            for(int i=0;i<12;i++){ float k=(float(i)+r0)/12.; float an=(float(i)*2.39996+r0*6.2831); vec2 o=vec2(cos(an)*uP[0][0]/uP[1][1],sin(an))*sc*k;
              vec3 q=vp(vUv+o)-p; float l=dot(q,q); occ+=max(0.,dot(q,n)-.02+p.z*.0012)/(l+.03)*smoothstep(R*R*2.4,0.,l); }
            ao=clamp(1.-occ*uAO.y,0.,1.); ao=mix(ao,1.,smoothstep(45.,110.,-p.z)); }
          float ray=0.; if(uRays>.001){ vec2 dl=(uSunP.xy-vUv)/22.; vec2 u=vUv+dl*r0; float w=1.;
            for(int i=0;i<22;i++){ float z=texture2D(tD,clamp(u,0.,1.)).r; if(z>.99999){ vec3 c=texture2D(tC,clamp(u,0.,1.)).rgb; ray+=w*min(dot(c,vec3(.3,.5,.2)),3.); } u+=dl; w*=.955; } ray/=22.; }
          gl_FragColor=vec4(ao,ray,0.,1.); }`,
      ),
    );
    this.mix = new FullScreenQuad(
      mat(
        { ...this.u, tA: { value: this.half.texture }, uSunC: { value: new THREE.Color() } },
        /* glsl */ `varying vec2 vUv; uniform sampler2D tC,tA,tD; uniform vec2 uRes; uniform float uRays; uniform vec3 uSunP,uSunC;
        void main(){ vec3 c=texture2D(tC,vUv).rgb; vec2 s=vec2(0.); for(int i=0;i<4;i++) for(int j=0;j<4;j++) s+=texture2D(tA,vUv+(vec2(float(i),float(j))-1.5)/uRes).rg; s/=16.;
          float l=dot(c,vec3(.3,.6,.1)); float a=mix(s.r,1.,smoothstep(.9,2.6,l)*.8); c*=mix(vec3(a*a*.35+a*.65),vec3(1.),0.)*mix(vec3(1.04,1.,.96),vec3(1.),a);
          float fall=smoothstep(1.25,.0,distance(vUv,uSunP.xy)); c+=uSunC*s.g*uRays*(.25+.75*fall);
          gl_FragColor=vec4(min(c,vec3(60.)),1.); }`,
      ),
    );
  }
  setSize(w, h) {
    this.rt.setSize(w, h);
    const a = Math.max(2, w >> 1),
      b = Math.max(2, h >> 1);
    this.half.setSize(a, b);
    this.u.uRes.value.set(a, b);
  }
  sun(dir, color, power) {
    const v = dir.clone().multiplyScalar(900).add(this.cam.position).project(this.cam),
      f = new THREE.Vector3();
    this.cam.getWorldDirection(f);
    const k = THREE.MathUtils.smoothstep(f.dot(dir), 0.15, 0.6);
    this.u.uSunP.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, 0);
    this.u.uRays.value = k * power;
    this.mix.material.uniforms.uSunC.value.copy(color);
  }
  render(r, write) {
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, this.cam);
    this.u.uP.value.copy(this.cam.projectionMatrix);
    this.u.uPI.value.copy(this.cam.projectionMatrixInverse);
    r.setRenderTarget(this.half);
    this.ao.render(r);
    r.setRenderTarget(this.renderToScreen ? null : write);
    this.mix.render(r);
  }
}

/** Финальный цветокор поверх готовой картинки. */
export class GradePass extends Pass {
  constructor() {
    super();
    this.u = {
      tC: { value: null },
      uT: { value: 0 },
      uRes: { value: new THREE.Vector2(4, 4) },
      uSpeed: { value: 0 },
      uNight: { value: 0 },
    };
    this.q = new FullScreenQuad(
      mat(
        this.u,
        /* glsl */ `varying vec2 vUv; uniform sampler2D tC; uniform float uT,uSpeed,uNight; uniform vec2 uRes;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)+uT); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        void main(){ vec2 e=1./uRes, o=vUv-.5; float r=dot(o,o);
          vec3 c=texture2D(tC,vUv).rgb;
          vec3 bl=(texture2D(tC,vUv+vec2(e.x,0.)).rgb+texture2D(tC,vUv-vec2(e.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,e.y)).rgb+texture2D(tC,vUv-vec2(0.,e.y)).rgb)*.25;
          vec3 sh=c+clamp((c-bl)*.55,-.07,.07);
          if(uSpeed>.01){ vec3 s=vec3(0.); float k=uSpeed*.07*smoothstep(.06,.4,r); for(int i=0;i<6;i++) s+=texture2D(tC,vUv-o*k*float(i)/3.).rgb; sh=mix(sh,s/6.,smoothstep(.05,.16,r)*uSpeed); }
          vec2 ca=o*r*.006; sh.r=mix(sh.r,texture2D(tC,vUv+ca).r,smoothstep(.08,.3,r)); sh.b=mix(sh.b,texture2D(tC,vUv-ca).b,smoothstep(.08,.3,r));
          c=clamp(sh,0.,1.);
          float l=dot(c,vec3(.2126,.7152,.0722));
          c=mix(c,c*c*(3.-2.*c),.34);
          c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.17);
          c+=mix(vec3(-.012,.004,.022),vec3(.026,.008,-.022),smoothstep(.12,.75,l))*(1.-.4*uNight);
          c*=1.-smoothstep(.16,.62,r)*.42;
          c+=(h(gl_FragCoord.xy)-.5)*.018;
          gl_FragColor=vec4(c,1.); }`,
      ),
    );
  }
  setSize(w, h) {
    this.u.uRes.value.set(w, h);
  }
  render(r, write, read) {
    this.u.tC.value = read.texture;
    r.setRenderTarget(this.renderToScreen ? null : write);
    this.q.render(r);
  }
}
