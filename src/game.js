// Правила игры: купи еду в магазине → принеси в кафе → накорми тех, кто её просил.
// Три слова из названия — три множителя: ГОРЯЧИЙ (свежесть), ТОЧНЫЙ (то, что просили), ТРУД (серия без промахов).
import { LINES, Zone } from './characters.js';
import { roadPos, N, PITCH, HALF } from './city.js';
import { PRODUCTS, SHOP_INFO, foodModel } from './products.js';
import { CARS } from './vehicle.js';
import { clamp, dist2 } from './util.js';

const pick = (a) => a[Math.floor(Math.random() * a.length)];
export const UPGRADES = {
  engine: { name: 'Мотор', text: 'Быстрее разгон', max: 5, cost: 180 },
  bag: { name: 'Термосумка', text: 'Еда дольше горячая', max: 5, cost: 140 },
  tires: { name: 'Шины', text: 'Цепче в лужах', max: 5, cost: 130 },
  rack: { name: 'Сумка побольше', text: '+1 место для еды', max: 4, cost: 220 },
};
const WEATHER = [
  [16.6, 0.45, 0],
  [9.2, 0.5, 0],
  [19.3, 0.55, 0],
  [13.5, 0.95, 1],
  [21.5, 0.4, 0],
  [7, 0.6, 0],
  [22.5, 0.95, 1],
  [17.5, 0.35, 0],
];
const SAVE = 'gtt-save-v1',
  START = 500;

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // app, scene, city, ui, audio, parts, sky, weather
    this.zones = this.city.doors.map((d) => {
      const z = new Zone(this.scene, d.kind === 'cafe' ? '#ff8a2a' : SHOP_INFO[d.kind].map, 1.15);
      z.place(d.x, this.city.ground(d.x, d.z), d.z);
      z.door = d;
      return z;
    });
    this.state = 'menu';
    this.guests = [];
    this.orders = [];
    this.cargo = [];
    this.capKind = 'lada';
    this.save = {
      money: 0,
      shift: 1,
      up: { engine: 0, bag: 0, tires: 0, rack: 0 },
      best: 0,
      fed: 0,
      car: 'lada',
    };
    try {
      const s = JSON.parse(localStorage.getItem(SAVE));
      if (s && s.up) this.save = { ...this.save, ...s, up: { ...this.save.up, ...s.up } };
    } catch {
      /* хранилище недоступно */
    }
    if (!this.save.shops) {
      this.save.shops = 1; // в третьей версии еду покупают: нужны деньги на первую закупку
      this.save.money += START;
    }
  }
  store() {
    try {
      localStorage.setItem(SAVE, JSON.stringify(this.save));
    } catch {
      /* не страшно */
    }
  }
  get capacity() {
    return CARS[this.capKind].cap + this.save.up.rack;
  }
  applyUpgrades() {
    if (!this.car.boost) return;
    this.car.boost.engine = 1 + this.save.up.engine * 0.07;
    this.car.boost.grip = 1 + this.save.up.tires * 0.08;
  }
  upCost(k) {
    return UPGRADES[k].cost * (this.save.up[k] + 1);
  }
  buy(k) {
    const c = this.upCost(k);
    if (this.save.up[k] >= UPGRADES[k].max || this.save.money < c) return false;
    this.save.money -= c;
    this.save.up[k]++;
    this.applyUpgrades();
    this.store();
    return true;
  }

  /** Рассаживает бомжей по столам кафе: они сидят там всегда, искать никого не нужно. */
  seat(room) {
    if (this.guests.length) return;
    this.room = room;
    const skip = new Set([3, 8]); // пара мест свободна
    room.seats.forEach((s, i) => {
      if (skip.has(i)) return;
      const p = room.person('bum', this.guests.length, s.x, s.z, s.h, 'sit'),
        g = { i: this.guests.length, p, seat: s, vip: this.guests.length % 3 === 2, rest: 0, order: null };
      p.B.g.position.y = -0.3;
      p.y = -0.05;
      this.guests.push(g);
      room.items.push({
        x: s.x,
        z: s.z,
        r: 1.75,
        guest: g,
        off: () => !g.order,
        label: () => this.giveLabel(g),
        use: () => this.give(g),
      });
    });
  }

  startShift(free = false) {
    this.free = free;
    const n = this.save.shift,
      w = free ? [16.3, 0.4, 0] : WEATHER[(n - 1) % WEATHER.length];
    this.sky.hour = w[0];
    this.weather.cloud = w[1];
    this.weather.rain = w[2];
    this.sky.cloud = w[1];
    this.sky.envHour = -99;
    this.sky.envTimer = 0;
    for (const o of [...this.orders]) this.close(o);
    for (const g of this.guests) {
      g.rest = 0;
      g.p.pose = 'sit';
      this.clearPlate(g);
    }
    this.cargo = [];
    this.quota = free ? Infinity : 4 + n;
    this.fed = 0;
    this.time = free ? Infinity : 270 + Math.min(n, 8) * 22;
    this.rating = 5;
    this.combo = 0;
    this.bestCombo = 0;
    this.earned = 0;
    this.spent = 0;
    this.perfects = 0;
    this.hotCount = 0;
    this.doneT = 0;
    this.tickT = 11;
    this.applyUpgrades();
    const c = this.city.cafePos;
    this.car.place(c.x - 4, c.z + 3, Math.PI / 2);
    this.state = 'play';
    this.ui.startHud(this);
    for (let i = 0; i < 3; i++) this.ask(true);
    this.spawnT = 14;
    if (free) this.ui.banner('Свободная игра', 'Без таймеров: гуляй, катайся, корми');
    else this.ui.banner(`Смена ${n}`, `Накорми ${this.quota} бомжей`);
  }
  say(p, text, t = 2.6, up = 2.15) {
    this.ui.bubble(p, text, t, up);
  }

  /** Кто-то из сидящих проголодался. */
  ask(quiet) {
    const free = this.guests.filter((g) => !g.order && g.rest <= 0);
    if (!free.length) return;
    const g = pick(free),
      ids = Object.keys(PRODUCTS),
      // в одной закупке выгодно брать похожее: половина заказов — из уже нужных магазинов
      shops = this.orders.map((o) => PRODUCTS[o.want].shop),
      near = shops.length && Math.random() < 0.6 ? ids.filter((k) => shops.includes(PRODUCTS[k].shop)) : ids,
      fresh = near.filter((k) => !this.orders.some((o) => o.want === k)),
      want = pick(fresh.length ? fresh : near),
      total = 170 - Math.min(50, this.save.shift * 6);
    const o = { g, want, vip: g.vip, time: total, total, id: Math.random(), said: 3 + Math.random() * 5 };
    g.order = o;
    g.p.pose = 'hungry';
    this.orders.push(o);
    this.ui.addOrder(o);
    if (!quiet) {
      this.audio.sfx('order');
      this.ui.popup(`Новый заказ: ${PRODUCTS[want].name}`);
    }
    if (this.app.room === this.room) this.say(g.p, `Хочу ${PRODUCTS[want].acc}!`, 3.5);
  }
  close(o) {
    o.g.order = null;
    if (o.g.p.pose === 'hungry') o.g.p.pose = 'sit';
    this.orders = this.orders.filter((q) => q !== o);
    this.ui.removeOrder(o);
  }
  clearPlate(g) {
    if (g.plate) this.room.scene.remove(g.plate);
    g.plate = null;
  }

  // ── магазин ──
  purchase(id, room) {
    const p = PRODUCTS[id];
    if (this.cargo.length >= this.capacity) {
      this.audio.sfx('bump');
      return this.ui.popup('Сумка полная — неси в кафе', 'bad');
    }
    if (this.save.money < p.price) {
      this.audio.sfx('bump');
      return this.ui.popup('Не хватает денег. Спроси у Кира в долг', 'bad');
    }
    this.save.money -= p.price;
    this.spent += p.price;
    this.cargo.push({ id, temp: 100 });
    this.audio.sfx('load');
    this.app.hand();
    room.wave = 0.9;
    if (Math.random() < 0.45 && room.clerk) this.say(room.clerk, pick(LINES.clerk), 2.4);
    const need = this.orders.filter((o) => o.want === id).length,
      have = this.cargo.filter((c) => c.id === id).length;
    this.ui.popup(have <= need ? `${p.name} — как просили` : `${p.name} — про запас`);
  }

  // ── кафе ──
  kirLabel() {
    return this.broke() ? 'Взять у Кира 300 ₽' : 'Поговорить с Киром';
  }
  broke() {
    return this.save.money < 170 && !this.cargo.length;
  }
  talkKir() {
    const k = this.room.kir;
    if (this.broke()) {
      this.save.money += 300;
      this.audio.sfx('coin');
      this.say(k, 'Держи триста. Труд кормит!', 3);
      this.store();
      return;
    }
    const need = this.missing()[0];
    this.say(
      k,
      need && Math.random() < 0.65
        ? `Нужно: ${PRODUCTS[need.want].name}. Это в «${SHOP_INFO[PRODUCTS[need.want].shop].name}»`
        : pick(LINES.kir),
      3.6,
    );
  }
  choice(g) {
    const exact = this.cargo.filter((c) => c.id === g.order.want).sort((a, b) => b.temp - a.temp)[0];
    if (exact) return exact;
    // не то, что просили: отдаём лишнее, а не заказанное другими
    const wanted = this.orders.filter((o) => o !== g.order).map((o) => o.want);
    return this.cargo.find((c) => !wanted.includes(c.id)) || this.cargo[0];
  }
  giveLabel(g) {
    const c = this.choice(g),
      w = PRODUCTS[g.order.want];
    if (!c) return `Хочет: ${w.name}. Сначала купи`;
    return c.id === g.order.want ? `Отдать: ${w.name}` : `Просил: ${w.name}. Дать: ${PRODUCTS[c.id].name}`;
  }
  give(g) {
    const o = g.order,
      c = this.choice(g);
    if (!c) {
      this.audio.sfx('bump');
      return this.say(
        g.p,
        `Хочу ${PRODUCTS[o.want].acc}! Магазин: «${SHOP_INFO[PRODUCTS[o.want].shop].name}»`,
        3,
      );
    }
    this.cargo.splice(this.cargo.indexOf(c), 1);
    const right = c.id === o.want,
      hot = c.temp > 70 ? 1.5 : c.temp > 35 ? 1 : 0.7,
      exact = right ? 1.5 : 0.5;
    this.combo = right ? this.combo + 1 : 0;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const labour = 1 + Math.min(10, Math.max(0, this.combo - 1)) * 0.1,
      pay = Math.round((PRODUCTS[c.id].price + 30) * (o.vip ? 2 : 1) * hot * exact * labour);
    this.save.money += pay;
    this.earned += pay;
    this.fed++;
    this.save.fed++;
    if (right) this.perfects++;
    if (hot > 1) this.hotCount++;
    if (right && hot > 1) this.rating = Math.min(5, this.rating + 0.5);
    this.close(o);
    g.p.pose = 'eat';
    g.eat = 9;
    g.rest = 16;
    this.clearPlate(g);
    g.plate = foodModel(c.id, 1.25);
    g.plate.position.set(g.seat.px, 0.768, g.seat.pz);
    this.room.scene.add(g.plate);
    this.parts.coins(g.seat.x, 1.4, g.seat.z, 16);
    this.say(g.p, pick(!right ? LINES.wrong : hot >= 1 ? LINES.hot : LINES.cold), 2.8);
    this.audio.sfx(right && hot > 1 ? 'perfect' : 'serve');
    this.app.hand(true);
    this.ui.payout(
      pay,
      [
        ['Горячий', hot, c.temp > 70 ? 'свежайшее' : c.temp > 35 ? 'ничего так' : 'остыло'],
        ['Точный', exact, right ? 'как просил' : 'не то'],
        ['Труд', labour, 'серия ' + this.combo],
      ],
      o.vip,
    );
    if (this.fed >= this.quota) this.doneT = 1.8;
    if (this.free) this.store();
  }

  onCrash(power) {
    if (!this.cargo.length || this.state !== 'play' || this.free) return;
    const loss = Math.min(25, power * 1.4);
    for (const f of this.cargo) f.temp = Math.max(0, f.temp - loss);
    if (power > 5) this.ui.popup('Еда помялась!', 'bad');
  }

  update(dt) {
    const on = this.state === 'play' && !this.app.room,
      p = this.app.actor;
    for (const z of this.zones) {
      z.g.visible = on && dist2(z.door.x, z.door.z, p.x, p.z) < 130;
      if (z.g.visible) z.update(dt, 0);
    }
    for (const g of this.guests) {
      g.rest = Math.max(0, g.rest - dt);
      if (g.eat > 0) {
        g.eat -= dt;
        if (g.plate) g.plate.scale.setScalar(1.25 * (0.35 + 0.65 * clamp(g.eat / 9)));
        if (g.eat <= 0) {
          this.clearPlate(g);
          g.p.pose = g.order ? 'hungry' : 'sit';
        }
      }
    }
    if (this.state !== 'play') return;
    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) return this.finish(true, 'План выполнен');
    } else this.time -= dt;
    if (this.time <= 0) return this.finish(false, 'Время вышло');
    if (this.time < this.tickT && this.time < 10) {
      this.tickT = Math.floor(this.time);
      this.audio.sfx('tick');
    }
    this.spawnT -= dt;
    if (!this.orders.length) this.spawnT = Math.min(this.spawnT, 2.5); // скучать некогда
    const maxO = this.free ? 4 : Math.min(5, 3 + Math.floor(this.save.shift / 3));
    if (this.orders.length < maxO && this.spawnT <= 0) {
      this.ask();
      this.spawnT = this.orders.length < 2 ? 4 : 13;
    }
    const cool = this.free ? 0 : 0.62 / (1 + this.save.up.bag * 0.28);
    for (const f of this.cargo) f.temp = Math.max(0, f.temp - cool * dt);
    for (const o of [...this.orders]) {
      if (!this.free) o.time -= dt;
      o.said -= dt;
      if (o.said <= 0) {
        o.said = 8 + Math.random() * 9;
        if (this.app.room === this.room)
          this.say(
            o.g.p,
            Math.random() < 0.6
              ? `Хочу ${PRODUCTS[o.want].acc}!`
              : pick(o.time < 30 ? LINES.hurry : o.vip ? LINES.vip : LINES.hungry),
            3,
          );
      }
      if (o.time > 0) continue;
      this.close(o);
      o.g.rest = 12;
      this.combo = 0;
      this.rating = Math.max(0, this.rating - 1);
      this.audio.sfx('fail');
      if (this.app.room === this.room) this.say(o.g.p, pick(LINES.gone), 3);
      this.ui.popup('Не дождался еды: −1 ★', 'bad');
      if (this.rating <= 0) return this.finish(false, 'Рейтинг упал до нуля');
    }
    this.navigate();
    this.ui.hud(this, dt);
  }
  finish(ok, why) {
    this.state = 'result';
    const bonus = ok ? Math.round(Math.max(0, this.time) * 1.2 + this.rating * 20) : 0;
    this.save.money += bonus;
    this.earned += bonus;
    this.save.best = Math.max(this.save.best, this.earned);
    const n = this.save.shift;
    if (ok) this.save.shift++;
    this.store();
    this.audio.sfx(ok ? 'win' : 'fail');
    for (const o of [...this.orders]) this.close(o);
    document.exitPointerLock?.();
    this.ui.result(this, ok, why, n, bonus);
  }

  /** Заказы, под которые ещё ничего не куплено. */
  missing() {
    const bag = this.cargo.map((c) => c.id);
    return [...this.orders]
      .sort((a, b) => a.time - b.time)
      .filter((o) => {
        const i = bag.indexOf(o.want);
        if (i >= 0) bag.splice(i, 1);
        return i < 0;
      });
  }
  /** Где игрок находится на карте города (в комнате — у её двери). */
  get here() {
    const r = this.app.room,
      a = this.app.actor;
    return r ? { x: r.door.x, z: r.door.z, h: r.door.h, mapH: r.door.h, inside: true } : a;
  }
  /** Навигатор: в магазин за тем, чего не хватает, потом в кафе. Путь по дорогам буквой «Г». */
  navigate() {
    const a = this.here,
      c = this.city.cafePos,
      miss = this.missing(),
      full = this.cargo.length >= this.capacity,
      cheap = miss.filter((o) => PRODUCTS[o.want].price <= this.save.money);
    let t = { x: c.x, z: c.front + 1.25, rx: c.x, rz: c.z, name: 'Кир кафе', cafe: true };
    if (cheap.length && !full) {
      let best = 1e9;
      for (const d of this.city.doors) {
        const list = cheap.filter((o) => PRODUCTS[o.want].shop === d.kind);
        if (!list.length) continue;
        const s = dist2(a.x, a.z, d.x, d.z) + list[0].time * 0.15 - list.length * 25;
        if (s < best) {
          best = s;
          t = {
            x: d.x,
            z: d.z,
            rx: d.rx,
            rz: d.rz,
            name: d.name,
            shop: d.kind,
            list: [...new Set(list.map((o) => o.want))],
          };
        }
      }
    }
    this.target = t;
    t.dist = dist2(a.x, a.z, t.x, t.z);
    this.route = [...route(a, { x: t.rx, z: t.rz }), [t.x, t.z]];
    const far = this.route.find((p, i) => i && dist2(a.x, a.z, p[0], p[1]) > 13) || [t.x, t.z];
    this.next = t.dist < 30 ? [t.x, t.z] : far;
  }
}

