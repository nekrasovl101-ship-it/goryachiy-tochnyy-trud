// Аркадная физика машины игрока: сцепление, занос, подвеска, столкновения, лужи.
import { clamp, damp, lerp, angDiff } from './util.js';
import { puddleAt } from './wet.js';
import { LIMIT } from './city.js';

export const CARS = {
  lada: {
    name: 'Лада Веста',
    who: 'Золотая середина',
    max: 36,
    acc: 8.5,
    brake: 17,
    grip: 7.2,
    steer: 0.56,
    cap: 4,
    mass: 1,
    gears: 5,
    note: 'Золотая середина',
    stats: [58, 64, 50],
  },
  gaz: {
    name: 'ГАЗель Next',
    who: 'Увезёт больше всех',
    max: 29,
    acc: 6.6,
    brake: 14,
    grip: 6.2,
    steer: 0.5,
    cap: 8,
    mass: 1.9,
    gears: 6,
    note: 'Везёт полдвора за раз',
    stats: [42, 48, 100],
  },
  lambo: {
    name: 'Ламборгини',
    who: 'Бешеная, но тесная',
    max: 64,
    acc: 17,
    brake: 26,
    grip: 9,
    steer: 0.5,
    cap: 2,
    mass: 0.95,
    gears: 7,
    note: 'Борщ за 3 секунды до сотни',
    stats: [100, 86, 25],
  },
};

