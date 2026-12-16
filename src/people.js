// Люди: прохожие, водители угнанных машин и сам игрок пешком. Тела и походка — в actor.js, здесь поведение.
import { Body, stride } from './actor.js';
import { LIMIT, N, BLOCK, blockCenter } from './city.js';
import { clamp, damp, angDiff, TAU } from './util.js';

const R = Math.random;

/** Прохожие: у каждого своё тело со скелетом, одежда, шапка или борода, рост и походка. */
export class Crowd {
  constructor(scene, city, ward) {
    this.scene = scene;
    this.city = city;
    this.ward = ward;
    this.list = [];
    this.pool = [];
    this.made = 0;
  }
  body() {
    const b = this.pool.pop() || new Body(this.ward, 'npc', this.made++, 1);
    b.first = true;
    this.scene.add(b.g);
    return b;
  }
  free(n) {
    if (!n.body) return;
    this.scene.remove(n.body.g);
    this.pool.push(n.body);
    n.body = null;
  }
  /** Расставляет тела по местам; дальние обновляются реже. */
  draw(dt, cam, hidden) {
    const fx = -cam.matrixWorld.elements[8],
      fz = -cam.matrixWorld.elements[10],
      cp = cam.position;
    this.tick = (this.tick || 0) + 1;
    this.list.forEach((n, i) => {
      const dx = n.x - cp.x,
        dz = n.z - cp.z,
        d = dx * dx + dz * dz,
        B = n.body;
      B.visible = !hidden && d < 120 * 120 && (d < 300 || dx * fx + dz * fz > -3);
      if (!B.g.visible) {
        n.skip = 0;
        return;
      }
      B.g.position.set(n.x, n.y, n.z);
      B.g.rotation.y = n.h;
      n.skip = (n.skip || 0) + dt;
      if (d > 1600 && (this.tick + i) % 2) return;
      B.update(n.skip, { sp: n.sp, ph: n.ph, fall: n.fall, pose: n.wave && n.down <= 0 ? 'panic' : 'walk' });
      n.skip = 0;
    });
  }