const snap = (x, z) => {
  const k = (v) => clamp(Math.round((v + HALF) / PITCH), 0, N),
    i = k(x),
    j = k(z),
    dx = Math.abs(x - roadPos(i)),
    dz = Math.abs(z - roadPos(j));
  return dx < dz
    ? { v: true, k: i, x: roadPos(i), z: clamp(z, -HALF, HALF) }
    : { v: false, k: j, x: clamp(x, -HALF, HALF), z: roadPos(j) };
};
export function route(a, b) {
  const A = snap(a.x, a.z),
    B = snap(b.x, b.z),
    ends = (p) => {
      const m = p.v ? p.z : p.x,
        i = clamp(Math.floor((m + HALF) / PITCH), 0, N - 1);
      return [i, i + 1].map((q) => (p.v ? [p.x, roadPos(q)] : [roadPos(q), p.z]));
    };
  if (A.v === B.v && A.k === B.k && Math.abs(A.v ? A.z - B.z : A.x - B.x) < PITCH)
    return [
      [A.x, A.z],
      [B.x, B.z],
      [b.x, b.z],
    ];
  const L = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
  let best = null,
    bl = 1e9;
  for (const p of ends(A))
    for (const q of ends(B)) {
      const l = L([A.x, A.z], p) + L(p, q) + L(q, [B.x, B.z]);
      if (l < bl) {
        bl = l;
        best = [p, q];
      }
    }
  const [p, q] = best,
    mid = A.v ? [p[0], q[1]] : [q[0], p[1]];
  return [[A.x, A.z], p, mid, q, [B.x, B.z], [b.x, b.z]].filter((v, i, r) => !i || L(v, r[i - 1]) > 1);
}
