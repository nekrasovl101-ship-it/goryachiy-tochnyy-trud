// Частицы: брызги, дым, пар, огонь, искры, монеты; дождь; следы шин; предметы, которые можно сбить.
import * as THREE from 'three';
import { softDot } from './textures.js';
import { clamp, TAU } from './util.js';

export class Particles {
  constructor(scene, max = 2600) {
    this.max = max;
    this.i = 0;
    this.life = new Float32Array(max);
    this.age = new Float32Array(max);
    this.v = new Float32Array(max * 3);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.a0 = new Float32Array(max);
    const g = (this.geo = new THREE.BufferGeometry());
    this.p = new Float32Array(max * 3).fill(-99);
    this.c = new Float32Array(max * 4);
    this.s = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1));
    this.u = {
      uM: { value: softDot(true) },
      uD: { value: softDot(false) },
      uH: { value: 800 },
      uL: { value: 1 },
    };
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.u,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader:
        'attribute vec4 aC; attribute float aS; varying vec4 vC; varying float vK; uniform float uH; void main(){ vC=aC; vK=step(aS,0.); vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(abs(aS)*uH/max(.5,-p.z),420.); }',
      fragmentShader:
        'uniform sampler2D uM,uD; uniform float uL; varying vec4 vC; varying float vK; void main(){ float a=vK>.5?texture2D(uD,gl_PointCoord).a:texture2D(uM,gl_PointCoord).a; float add=step(1.5,vC.a); float al=a*(add>.5?vC.a-2.:vC.a); if(al<.004) discard; vec3 c=vC.rgb*(add>.5?1.:uL); gl_FragColor=vec4(c*al,add>.5?0.:al); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }',
    });
    this.mesh = new THREE.Points(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    scene.add(this.mesh);
  }
  reset() {
    this.age.fill(1e9);
    this.p.fill(-99);
    this.c.fill(0);
  }
  /** size<0 — гладкая капля, >0 — клубы; glow — сложение цвета (огонь, искры). */
  emit(
    x,
    y,
    z,
    vx,
    vy,
    vz,
    { life = 1, size = 0.5, color = [1, 1, 1], a = 0.6, g = 0, drag = 1, grow = 0, glow = false },
  ) {
    const i = (this.i = (this.i + 1) % this.max);
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.life[i] = life;
    this.age[i] = 0;
    this.s[i] = size;
    this.c.set([...color, a], i * 4);
    this.a0[i] = glow ? -a : a;
    this.grav[i] = g;
    this.drag[i] = drag;
    this.grow[i] = grow;
  }
  update(dt, light) {
    this.u.uL.value = light;
    const { p, v, c, s } = this;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) {
        if (c[i * 4 + 3]) c[i * 4 + 3] = 0;
        continue;
      }
      this.age[i] += dt;
      const k = i * 3,
        q = Math.exp(-this.drag[i] * dt);
      v[k] *= q;
      v[k + 2] *= q;
      v[k + 1] = v[k + 1] * q - this.grav[i] * dt;
      p[k] += v[k] * dt;
      p[k + 1] += v[k + 1] * dt;
      p[k + 2] += v[k + 2] * dt;
      if (this.grav[i] > 4 && p[k + 1] < 0.02) this.age[i] = this.life[i];
      s[i] += Math.sign(s[i]) * this.grow[i] * dt;
      const t = clamp(this.age[i] / this.life[i]),
        f = Math.min(1, t * 8) * (1 - t),
        A = this.a0[i];
      c[i * 4 + 3] = t >= 1 ? 0 : A < 0 ? 2 - A * f : A * f;
    }
    for (const n of ['position', 'aC', 'aS']) this.geo.attributes[n].needsUpdate = true;
  }
  splash(x, z, vx, vz, power) {
    const n = Math.ceil(power * 7);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        k = Math.random();
      this.emit(
        x + Math.cos(a) * 0.2,
        0.06,
        z + Math.sin(a) * 0.2,
        vx * 0.35 + Math.cos(a) * (1 + 2 * k) * power,
        (1.6 + 3 * Math.random()) * power,
        vz * 0.35 + Math.sin(a) * (1 + 2 * k) * power,
        { life: 0.75, size: -(0.025 + 0.045 * k), color: [0.66, 0.72, 0.78], a: 0.5, g: 11, drag: 0.5 },
      );
    }
    if (power > 0.5)
      this.emit(x, 0.3, z, vx * 0.25, 0.7, vz * 0.25, {
        life: 0.65,
        size: 0.8,
        color: [0.75, 0.8, 0.85],
        a: 0.22,
        grow: 2.6,
        drag: 2,
      });
  }
  smoke(x, y, z, a = 0.28) {
    this.emit(x, y, z, (Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9, {
      life: 1.4,
      size: 0.6,
      color: [0.72, 0.72, 0.74],
      a,
      grow: 1.7,
      drag: 1.2,
    });
  }
  sparks(x, y, z, n = 14) {
    for (let i = 0; i < n; i++)
      this.emit(x, y, z, (Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 8, {
        life: 0.45,
        size: -0.09,
        color: [5, 2.6, 0.7],
        a: 1,
        g: 10,
        drag: 0.6,
        glow: true,
      });
  }
  coins(x, y, z, n = 16) {
    for (let i = 0; i < n; i++)
      this.emit(x, y, z, (Math.random() - 0.5) * 5, 3 + Math.random() * 4, (Math.random() - 0.5) * 5, {
        life: 1,
        size: -0.2,
        color: [2.4, 1.6, 0.3],
        a: 0.95,
        g: 10,
        drag: 0.4,
        glow: true,
      });
  }
}

export class Rain {
  constructor(scene, n = 5200) {
    const p = new Float32Array(n * 6),
      k = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random(),
        y = Math.random(),
        z = Math.random();
      p.set([x, y, z, x, y, z], i * 6);
      k[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(k, 1));
    this.u = { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uA: { value: 0 } };
    this.m = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader:
          'attribute float aK; uniform float uT; uniform vec3 uC; varying float vA; void main(){ vec3 b=vec3(46.,24.,46.); vec3 p=position*b; p.y-=uT*21.; p.x+=uT*1.8; p=mod(p-uC,b)-b*.5+uC; p.y+=aK*.62; p.x-=aK*.05; vA=aK; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
        fragmentShader:
          'uniform float uA; varying float vA; void main(){ gl_FragColor=vec4(.76,.82,.9,uA*.34*(1.-vA*.8)); }',
      }),
    );
    this.m.frustumCulled = false;
    this.m.renderOrder = 19;
    this.m.layers.set(1);
    scene.add(this.m);
  }
  update(dt, cam, a) {
    this.u.uT.value += dt;
    this.u.uC.value.copy(cam);
    this.u.uA.value = a;
    this.m.visible = a > 0.02;
  }
}