  // ── прохожие ──
  spawn(x, z, o = {}) {
    const n = {
      x,
      z,
      y: this.city.ground(x, z),
      h: R() * TAU,
      ph: R() * 6,
      t: R() * 10,
      sp: 0,
      vx: 0,
      vz: 0,
      want: 1.1 + R() * 0.6,
      scare: 0,
      fall: 0,
      down: 0,
      stuck: 0,
      body: this.body(),
      dir: R() < 0.5 ? 1 : -1,
      ...o,
    };
    this.route(n);
    this.list.push(n);
    return n;
  }
  /** Ближайшая сторона квартала и следующий угол тротуара. */
  route(n) {
    const k = (v) => clamp(Math.round((v - blockCenter(0)) / (blockCenter(1) - blockCenter(0))), 0, N - 1),
      r = BLOCK / 2 - 1.9 - (n.lane ?? (n.lane = R() * 1.1));
    n.cx = blockCenter(k(n.x));
    n.cz = blockCenter(k(n.z));
    n.r = r;
    const a = Math.atan2(n.x - n.cx, n.z - n.cz);
    n.k = Math.round((a - Math.PI / 4) / (Math.PI / 2)) + (n.dir > 0 ? 1 : 0);
  }
  populate(n, cam, first) {
    for (let i = 0; i < 12; i++) {
      const bx = blockCenter(clamp(Math.floor(cam.x / 84 + N / 2) + Math.floor(R() * 3) - 1, 0, N - 1)),
        bz = blockCenter(clamp(Math.floor(cam.z / 84 + N / 2) + Math.floor(R() * 3) - 1, 0, N - 1)),
        r = BLOCK / 2 - 2.4,
        u = (R() * 2 - 1) * r,
        s = R() < 0.5 ? r : -r,
        [x, z] = R() < 0.5 ? [bx + u, bz + s] : [bx + s, bz + u],
        d = Math.hypot(x - cam.x, z - cam.z);
      if (
        d > 150 ||
        (!first && d < 55) ||
        this.city.near(x, z).some((b) => Math.hypot(b.x - x, b.z - z) < b.r + 0.5)
      )
        continue;
      n.x = x;
      n.z = z;
      this.route(n);
      return true;
    }
    return false;
  }
  fill(count, cam) {
    this.list.forEach((n) => this.free(n));
    this.list = [];
    for (let i = 0; i < count; i++) this.populate(this.spawn(cam.x + 20, cam.z + 20), cam, true);
  }
  /** car — машина игрока (или null), ev.say — реплика. */
  update(dt, cam, car, ev) {
    for (const n of this.list) {
      const far = Math.hypot(n.x - cam.x, n.z - cam.z);
      if (far > 165) {
        if (n.temp) n.gone = true;
        else this.populate(n, cam, false);
        continue;
      }
      n.t += dt;
      n.mute = Math.max(0, (n.mute || 0) - dt);
      if (n.down > 0) {
        n.down -= dt;
        n.fall = damp(n.fall, n.down > 0.5 ? 1 : 0, 9, dt);
        n.vx = damp(n.vx, 0, 2.2, dt);
        n.vz = damp(n.vz, 0, 2.2, dt);
        n.wave = false;
      } else {
        n.fall = damp(n.fall, 0, 8, dt);
        let tx, tz, v;
        n.scare -= dt;
        n.wave = n.scare > 0 && n.panic;
        if (n.scare > 0) {
          tx = n.x + n.sx;
          tz = n.z + n.sz;
          v = 4.6;
        } else {
          const a = n.k * (Math.PI / 2) + Math.PI / 4;
          tx = n.cx + Math.sign(Math.sin(a)) * n.r;
          tz = n.cz + Math.sign(Math.cos(a)) * n.r;
          v = n.want;
          if (Math.hypot(tx - n.x, tz - n.z) < 1.2) n.k += n.dir;
        }
        const a = Math.atan2(tx - n.x, tz - n.z) + (n.avoid > 0 ? n.side * 1.2 : 0);
        n.avoid = (n.avoid || 0) - dt;
        n.vx = damp(n.vx, Math.sin(a) * v, 7, dt);
        n.vz = damp(n.vz, Math.cos(a) * v, 7, dt);
        n.h += angDiff(n.h, Math.atan2(n.vx, n.vz)) * (1 - Math.exp(-9 * dt));
      }
      const ox = n.x,
        oz = n.z;
      n.x += n.vx * dt;
      n.z += n.vz * dt;
      if (far < 90) solve(this.city, n, 0.26);
      const real = Math.hypot(n.x - ox, n.z - oz) / Math.max(dt, 1e-4),
        want = Math.hypot(n.vx, n.vz);
      n.sp = n.down > 0 ? 0 : damp(n.sp, Math.min(real, 6), 10, dt);
      n.ph += n.sp * dt * stride(n.sp);
      n.stuck = real < want * 0.35 ? n.stuck + dt : 0;
      if (n.stuck > 0.5 && !(n.avoid > 0)) {
        n.avoid = 0.9;
        n.side = n.side ? -n.side : 1;
        n.tries = (n.tries || 0) + 1;
        if (n.tries > 4) {
          n.tries = 0;
          n.dir *= -1;
          n.k += n.dir;
        }
      }
      n.y = damp(n.y, this.city.ground(n.x, n.z), 20, dt);
      if (car) this.versusCar(n, car, ev);
    }
    this.list = this.list.filter((n) => !n.gone || this.free(n));
  }
  versusCar(n, c, ev) {
    const dx = n.x - c.x,
      dz = n.z - c.z;
    if (dx * dx + dz * dz > 200 || n.down > 1) return;
    const s = Math.sin(c.h),
      k = Math.cos(c.h),
      f = dx * s + dz * k,
      r = dx * k - dz * s,
      sp = c.abs,
      hl = c.spec.L / 2 + 0.3,
      hw = c.spec.width / 2 + 0.3;
    if (Math.abs(f) < hl && Math.abs(r) < hw) {
      const q = Math.sign(r) || 1;
      if (sp > 4) {
        // падает, отряхивается и ругается — никто не пострадал
        n.down = 2.4;
        n.vx = c.vx * 0.55 + k * q * 2.5;
        n.vz = c.vz * 0.55 - s * q * 2.5;
        n.h = Math.atan2(-n.vx, -n.vz);
        ev.bumped(n);
      }
      const pen = hw - Math.abs(r);
      n.x += k * q * pen;
      n.z -= s * q * pen;
    } else if (sp > 5 && f > 0 && f < 3 + sp * 0.6 && Math.abs(r) < 1.9 && n.scare <= 0) {
      const q = Math.sign(r) || 1;
      n.scare = 1.1;
      n.panic = true;
      n.sx = k * q * 5;
      n.sz = -s * q * 5;
      ev.scared(n);
    }
  }
}

