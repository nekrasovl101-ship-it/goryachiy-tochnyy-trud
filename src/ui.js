// Интерфейс: меню, приборы, карта, заказы, реплики, итоги смены.
import * as THREE from 'three';
import { CARS } from './vehicle.js';
import { UPGRADES } from './game.js';
import { PRODUCTS, SHOP_INFO } from './products.js';
import { HALF, ROAD, PITCH, N, BLOCK, blockCenter } from './city.js';
import { clamp, TAU } from './util.js';

const $ = (id) => document.getElementById(id),
  rub = (n) => Math.round(n).toLocaleString('ru-RU') + ' ₽',
  show = (id, v) => {
    $(id).hidden = !v;
  };
const heat = (t) => (t > 70 ? '#f0492a' : t > 40 ? '#f09a2a' : '#4d8fd0');
const flash = (el, cls = 'on') => {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
const _v = new THREE.Vector3();

export class UI {
  constructor(assets, app) {
    this.a = assets;
    this.app = app;
    this.bubs = [];
    this.els = new Map();
    $('loadCover').src = $('cover').src = assets.cover;
    this.face = new Image();
    this.face.src = assets.bum_face;
    this.logo = new Image();
    this.logo.src = assets.logo;
    this.map = $('map').getContext('2d');
    this.dial = $('dial').getContext('2d');
    this.pick = 'lada';
    $('play').onclick = () => app.play(false);
    $('free').onclick = () => app.play(true);
    $('how').onclick = () => this.howto();
    document.querySelectorAll('.set').forEach((b) => {
      b.onclick = () => {
        app.toggle(b.dataset.set);
        this.settings();
      };
    });
    document.addEventListener('click', (e) => e.target.closest('button') && app.audio.sfx('click'));
  }
  progress(p, text) {
    $('loadBar').style.width = p * 100 + '%';
    if (text) $('loadText').textContent = text;
  }
  loaded() {
    $('load').classList.add('off');
    setTimeout(() => $('load').remove(), 700);
  }
  settings() {
    const s = this.app.settings,
      t = {
        quality: 'Графика: ' + ['быстрая', 'средняя', 'красивая'][s.quality],
        sound: 'Звук: ' + ['выкл', 'без музыки', 'вкл'][s.sound],
      };
    document.querySelectorAll('.set').forEach((b) => {
      b.textContent = t[b.dataset.set];
    });
  }

  menu(game) {
    show('menu', true);
    show('hud', false);
    show('panel', false);
    show('touch', false);
    this.settings();
    this.clear();
    const cards = $('cards');
    cards.innerHTML = Object.entries(CARS)
      .map(
        ([k, c]) =>
          `<button class="card" data-c="${k}"><img src="${this.a['card_' + k]}" alt=""><span><b>${c.name}</b><small>${c.who}</small><span class="st">${['Скорость', 'Сцепление', 'Багажник'].map((n, i) => `<span>${n}</span><i style="--v:${c.stats[i]}%"></i>`).join('')}</span></span></button>`,
      )
      .join('');
    const mark = (k) =>
      cards.querySelectorAll('.card').forEach((b) => b.classList.toggle('on', b.dataset.c === k));
    cards.querySelectorAll('.card').forEach((b) => {
      b.onclick = () => {
        this.app.selectCar(b.dataset.c);
        mark(b.dataset.c);
      };
    });
    mark(game.save.car);
    $('purse').textContent =
      `Смена ${game.save.shift} · в кассе ${rub(game.save.money)} · накормлено ${game.save.fed}`;
    $('play').textContent = `Играть: смена ${game.save.shift}`;
  }
  sheet(html) {
    show('panel', true);
    $('panel').firstElementChild.innerHTML = html;
    return $('panel').firstElementChild;
  }
  howto(after) {
    const s = this
      .sheet(`<h2>Как играть</h2><p>Бомжи уже сидят в кафе и ждут. Посмотри, что они просят, съезди в магазин, купи это и принеси к их столику.</p><div class="how"><div><img src="${this.icon.pelmeni}" alt=""><b>1. Купи</b>Три вида магазинов: «Продукты 24», пекарня и шаурма. Подойди к светящейся двери и нажми E.</div><div><img src="${this.a.card_lada}" alt=""><b>2. Привези</b>Чем больше машина, тем больше еды влезает в сумку.</div><div><img src="${this.a.bum_face}" alt=""><b>3. Накорми</b>Зайди в «Кир кафе», подойди к тому, кто машет рукой, и нажми E.</div></div>
      <p><b class="g">Горячий</b> — неси быстро: свежая еда ×1,5, остывшая ×0,7. <b class="g">Точный</b> — дай ровно то, что просят: ×1,5, не то: ×0,5. <b class="g">Труд</b> — корми подряд без ошибок: каждый раз +10%. Кончились деньги — Кир даст 300 ₽.</p>
      <div class="keys"><kbd>W A S D</kbd><span>идти или ехать</span><kbd>E</kbd><span>войти, купить, отдать, сесть в машину</span><kbd>Пробел</kbd><span>прыжок / ручник</span><kbd>Shift</kbd><span>бег</span><kbd>Мышь</kbd><span>осмотреться</span><kbd>C</kbd><span>камера</span><kbd>H</kbd><span>сигнал</span><kbd>R</kbd><span>вернуть на дорогу</span><kbd>T / G</kbd><span>время и погода*</span><kbd>M</kbd><span>музыка</span><kbd>Esc</kbd><span>пауза</span></div><p>Садиться можно в любую машину на улице. *T и G работают в свободной игре: там нет таймеров и еда не стынет.</p><p class="cr">Модель персонажа: «Gta-7-charchterobj», автор subrobishwes, Sketchfab, лицензия CC BY 4.0. Изменена: упрощена сетка, добавлен скелет, перекрашена одежда прохожих.</p><div><button class="big" id="ok">Понятно</button></div>`);
    s.querySelector('#ok').onclick = () => {
      show('panel', false);
      after && after();
    };
  }
  pause(on) {
    if (!on) return show('panel', false);
    const g = this.app.game;
    const s = this.sheet(
      `<h2>Пауза</h2><p>${g.free ? 'Свободная игра: спешить некуда.' : 'Бомжи подождут, еда не остынет.'}</p><button class="big" id="go">Продолжить</button><div class="row"><button id="hw">Как играть</button><button class="q">В меню</button></div>${g.free ? '<div class="row"><button id="pt">Сменить время суток</button><button id="pw">Сменить погоду</button></div>' : ''}<div class="row"><button class="set" data-set="quality"></button><button class="set" data-set="sound"></button></div>`,
    );
    this.settings();
    s.querySelectorAll('.set').forEach((b) => {
      b.onclick = () => {
        this.app.toggle(b.dataset.set);
        this.settings();
      };
    });
    if (g.free) {
      s.querySelector('#pt').onclick = () => this.app.shiftTime();
      s.querySelector('#pw').onclick = () => this.app.shiftWeather();
    }
    s.querySelector('#go').onclick = () => this.app.setPause(false);
    s.querySelector('#hw').onclick = () => this.howto(() => this.pause(true));
    s.querySelector('.q').onclick = () => this.app.toMenu();
  }
  result(g, ok, why, n, bonus) {
    const draw = () => {
      const s = this
        .sheet(`<h2>${ok ? `Смена ${n} закрыта` : 'Смена провалена'}</h2><p>${why}${ok ? `. Премия ${rub(bonus)}` : `: накормлено ${g.fed} из ${g.quota}. Деньги остаются у тебя.`}</p><div class="res"><div><b>${rub(g.earned)}</b><span>заработано</span></div><div><b>${rub(g.spent)}</b><span>потрачено на еду</span></div><div><b>${g.perfects}</b><span>точных</span></div><div><b>${g.bestCombo}</b><span>лучшая серия</span></div></div>
      <p>В кассе ${rub(g.save.money)}. Прокачай машину:</p><div class="ups">${Object.entries(UPGRADES)
        .map(([k, u]) => {
          const l = g.save.up[k],
            m = l >= u.max,
            c = g.upCost(k);
          return `<button data-u="${k}" ${m || c > g.save.money ? 'disabled' : ''}><span>${u.name} ${l}/${u.max}</span><em>${m ? 'макс' : rub(c)}</em><small>${u.text}</small></button>`;
        })
        .join(
          '',
        )}</div><button class="big" id="nx">${ok ? 'Следующая смена' : 'Ещё раз'}</button><div class="row"><button id="mn">Сменить машину</button></div>`);
      s.querySelectorAll('[data-u]').forEach((b) => {
        b.onclick = () => {
          if (g.buy(b.dataset.u)) {
            this.app.audio.sfx('coin');
            draw();
          }
        };
      });
      s.querySelector('#nx').onclick = () => this.app.play(false);
      s.querySelector('#mn').onclick = () => this.app.toMenu();
    };
    draw();
  }

  startHud(g) {
    show('menu', false);
    show('panel', false);
    show('hud', true);
    show('touch', this.app.touch);
    document.body.classList.toggle('touch', this.app.touch);
    document.body.classList.toggle('free', g.free);
    $('orders').innerHTML = '';
    this.els.clear();
    this.clear();
    this.bakeMap(g);
    this.lastCargo = '';
    this.acc = 1;
  }
  addOrder(o) {
    const d = document.createElement('div');
    d.className = 'ord' + (o.vip ? ' vip' : '');
    d.innerHTML = `<img src="${this.icon[o.want]}" alt=""><div><b><span>${PRODUCTS[o.want].name}</span>${o.vip ? '<span class="v">VIP ×2</span>' : ''}</b><small>${SHOP_INFO[PRODUCTS[o.want].shop].name}</small><i></i></div>`;
    $('orders').append(d);
    this.els.set(o.id, d);
  }
  removeOrder(o) {
    this.els.get(o.id)?.remove();
    this.els.delete(o.id);
  }
  hud(g, dt) {
    this.drawMap(g);
    if (g.car.kind !== 'foot') this.drawDial(g.car);
    document.body.classList.toggle('foot', g.car.kind === 'foot');
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    $('money').textContent = rub(g.save.money);
    const r = Math.round(g.rating * 2) / 2;
    $('stars').textContent = '★'.repeat(Math.floor(r)) + (r % 1 ? '⯪' : '') + '☆'.repeat(5 - Math.ceil(r));
    $('plan').textContent = g.free ? `Накормлено: ${g.fed}` : `Накормлено ${g.fed} из ${g.quota}`;
    const t = g.free ? 0 : Math.max(0, Math.ceil(g.time)),
      c = $('clock');
    c.textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    c.classList.toggle('low', !g.free && t < 25);
    const G = $('goal'),
      T = g.target,
      at = T.dist < 5;
    const room = this.app.room,
      here = room && (T.cafe ? room.door.kind === 'cafe' : room.door.kind === T.shop);
    let a = T.cafe
        ? g.cargo.length
          ? 'Неси в Кир кафе'
          : 'Кир кафе'
        : 'Купи: ' + T.list.map((k) => PRODUCTS[k].name).join(', '),
      b = (T.cafe ? '' : T.name + ', ') + Math.round(T.dist) + ' м';
    if (here && T.cafe) {
      a = !g.orders.length
        ? 'Все сыты, жди заказов'
        : g.cargo.length
          ? 'Отдай еду тому, кто просил'
          : 'Послушай, чего они хотят';
      b = '';
    } else if (here) b = 'подойди к товару и нажми E';
    else if (room) a = 'Выходи. ' + a;
    else if (at) b = 'войди в светящуюся дверь';
    G.firstElementChild.textContent = a;
    G.lastElementChild.textContent = b;
    for (const o of g.orders) {
      const d = this.els.get(o.id);
      if (!d) continue;
      const k = clamp(o.time / o.total),
        i = d.querySelector('i');
      i.style.setProperty('--v', k * 100 + '%');
      i.style.setProperty('--c', k > 0.5 ? '#58d07c' : k > 0.25 ? '#f2c14e' : '#ff5540');
      d.classList.toggle(
        'near',
        g.cargo.some((c) => c.id === o.want),
      );
    }
    const cells = Math.max(g.capacity, g.cargo.length),
      key = cells + '|' + g.cargo.map((f) => f.id + Math.round(f.temp / 2)).join();
    if (key !== this.lastCargo) {
      this.lastCargo = key;
      const el = $('cargo');
      while (el.children.length < cells) {
        const p = document.createElement('div');
        p.className = 'pl';
        p.append(document.createElement('span'), document.createElement('img'));
        el.append(p);
      }
      while (el.children.length > cells) el.lastChild.remove();
      [...el.children].forEach((p, i) => {
        const f = g.cargo[i];
        p.classList.toggle('f', !!f);
        p.lastChild.hidden = !f;
        if (f) {
          p.style.setProperty('--t', 25 + f.temp * 0.75 + '%');
          p.style.setProperty('--c', heat(f.temp));
          if (p.lastChild.dataset.id !== f.id) p.lastChild.src = this.icon[(p.lastChild.dataset.id = f.id)];
          p.title = PRODUCTS[f.id].name;
        }
      });
    }
  }
  payout(sum, parts, vip) {
    const e = $('pay');
    e.innerHTML = `<h2>+${rub(sum)}</h2><div>${parts.map(([n, k, t]) => `<p class="${k > 1 ? 'g' : ''}">${n}<b>×${k.toFixed(1).replace('.', ',')}</b>${t}</p>`).join('')}${vip ? '<p class="g">VIP<b>×2</b>кепка</p>' : ''}</div>`;
    flash(e);
  }
  action(t) {
    const e = $('act');
    e.classList.toggle('on', !!t);
    if (t && t !== this.actT) e.innerHTML = `<b>E</b>${t}`;
    this.actT = t;
  }
  popup(t, cls = '') {
    const e = $('pop');
    e.textContent = t;
    e.className = cls;
    flash(e);
  }
  banner(a, b) {
    const e = $('ban');
    e.children[0].textContent = a;
    e.children[1].textContent = b;
    flash(e);
  }

  // ── реплики над героями ──
  bubble(pos, text, t, up) {
    const old = this.bubs.find((b) => b.pos === pos);
    if (old) {
      old.el.textContent = text;
      old.t = t;
      return;
    }
    if (this.bubs.length > 5) return;
    const el = document.createElement('div');
    el.className = 'bub';
    el.textContent = text;
    $('bubbles').append(el);
    this.bubs.push({ el, pos, t, up });
  }
  clear() {
    this.bubs.forEach((b) => b.el.remove());
    this.bubs = [];
  }
  /** Метки над головами и товарами: что просят и что нужно купить. */
  marks(list) {
    this.mk0 = this.mk0 || [];
    while (this.mk0.length < list.length) {
      const el = document.createElement('div');
      el.innerHTML = '<img alt=""><b></b>';
      $('bubbles').append(el);
      this.mk0.push({ el });
    }
    this.mk0.forEach((k, i) => {
      const o = list[i];
      k.o = o;
      k.el.hidden = !o;
      if (!o) return;
      const key = (o.icon || o.text) + o.ok + o.vip;
      if (k.key === key) return;
      k.key = key;
      k.el.className = 'mk' + (o.ok ? ' ok' : '') + (o.vip ? ' vip' : '');
      k.el.firstChild.hidden = !o.icon;
      if (o.icon) k.el.firstChild.src = this.icon[o.icon];
      k.el.lastChild.textContent = o.text || '';
    });
  }
  frame(dt, cam) {
    for (const k of this.mk0 || []) {
      if (!k.o) continue;
      _v.set(k.o.x, k.o.y, k.o.z);
      const d = _v.distanceTo(cam.position);
      _v.project(cam);
      const vis = _v.z < 1 && Math.abs(_v.x) < 1.05;
      k.el.style.visibility = vis ? 'visible' : 'hidden';
      if (vis)
        k.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px,${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%) scale(${clamp(4.6 / d, 0.5, 1)})`;
    }
    this.bubs = this.bubs.filter((b) => {
      b.t -= dt;
      if (b.t <= 0) {
        b.el.remove();
        return false;
      }
      _v.set(b.pos.x, (b.pos.y || 0) + b.up, b.pos.z);
      const d = _v.distanceTo(cam.position);
      _v.project(cam);
      const vis = _v.z < 1 && d < 70 && Math.abs(_v.x) < 1.1;
      b.el.style.visibility = vis ? 'visible' : 'hidden';
      if (vis)
        b.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * innerWidth}px,${(-_v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%) scale(${clamp(16 / d, 0.6, 1.05)})`;
      return true;
    });
  }

  // ── карта ──
  bakeMap(g) {
    if (this.baked) return;
    const S = 1200,
      k = (this.mk = S / (HALF * 2 + 60)),
      c = (this.baked = document.createElement('canvas'));
    c.width = c.height = S;
    const x = c.getContext('2d'),
      P = (v) => (v + HALF + 30) * k;
    this.P = P;
    x.fillStyle = '#4d5a3a';
    x.fillRect(0, 0, S, S);
    x.fillStyle = '#8d8a84';
    x.fillRect(P(-HALF - ROAD / 2), P(-HALF - ROAD / 2), (HALF * 2 + ROAD) * k, (HALF * 2 + ROAD) * k);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N; j++) {
        x.fillStyle = '#55604a';
        x.beginPath();
        x.roundRect(
          P(blockCenter(i) - BLOCK / 2),
          P(blockCenter(j) - BLOCK / 2),
          BLOCK * k,
          BLOCK * k,
          5 * k,
        );
        x.fill();
      }
    for (const b of g.city.boxes) {
      if (b.h < 2.5 || Math.abs(b.x) > HALF || Math.abs(b.z) > HALF) continue;
      x.save();
      x.translate(P(b.x), P(b.z));
      x.rotate(-Math.atan2(b.s, b.c));
      x.fillStyle =
        b.h > 15 && b.h < 17 && Math.hypot(b.x - g.city.cafePos.bx, b.z - g.city.cafePos.bz) < 5
          ? '#f0622a'
          : '#cdbfa9';
      x.fillRect(-b.hw * k, -b.hd * k, b.hw * 2 * k, b.hd * 2 * k);
      x.restore();
    }
    void PITCH;
  }
  drawMap(g) {
    const x = this.map,
      W = 440,
      z = 1.15,
      car = g.here,
      k = this.mk,
      P = this.P;
    x.save();
    x.clearRect(0, 0, W, W);
    x.beginPath();
    x.arc(220, 220, 220, 0, TAU);
    x.clip();
    x.fillStyle = '#4d5a3a';
    x.fillRect(0, 0, W, W);
    x.translate(220, 262);
    x.rotate((car.mapH ?? car.h) + Math.PI);
    x.scale(z, z);
    x.translate(-P(car.x), -P(car.z));
    x.drawImage(this.baked, 0, 0);
    if (g.route) {
      x.lineCap = x.lineJoin = 'round';
      for (const [w, c] of [
        [17, '#180a05'],
        [10, g.target.cafe ? '#ff8a2a' : '#4dff88'],
      ]) {
        x.lineWidth = w;
        x.strokeStyle = c;
        x.beginPath();
        g.route.forEach((p, i) => (i ? x.lineTo(P(p[0]), P(p[1])) : x.moveTo(P(p[0]), P(p[1]))));
        x.stroke();
      }
    }
    x.restore();
    const s = Math.sin((car.mapH ?? car.h) + Math.PI),
      c = Math.cos((car.mapH ?? car.h) + Math.PI),
      at = (wx, wz) => {
        let a = (wx - car.x) * k * z,
          b = (wz - car.z) * k * z,
          px = a * c - b * s,
          py = a * s + b * c;
        const l = Math.hypot(px, py + 42),
          m = 186;
        if (l > m) {
          px *= m / l;
          py = ((py + 42) * m) / l - 42;
        }
        return [220 + px, 262 + py];
      };
    const icon = (im, wx, wz, r, ring) => {
      const [px, py] = at(wx, wz);
      x.fillStyle = '#180a05';
      x.beginPath();
      x.arc(px, py, r + 5, 0, TAU);
      x.fill();
      x.fillStyle = ring;
      x.beginPath();
      x.arc(px, py, r + 2, 0, TAU);
      x.fill();
      if (im.width) {
        const q = im === this.face ? [165, 0, 335, (335 * im.height) / 500] : [0, 0, im.width, im.height];
        const sc = im.width / (im === this.face ? 500 : im.width);
        x.drawImage(
          im,
          q[0] * sc,
          q[1],
          q[2] * sc,
          im === this.face ? 380 * sc : q[3],
          px - r,
          py - r,
          r * 2,
          r * 2,
        );
      }
    };
    for (const d of g.city.doors) {
      if (d.kind === 'cafe') continue;
      const [px, py] = at(d.x, d.z),
        on = g.target.x === d.x && g.target.z === d.z;
      if (!on && Math.hypot(px - 220, py - 220) > 178) continue;
      const I = SHOP_INFO[d.kind],
        r = on ? 23 : 16;
      x.fillStyle = '#180a05';
      x.beginPath();
      x.arc(px, py, r + 4, 0, TAU);
      x.fill();
      x.fillStyle = I.map;
      x.beginPath();
      x.arc(px, py, r, 0, TAU);
      x.fill();
      x.fillStyle = '#180a05';
      x.font = `${r * 1.25}px Russo`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(I.icon, px, py + 1);
    }
    icon(this.logo, g.city.cafePos.x, g.city.cafePos.front, 25, '#fff3df');
    x.save();
    x.translate(220, 262);
    x.fillStyle = '#fff';
    x.strokeStyle = '#180a05';
    x.lineWidth = 6;
    x.beginPath();
    x.moveTo(0, -20);
    x.lineTo(14, 15);
    x.lineTo(0, 7);
    x.lineTo(-14, 15);
    x.closePath();
    x.stroke();
    x.fill();
    x.restore();
  }
  drawDial(car) {
    const x = this.dial,
      kmh = Math.round(car.abs * 3.6),
      top = { lada: 140, gaz: 120, lambo: 240 }[car.kind];
    x.clearRect(0, 0, 440, 440);
    x.save();
    x.translate(220, 220);
    x.lineCap = 'butt';
    const A = (t) => Math.PI * 0.75 + t * Math.PI * 1.5;
    x.fillStyle = '#180a05b0';
    x.beginPath();
    x.arc(0, 0, 206, 0, TAU);
    x.fill();
    x.lineWidth = 26;
    x.strokeStyle = '#ffffff24';
    x.beginPath();
    x.arc(0, 0, 178, A(0), A(1));
    x.stroke();
    x.strokeStyle = car.rpm > 0.9 ? '#ff5540' : '#f0622a';
    x.beginPath();
    x.arc(0, 0, 178, A(0), A(clamp(car.rpm)));
    x.stroke();
    x.fillStyle = '#fff3df';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '26px Rub';
    for (let i = 0; i <= 6; i++) {
      const a = A(i / 6);
      x.fillText(Math.round((top * i) / 6), Math.cos(a) * 132, Math.sin(a) * 132);
    }
    const a = A(clamp(kmh / top, 0, 1.02));
    x.strokeStyle = '#fff';
    x.lineWidth = 8;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(Math.cos(a) * 74, Math.sin(a) * 74);
    x.lineTo(Math.cos(a) * 158, Math.sin(a) * 158);
    x.stroke();
    x.font = '74px Russo';
    x.fillText(kmh, 0, 0);
    x.font = '26px Rub';
    x.fillText('км/ч', 0, 50);
    x.fillStyle = '#f2c14e';
    x.font = '40px Russo';
    x.fillText(car.reversing ? 'R' : car.abs < 0.3 ? 'N' : car.gear, 0, 130);
    x.restore();
  }
}