export class SkidMarks {
  constructor(scene, n = 900) {
    this.n = n;
    this.i = 0;
    const g = (this.g = new THREE.BufferGeometry());
    this.p = new Float32Array(n * 12);
    this.a = new Float32Array(n * 4);
    const ix = [];
    for (let i = 0; i < n; i++) {
      const o = i * 4;
      ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 1));
    g.setIndex(ix);
    this.m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        vertexShader:
          'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(.012,.012,.014,vA); }',
      }),
    );
    this.m.frustumCulled = false;
    this.m.layers.set(1);
    this.m.renderOrder = 3;
    scene.add(this.m);
    this.last = [null, null, null, null];
  }
  mark(w, x, y, z, rx, rz, on) {
    const L = this.last[w];
    if (!on) {
      this.last[w] = null;
      return;
    }
    const cur = [x - rx * 0.09, y + 0.02, z - rz * 0.09, x + rx * 0.09, y + 0.02, z + rz * 0.09];
    if (L) {
      if (Math.hypot(x - L.x, z - L.z) < 0.25) return;
      const i = (this.i = (this.i + 1) % this.n);
      this.p.set([...L.c, ...cur], i * 12);
      this.a.set([0.5, 0.5, 0.5, 0.5], i * 4);
      this.g.attributes.position.needsUpdate = this.g.attributes.aA.needsUpdate = true;
    }
    this.last[w] = { x, z, c: cur };
  }
}