/** Выталкивание круга из домов, столбов и машин. Через низкие препятствия можно перепрыгнуть. */
export function solve(city, p, r) {
  for (const q of city.near(p.x, p.z)) {
    if (p.alt !== undefined && q.h < p.alt + 0.28) continue;
    const dx = p.x - q.x,
      dz = p.z - q.z;
    let nx, nz, pen;
    if (q.hw === undefined) {
      const d = Math.hypot(dx, dz);
      pen = q.r + r - d;
      if (pen <= 0) continue;
      nx = dx / (d || 1);
      nz = dz / (d || 1);
    } else {
      const a = dx * q.c - dz * q.s,
        b = dx * q.s + dz * q.c;
      let ea = a - clamp(a, -q.hw, q.hw),
        eb = b - clamp(b, -q.hd, q.hd),
        d = Math.hypot(ea, eb);
      if (d > r) continue;
      if (d < 1e-4) {
        const pa = q.hw - Math.abs(a),
          pb = q.hd - Math.abs(b);
        ea = pa < pb ? Math.sign(a) || 1 : 0;
        eb = pa < pb ? 0 : Math.sign(b) || 1;
        pen = Math.min(pa, pb) + r;
        d = 1;
      } else pen = r - d;
      ea /= d;
      eb /= d;
      nx = ea * q.c + eb * q.s;
      nz = -ea * q.s + eb * q.c;
    }
    p.x += nx * pen;
    p.z += nz * pen;
    const v = p.vx * nx + p.vz * nz;
    if (v < 0) {
      p.vx -= nx * v;
      p.vz -= nz * v;
    }
  }
  p.x = clamp(p.x, -LIMIT, LIMIT);
  p.z = clamp(p.z, -LIMIT, LIMIT);
}
export function blocked(city, x, z, r) {
  return city.near(x, z).some((q) => {
    const dx = x - q.x,
      dz = z - q.z;
    if (q.hw === undefined) return Math.hypot(dx, dz) < q.r + r;
    const a = dx * q.c - dz * q.s,
      b = dx * q.s + dz * q.c;
    return Math.hypot(a - clamp(a, -q.hw, q.hw), b - clamp(b, -q.hd, q.hd)) < r;
  });
}

/** Игрок пешком. Поля x, z, h, vx, vz, abs и spec — как у машины, чтобы правила игры не различали их. */
export class Walker {
  constructor(city) {
    this.city = city;
    this.kind = 'foot';
    this.spec = { L: 0.5, width: 0.5, H: 1.95, cap: 2, mass: 0.3 };
    Object.assign(this, {
      x: 0,
      y: 0,
      z: 0,
      h: 0,
      vx: 0,
      vz: 0,
      vy: 0,
      alt: 0,
      ph: 0,
      sp: 0,
      t: 0,
      fall: 0,
      down: 0,
    });
    this.slip = this.wet = this.rpm = 0;
  }
  get abs() {
    return Math.hypot(this.vx, this.vz);
  }
  place(x, z, h = this.h) {
    Object.assign(this, { x, z, h, vx: 0, vz: 0, vy: 0, alt: 0, sp: 0, down: 0, fall: 0 });
    this.y = this.city.ground(x, z);
  }
  /** inp: {x, y} — направление относительно камеры, yaw камеры, run, jump. */
  step(dt, inp, yaw, ev) {
    this.t += dt;
    const g0 = this.city.ground(this.x, this.z);
    let floor = 0;
    for (const q of this.city.near(this.x, this.z)) {
      if (q.hw === undefined || q.h > this.alt + 0.3) continue;
      const dx = this.x - q.x,
        dz = this.z - q.z;
      if (Math.abs(dx * q.c - dz * q.s) < q.hw && Math.abs(dx * q.s + dz * q.c) < q.hd)
        floor = Math.max(floor, q.h);
    }
    const ground = this.alt <= floor + 0.02 && this.vy <= 0;
    if (this.down > 0) {
      this.down -= dt;
      this.fall = damp(this.fall, this.down > 0.5 ? 1 : 0, 9, dt);
      this.vx = damp(this.vx, 0, 2, dt);
      this.vz = damp(this.vz, 0, 2, dt);
    } else {
      this.fall = damp(this.fall, 0, 9, dt);
      const l = Math.min(1, Math.hypot(inp.x, inp.y)),
        v = l * (inp.run ? 6.4 : 2.1),
        a = yaw + Math.atan2(-inp.x, inp.y),
        k = ground ? 10 : 2;
      this.vx = damp(this.vx, l > 0.05 ? Math.sin(a) * v : 0, k, dt);
      this.vz = damp(this.vz, l > 0.05 ? Math.cos(a) * v : 0, k, dt);
      if (l > 0.05) this.h += angDiff(this.h, a) * (1 - Math.exp(-11 * dt));
      if (inp.jump && ground) {
        this.vy = 5.4;
        ev.jump();
      }
    }
    this.vy -= 14 * dt;
    this.alt += this.vy * dt;
    if (this.alt <= floor) {
      if (this.vy < -3) ev.land(-this.vy);
      this.alt = floor;
      this.vy = 0;
    }
    this.air = this.alt > floor + 0.08;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    solve(this.city, this, 0.3);
    this.y = damp(this.baseY ?? g0, g0, 24, dt);
    this.baseY = this.y;
    this.y += this.alt;
    const old = this.ph;
    this.sp = this.down > 0 ? 0 : this.abs;
    this.ph += this.sp * dt * stride(this.sp);
    if (!this.air && Math.floor(old / Math.PI) !== Math.floor(this.ph / Math.PI) && this.sp > 0.5)
      ev.step(this);
  }
  knock(vx, vz) {
    if (this.down > 0) return false;
    this.down = 1.9;
    this.vx = clamp(vx, -9, 9);
    this.vz = clamp(vz, -9, 9);
    this.vy = 2.5;
    this.h = Math.atan2(-vx, -vz);
    return true;
  }
}