export class Vehicle {
  constructor(city, kind, info) {
    this.city = city;
    this.kind = kind;
    this.spec = {
      ...CARS[kind],
      L: info.L,
      width: info.width,
      H: info.H,
      wb: info.ax - (info.axR ?? -info.ax),
      axF: info.ax,
      axR: info.axR ?? -info.ax,
      track: info.track,
      R: info.R,
    };
    this.x = this.z = this.vx = this.vz = this.h = this.y = 0;
    this.steer = 0;
    this.yaw = 0;
    this.pitch = this.roll = this.pv = this.rv = 0;
    this.spin = 0;
    this.rpm = 0.15;
    this.gear = 1;
    this.slip = 0;
    this.wet = 0;
    this.wheelY = [0, 0, 0, 0];
    this.baseP = this.baseR = 0;
    this.boost = { engine: 1, grip: 1 };
    this.braking = this.reversing = false;
    this.shift = 0;
  }
  place(x, z, h) {
    Object.assign(this, { x, z, h, vx: 0, vz: 0, yaw: 0, steer: 0, slip: 0 });
    this.y = this.city.ground(x, z);
    this.wheelY.fill(this.y);
    this.baseP = this.baseR = this.pitch = this.roll = this.pv = this.rv = 0;
  }
  get speed() {
    return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h);
  }
  get abs() {
    return Math.hypot(this.vx, this.vz);
  }

  /** Один шаг; inp: {gas, brake, steer (+ вправо), hand}. events — колбэки удара/брызг. */
  step(dt, inp, ev) {
    const S = this.spec,
      s = Math.sin(this.h),
      c = Math.cos(this.h);
    let vf = this.vx * s + this.vz * c,
      vl = this.vx * c - this.vz * s;
    const av = Math.abs(vf),
      max = S.max * lerp(1, this.boost.engine, 0.5);
    // руль: чем быстрее, тем меньше угол
    const tgt = -inp.steer * S.steer * lerp(1, 0.2, clamp(av / 34));
    this.steer = damp(this.steer, tgt, Math.abs(tgt) > Math.abs(this.steer) ? 7 : 11, dt);
    // педали
    let a = 0;
    this.braking = false;
    this.reversing = false;
    const acc = S.acc * this.boost.engine;
    if (inp.gas > 0) {
      if (vf < -0.6) {
        a = S.brake;
        this.braking = true;
      } else a = acc * inp.gas * Math.max(0, 1 - (vf / max) ** 2) * (vf < 6 ? 1.15 : 1);
    }
    if (inp.brake > 0) {
      if (vf > 0.6) {
        a -= S.brake * inp.brake;
        this.braking = true;
      } else {
        a -= acc * 0.7 * inp.brake * Math.max(0, 1 + vf / 9);
        this.reversing = true;
      }
    }
    a -= Math.sign(vf) * Math.min(av / dt, 0.5 + av * 0.03 + (inp.gas || inp.brake ? 0 : 1.6));
    if (this.wet > 0.3) a -= vf * this.wet * 0.16;
    const ng = Math.min(av / dt, 9);
    if (inp.hand) {
      a -= Math.sign(vf) * ng;
      this.braking = true;
    }
    vf += a * dt;
    // сцепление
    let grip = S.grip * this.boost.grip * (1 - this.wet * 0.45);
    if (inp.hand) grip *= 0.22;
    const lat = Math.abs(vl);
    if (lat > 4) grip *= 0.55;
    this.slip = damp(
      this.slip,
      clamp(
        (lat - 1.6) / 5 +
          (inp.hand && av > 4 ? 0.4 : 0) +
          (inp.gas && av < 5 && S.acc > 12 ? 0.5 : 0) +
          (this.braking && av > 12 ? 0.25 : 0),
      ),
      12,
      dt,
    );
    vl *= Math.exp(-grip * dt);
    const maxLat = S.grip * 2.1 * this.boost.grip * (1 - this.wet * 0.3);
    let yaw = (vf / S.wb) * Math.tan(this.steer);
    yaw = clamp(yaw, -maxLat / Math.max(av, 4), maxLat / Math.max(av, 4));
    if (inp.hand) yaw *= 1.55;
    this.yaw = damp(this.yaw, yaw, inp.hand ? 5 : 11, dt);
    this.vx = vf * s + vl * c;
    this.vz = vf * c - vl * s;
    this.h += this.yaw * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.collide(ev);
    // подвеска: высота земли под колёсами
    const s2 = Math.sin(this.h),
      c2 = Math.cos(this.h);
    let wetSum = 0;
    this.wheelPos = this.wheelPos || [[], [], [], []];
    for (let i = 0; i < 4; i++) {
      const ox = i % 2 ? -S.track : S.track,
        oz = i < 2 ? S.axF : S.axR,
        wx = this.x + ox * c2 + oz * s2,
        wz = this.z - ox * s2 + oz * c2,
        g = this.city.ground(wx, wz),
        old = this.wheelY[i];
      this.wheelY[i] = damp(old, g, 28, dt);
      if (g - old > 0.05 && av > 3) this.pv -= (i < 2 ? 1 : -1) * 0.32 * Math.min(1, av / 12);
      const w = g < 0.05 ? puddleAt(wx, wz) : 0;
      wetSum += w;
      if (w > 0.4 && av > 2.5) ev.splash(wx, wz, this.vx, this.vz, clamp(av / 15, 0.2, 1.6), i);
      this.wheelPos[i][0] = wx;
      this.wheelPos[i][1] = wz;
    }
    this.wet = damp(this.wet, wetSum / 4, 8, dt);
    const W = this.wheelY,
      f = (W[0] + W[1]) / 2,
      r = (W[2] + W[3]) / 2;
    this.y = (f + r) / 2;
    this.baseP = Math.atan2(r - f, S.wb);
    this.baseR = Math.atan2((W[0] + W[2] - W[1] - W[3]) / 2, S.track * 2);
    const k = 90 / S.mass,
      d = 11 / Math.sqrt(S.mass);
    this.pv += (-k * this.pitch - d * this.pv - a * 0.42) * dt;
    this.pitch += this.pv * dt;
    this.rv += (-k * this.roll - d * this.rv + this.yaw * vf * 0.3) * dt;
    this.roll += this.rv * dt;
    this.pitch = clamp(this.pitch, -0.09, 0.09);
    this.roll = clamp(this.roll, -0.12, 0.12);
    this.spin += ((inp.hand ? vf * 0.3 : vf) / S.R) * dt;
    // коробка — для звука и приборов
    const G = S.gears,
      top = max * 1.04,
      q = (av / top) * G;
    let g = clamp(Math.ceil(q * 0.98), 1, G);
    if (g !== this.gear) {
      this.shift = 0.16;
      this.gear = g;
    }
    this.shift = Math.max(0, this.shift - dt);
    const rp = clamp(0.2 + (q - (g - 1)) * 0.72 + inp.gas * 0.08, 0.14, 1);
    this.rpm = damp(this.rpm, this.shift ? rp * 0.7 : rp, 9, dt);
  }

  collide(ev) {
    const S = this.spec,
      r = (S.width / 2) * 0.96,
      n = S.L > 5 ? 4 : 3,
      half = S.L / 2 - r;
    for (let i = 0; i < n; i++) {
      const o = lerp(-half, half, i / (n - 1)),
        s = Math.sin(this.h),
        c = Math.cos(this.h);
      let px = this.x + s * o,
        pz = this.z + c * o;
      for (const q of this.city.near(px, pz)) {
        let nx, nz, pen;
        const dx = px - q.x,
          dz = pz - q.z;
        if (q.hw === undefined) {
          const d = Math.hypot(dx, dz);
          pen = q.r + r - d;
          if (pen <= 0) continue;
          nx = dx / (d || 1);
          nz = dz / (d || 1);
        } else {
          const a = dx * q.c - dz * q.s,
            b = dx * q.s + dz * q.c,
            ca = clamp(a, -q.hw, q.hw),
            cb = clamp(b, -q.hd, q.hd);
          let ea = a - ca,
            eb = b - cb,
            d = Math.hypot(ea, eb);
          if (d > r) continue;
          if (d < 1e-4) {
            const pa = q.hw - Math.abs(a),
              pb = q.hd - Math.abs(b);
            if (pa < pb) {
              ea = Math.sign(a) || 1;
              eb = 0;
              pen = pa + r;
            } else {
              ea = 0;
              eb = Math.sign(b) || 1;
              pen = pb + r;
            }
            d = 1;
          } else pen = r - d;
          ea /= d;
          eb /= d;
          nx = ea * q.c + eb * q.s;
          nz = -ea * q.s + eb * q.c;
        }
        this.push(nx, nz, pen, px, pz, ev, o);
        px += nx * pen;
        pz += nz * pen;
      }
      const L = LIMIT + 0.4 - r;
      if (Math.abs(px) > L) this.push(-Math.sign(px), 0, Math.abs(px) - L, px, pz, ev, o);
      if (Math.abs(pz) > L) this.push(0, -Math.sign(pz), Math.abs(pz) - L, px, pz, ev, o);
    }
  }
  push(nx, nz, pen, px, pz, ev, o = 0) {
    this.x += nx * pen;
    this.z += nz * pen;
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      this.vx -= nx * vn * 1.28;
      this.vz -= nz * vn * 1.28;
      this.vx *= 0.97;
      this.vz *= 0.97;
      const side = Math.sin(this.h) * nz - Math.cos(this.h) * nx;
      this.yaw += clamp(-side * Math.sign(o || 0.01) * vn * -0.12, -2, 2);
      if (vn < -1.6) ev.crash(-vn, px - nx * 0.9, pz - nz * 0.9);
    }
  }
  /** Поворот к направлению — для автопилота в меню и тестах. */
  aim(x, z) {
    return angDiff(this.h, Math.atan2(x - this.x, z - this.z));
  }
}