/** Конусы, ящики, мешки: разлетаются от удара машиной. */
export class Junk {
  constructor(scene, city) {
    this.scene = scene;
    this.city = city;
    this.list = [];
    const M = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const cone = () => {
      const g = new THREE.Group(),
        a = new THREE.Mesh(
          (this.gc = this.gc || new THREE.ConeGeometry(0.17, 0.62, 16).translate(0, 0.35, 0)),
          (this.mo = this.mo || M('#f0561a', 0.5)),
        ),
        b = new THREE.Mesh(
          (this.gb = this.gb || new THREE.CylinderGeometry(0.1, 0.13, 0.13, 16).translate(0, 0.33, 0)),
          (this.mw = this.mw || M('#f5f5f0', 0.4)),
        ),
        c = new THREE.Mesh(
          (this.gs = this.gs || new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.025, 0)),
          this.mo,
        );
      g.add(a, b, c);
      return g;
    };
    const box = () =>
      new THREE.Mesh(
        (this.g1 = this.g1 || new THREE.BoxGeometry(0.62, 0.5, 0.5).translate(0, 0.25, 0)),
        (this.mb = this.mb || M('#b98d58', 0.95)),
      );
    const bag = () => {
      const m = new THREE.Mesh(
        (this.g2 =
          this.g2 || new THREE.SphereGeometry(0.34, 12, 8).scale(1, 0.8, 0.95).translate(0, 0.26, 0)),
        (this.mk = this.mk || M('#16171a', 0.35)),
      );
      return m;
    };
    this.make = { cone, box, bag };
  }
  add(kind, x, z) {
    const m = this.make[kind]();
    m.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
    });
    const y = this.city.ground(x, z);
    m.position.set(x, y, z);
    m.rotation.y = Math.random() * 6;
    this.scene.add(m);
    this.list.push({
      m,
      v: new THREE.Vector3(),
      w: new THREE.Vector3(),
      awake: false,
      t: 0,
      home: [x, y, z],
    });
  }
  hit(car, onHit) {
    for (const j of this.list) {
      const p = j.m.position,
        dx = p.x - car.x,
        dz = p.z - car.z;
      if (Math.abs(dx) > 5 || Math.abs(dz) > 5 || p.y > 1.3) continue;
      const s = Math.sin(car.h),
        c = Math.cos(car.h),
        f = dx * s + dz * c,
        r = dx * c - dz * s;
      if (Math.abs(f) < car.spec.L / 2 + 0.25 && Math.abs(r) < car.spec.width / 2 + 0.22) {
        const sp = Math.hypot(car.vx, car.vz);
        if (sp < 0.8) continue;
        if (!j.awake || j.t > 0.4) onHit(sp);
        j.awake = true;
        j.t = 0;
        j.v.set(car.vx * 1.15 + c * r * 2.2, 1.5 + sp * 0.2 * Math.random(), car.vz * 1.15 - s * r * 2.2);
        j.w.set((Math.random() - 0.5) * sp, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * sp);
      }
    }
  }
  update(dt, cam) {
    for (const j of this.list) {
      j.m.visible = Math.abs(j.m.position.x - cam.x) + Math.abs(j.m.position.z - cam.z) < 160;
      if (!j.awake) continue;
      j.t += dt;
      const p = j.m.position;
      j.v.y -= 14 * dt;
      p.addScaledVector(j.v, dt);
      j.m.rotation.x += j.w.x * dt;
      j.m.rotation.y += j.w.y * dt;
      j.m.rotation.z += j.w.z * dt;
      const g = this.city.ground(p.x, p.z) + 0.06;
      if (p.y < g) {
        p.y = g;
        j.v.y = Math.abs(j.v.y) * 0.35;
        j.v.x *= 0.72;
        j.v.z *= 0.72;
        j.w.multiplyScalar(0.7);
        if (j.v.length() < 0.5 && j.t > 0.6) {
          j.awake = false;
        }
      }
      if (j.t > 25) j.awake = false;
    }
  }
}
