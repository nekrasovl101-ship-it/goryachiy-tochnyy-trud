// Точка входа: загрузка, управление, камера, главный цикл и картинка.
import { lock } from './lock.js';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { setAnisotropy } from './textures.js';
import { steps, setNight } from './materials.js';
import { initWet, wet, GroundReflection, puddleAt } from './wet.js';
import { City, LIMIT, roadPos, N } from './city.js';
import { Sky } from './sky.js';
import { makeCar, setCarLights, fleetPaint, swingDoor } from './cars.js';
import { LiveCube, gloss } from './gloss.js';
import { ScenePass, GradePass } from './cinema.js';
import { Crowd, Walker, blocked } from './people.js';
import { Body, Wardrobe } from './actor.js';
import { CafeRoom, ShopRoom } from './rooms.js';
import { bagModel, foodModel, PRODUCTS } from './products.js';
import { Vehicle } from './vehicle.js';
import { Traffic } from './traffic.js';
import { Particles, Rain, SkidMarks, Junk } from './particles.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { LINES } from './characters.js';
import { clamp, damp, lerp, smooth, angDiff, TAU } from './util.js';
import cover from '../assets/cover.webp';
import kir from '../assets/kir.webp';
import bum_face from '../assets/bum_face.webp';
import bum_face_red from '../assets/bum_face_red.webp';
import heroTex from '../assets/hero.webp';
import heroMask from '../assets/hero_mask.png';
import logo from '../assets/logo.webp';
import card_lada from '../assets/card_lada.webp';
import card_gaz from '../assets/card_gaz.webp';
import card_lambo from '../assets/card_lambo.webp';

const ASSETS = {
  cover,
  kir,
  bum_face,
  bum_face_red,
  logo,
  card_lada,
  card_gaz,
  card_lambo,
};
const loadImage = (u) =>
  new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = u;
  });
const V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  tick = () => new Promise((r) => setTimeout(r, 0));

class App {
  constructor() {
    this.settings = { quality: 1, sound: 2 };
    try {
      Object.assign(this.settings, JSON.parse(localStorage.getItem('gtt-set')) || {});
    } catch {
      /* без памяти */
    }
    this.touch = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches;
    this.audio = new Audio();
    this.ui = new UI(ASSETS, this);
    this.keys = {};
    this.orbit = { yaw: 0, pitch: 0, t: 0, drag: false };
    this.camMode = 0;
    this.paused = false;
    this.shake = 0;
    this.weather = { cloud: 0.45, rain: 0 };
    this.time = 0;
    this.stat = { acc: 0, n: 0, scale: 1 };
  }
  async load() {
    const canvas = document.getElementById('view');
    let r;
    try {
      r = this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      document.getElementById('loadText').textContent =
        'Браузер не дал запустить 3D. Включи аппаратное ускорение или открой игру в Chrome.';
      return;
    }
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    setAnisotropy(r.capabilities.getMaxAnisotropy());
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 1, 0.16, 1600);
    this.cam.layers.enable(1);
    this.cam.position.set(0, 5, 0);
    const total = steps.length + 22;
    let k = 0;
    const prog = async (t) => {
      this.ui.progress(++k / total, t);
      await tick();
    };
    this.tex = {};
    await Promise.all(
      Object.entries(ASSETS)
        .filter(([n]) => !/card|cover/.test(n))
        .map(async ([n, u]) => {
          const t = await new THREE.TextureLoader().loadAsync(u);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          this.tex[n] = t;
        }),
    );
    await prog('Разогреваем борщ');
    initWet();
    for (const [name, fn] of steps) {
      await prog(name);
      fn();
    }
    this.sky = new Sky(this.scene, r);
    this.city = new City(this.scene, { logo: this.tex.logo });
    for (const name of this.city.build()) await prog(name);
    await prog('Выгоняем машины');
    this.traffic = new Traffic(this.scene, this.city);
    this.city.finalizeColliders();
    this.parts = new Particles(this.scene);
    this.rain = new Rain(this.scene);
    this.skid = new SkidMarks(this.scene);
    this.junk = new Junk(this.scene, this.city);
    this.scatter();
    this.lights();
    this.arrow();
    this.refl = new GroundReflection(r);
    this.cube = new LiveCube(128);
    this.heroes = {};
    this.world = []; // все машины, в которые можно сесть, кроме потока и парковок
    for (const c of ['lada', 'gaz', 'lambo']) {
      const m = makeCar(c, c, true);
      this.scene.add(m.group);
      const w = { model: m, veh: new Vehicle(this.city, c, m.info), hero: c };
      this.heroes[c] = w;
      this.world.push(w);
    }
    await prog('Одеваем прохожих');
    const ht = await new THREE.TextureLoader().loadAsync(heroTex);
    ht.colorSpace = THREE.SRGBColorSpace;
    ht.anisotropy = 8;
    this.ward = new Wardrobe(ht, await loadImage(heroMask), [this.tex.bum_face.image]);
    this.body = new Body(this.ward, 'hero', 0, 0);
    this.scene.add(this.body.g);
    this.crowd = new Crowd(this.scene, this.city, this.ward);
    this.rooms = {};
    await prog('Накрываем столы в кафе');
    this.rooms.cafe = new CafeRoom(this);
    for (const [k, t] of [
      ['market', 'Завозим пельмени'],
      ['bakery', 'Печём батоны'],
      ['grill', 'Крутим шаурму'],
    ]) {
      await prog(t);
      this.rooms[k] = new ShopRoom(this, k);
    }
    this.room = null;
    this.viewRT = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.HalfFloatType });
    this.viewCam = new THREE.PerspectiveCamera(62, 2, 0.3, 900);
    this.viewCam.layers.enable(1);
    this.icons();
    this.walker = new Walker(this.city);
    this.onFoot = false;
    this.look = { yaw: 0, pitch: 0.12 };
    this.stolen = [];
    this.game = new Game({
      app: this,
      scene: this.scene,
      city: this.city,
      ui: this.ui,
      audio: this.audio,
      parts: this.parts,
      sky: this.sky,
      weather: this.weather,
      car: null,
    });
    this.game.seat(this.rooms.cafe);
    this.selectCar(this.game.save.car in this.heroes ? this.game.save.car : 'lada');
    await prog('Накрываем на стол');
    this.composer();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.controls(canvas);
    this.toMenu();
    this.frame(0, true);
    await prog('Готово');
    this.ui.loaded();
    this.last = performance.now();
    r.setAnimationLoop((t) => this.loop(t));
  }
  /** Картинки товаров для сумки и списка заказов: снимаются с самих моделей. */
  icons() {
    const r = this.renderer,
      n = 128,
      rt = new THREE.WebGLRenderTarget(n, n, { samples: 4 }),
      sc = new THREE.Scene(),
      cam = new THREE.PerspectiveCamera(26, 1, 0.01, 10),
      l = new THREE.DirectionalLight('#fff', 2.6),
      px = new Uint8Array(n * n * 4),
      cv = document.createElement('canvas');
    cv.width = cv.height = n;
    l.position.set(1, 2, 2);
    sc.add(l, new THREE.HemisphereLight('#fff', '#a08060', 1.6));
    sc.environment = this.rooms.cafe.scene.environment;
    sc.environmentIntensity = 0.5;
    const g = cv.getContext('2d'),
      box = new THREE.Box3(),
      c = V3(0, 0, 0),
      z = V3(0, 0, 0);
    this.ui.icon = {};
    for (const id in PRODUCTS) {
      const m = foodModel(id);
      sc.add(m);
      box.setFromObject(m);
      box.getCenter(c);
      const d = box.getSize(z).length() * 1.85;
      cam.position.set(c.x + d * 0.35, c.y + d * 0.55, c.z + d * 0.8);
      cam.lookAt(c);
      r.setRenderTarget(rt);
      r.setClearColor('#000', 0);
      r.clear();
      r.render(sc, cam);
      r.readRenderTargetPixels(rt, 0, 0, n, n, px);
      const im = g.createImageData(n, n);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const a = ((n - 1 - y) * n + x) * 4,
            b = (y * n + x) * 4;
          for (let k = 0; k < 3; k++)
            im.data[b + k] = 255 * Math.min(1, (px[a + k] / 255) * 1.1) ** (1 / 2.2);
          im.data[b + 3] = px[a + 3];
        }
      g.putImageData(im, 0, 0);
      this.ui.icon[id] = cv.toDataURL();
      sc.remove(m);
    }
    r.setRenderTarget(null);
    rt.dispose();
  }
  scatter() {
    const j = this.junk,
      c = this.city,
      free = (x, z) => !c.near(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < (o.r || 1) + 0.5);
    let s = 7;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 64; i++) {
      const a = roadPos(Math.floor(rnd() * (N + 1))) + (rnd() < 0.5 ? -1 : 1) * (8.2 + rnd() * 1.4),
        b = (rnd() * 2 - 1) * 235,
        [x, z] = rnd() < 0.5 ? [a, b] : [b, a];
      if (Math.abs(x) < LIMIT - 1 && Math.abs(z) < LIMIT - 1 && free(x, z))
        j.add(rnd() < 0.5 ? 'box' : 'bag', x, z);
    }
    const q = c.cafePos;
    for (const d of [-9, 9]) for (let i = 0; i < 2; i++) j.add('cone', q.x + d, q.z - 1 + i * 2.5);
    for (let i = 0; i < 5; i++) {
      const x = roadPos(5) - 5.6 + i * 0.5,
        z = roadPos(5) + 20 + i * 3;
      j.add('cone', x, z);
    }
  }
  lights() {
    this.lampPool = Array.from({ length: 5 }, () => {
      const l = new THREE.PointLight('#ffb469', 0, 26, 1.7);
      this.scene.add(l);
      return l;
    });
    this.firePool = Array.from({ length: 2 }, () => {
      const l = new THREE.PointLight('#ff7a2a', 0, 13, 1.8);
      this.scene.add(l);
      return l;
    });
    this.cafeLight = new THREE.PointLight('#ffb15e', 0, 30, 1.6);
    const c = this.city.cafePos;
    this.cafeLight.position.set(c.x, 4.2, c.front + 6);
    this.scene.add(this.cafeLight);
    this.head = new THREE.SpotLight('#fff1d6', 0, 70, 0.5, 0.6, 0.9);
    this.scene.add(this.head, this.head.target);
  }
  arrow() {
    const s = new THREE.Shape();
    s.moveTo(0, 0.95);
    s.lineTo(0.62, 0.05);
    s.lineTo(0.24, 0.05);
    s.lineTo(0.24, -0.75);
    s.lineTo(-0.24, -0.75);
    s.lineTo(-0.24, 0.05);
    s.lineTo(-0.62, 0.05);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 0.16,
      bevelSize: 0.05,
      bevelThickness: 0.05,
      bevelSegments: 2,
    })
      .translate(0, 0, -0.08)
      .rotateX(Math.PI / 2);
    this.ptr = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: '#f2c14e',
        emissive: '#f08a1e',
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.3,
      }),
    );
    this.ptr.rotation.order = 'YXZ';
    this.ptr.rotation.x = -0.75;
    this.ptr.visible = false;
    this.ptr.layers.set(1);
    this.scene.add(this.ptr);
  }

  composer() {
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.comp = new EffectComposer(this.renderer, rt);
    this.view = new ScenePass(this.scene, this.cam);
    this.comp.addPass(this.view);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.6, 1);
    this.comp.addPass(this.bloom);
    this.comp.addPass(new OutputPass());
    this.grade = new GradePass();
    this.comp.addPass(this.grade);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      q = this.settings.quality,
      pr = Math.min(devicePixelRatio, [1, 1.25, 2][q]) * this.stat.scale;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.comp.setPixelRatio(pr);
    this.comp.setSize(w, h);
    this.cube.enabled = q > 0;
    this.refl.enabled = q > 0;
    this.refl.resize(w, h, [0, 0.4, 0.7][q] * Math.min(1.4, pr));
    const sh = this.sky.sun.shadow,
      sm = [1536, 2048, 4096][q];
    if (sh.mapSize.x !== sm) {
      sh.mapSize.set(sm, sm);
      sh.map?.dispose();
      sh.map = null;
    }
    this.sky.setShadowRange([60, 80, 95][q]);
    this.city.tufts.forEach((t) => {
      t.visible = q > 0;
    });
    this.parts.u.uH.value = (h * pr) / (2 * Math.tan((this.cam.fov * Math.PI) / 360));
  }
  toggle(k) {
    const s = this.settings;
    s[k] = (s[k] + 2) % 3;
    this.stat.scale = 1;
    if (k === 'quality') this.resize();
    else this.sound();
    try {
      localStorage.setItem('gtt-set', JSON.stringify(s));
    } catch {
      /* ок */
    }
  }
  sound() {
    this.audio.setOn(this.settings.sound > 0);
    this.audio.setMusic(this.settings.sound > 1);
  }

  get actor() {
    return this.onFoot ? this.walker : this.car;
  }
  /** Машина выбрана в меню; за рулём всегда твой персонаж. */
  selectCar(k) {
    this.hero = k;
    this.take(this.heroes[k]);
    this.game.save.car = k;
    this.game.capKind = k;
    this.game.store();
    if (this.game.state === 'menu') this.toMenu();
  }
  take(w) {
    if (w.box) this.city.removeBox(w.box);
    w.box = null;
    this.cur = w;
    this.car = w.veh;
    this.model = w.model;
    this.onFoot = false;
    this.game.car = this.car;
    this.game.applyUpgrades();
    this.setDriver(w.model, true);
  }
  /** Сажает героя в салон (или выпускает из него). */
  setDriver(m, on) {
    const g = this.body.g;
    if (!on) {
      if (g.parent === m.chassis) this.out();
      return;
    }
    const d = m.info.driver;
    m.chassis.add(g);
    this.ride = null;
    swingDoor(m, 0, 0);
    g.position.set(d[0], d[1] - 0.97 * d[3], d[2]);
    g.rotation.set(0, 0, 0);
    g.scale.setScalar(d[3]);
  }
  out() {
    const g = this.body.g;
    (this.room ? this.room.scene : this.scene).add(g);
    g.scale.setScalar(1);
  }
  /** Посадка и высадка: дверь открывается, герой садится, дверь закрывается. */
  startRide(dir, side, from, done) {
    this.ride = { t: 0, dir, side, from, done, dur: dir > 0 ? 0.95 : 0.8 };
    this.audio.sfx('door');
  }
  stepRide(dt) {
    const r = this.ride,
      m = this.model,
      g = this.body.g,
      d = m.info.driver;
    r.t = Math.min(1, r.t + dt / r.dur);
    const k = r.dir > 0 ? r.t : 1 - r.t,
      e = smooth(0.22, 0.72, k),
      lam = m.kind === 'lambo' ? Math.sin(Math.PI * e) * 0.35 : Math.sin(Math.PI * e) * 0.06;
    swingDoor(
      m,
      r.side,
      r.dir > 0
        ? Math.min(smooth(0, 0.28, k), 1 - smooth(0.72, 1, k))
        : Math.min(smooth(1, 0.72, k), smooth(0, 0.3, k)),
    );
    g.position.set(
      lerp(r.from[0], d[0], e),
      lerp(r.from[1], d[1] - 0.97 * d[3], smooth(0.35, 0.72, k)) + lam,
      lerp(r.from[2], d[2], e),
    );
    g.scale.setScalar(lerp(1, d[3], e));
    g.rotation.y = lerp(r.side * -Math.PI * 0.5 * (k < 0.5 ? 1 : 1), 0, smooth(0.3, 0.75, k));
    this.rideIn = k > 0.38;
    if (r.t >= 1) {
      this.ride = null;
      swingDoor(m, 0, 0);
      r.done?.();
    }
  }

  // ── помещения ──
  fade(fn) {
    if (this.fading) return;
    this.fading = true;
    const f = document.getElementById('fade');
    f.classList.add('on');
    setTimeout(() => {
      fn();
      this.camPos = null;
      setTimeout(() => {
        f.classList.remove('on');
        this.fading = false;
      }, 90);
    }, 230);
  }
  findDoor() {
    const p = this.walker;
    return this.city.doors.find((d) => Math.hypot(d.x - p.x, d.z - p.z) < 1.7 && p.alt < 0.5);
  }
  enterRoom(d) {
    this.audio.sfx('bell');
    this.fade(() => {
      const r = this.rooms[d.kind],
        c = this.viewCam,
        s = Math.sin(d.h),
        k = Math.cos(d.h);
      // снимок улицы для окон
      c.position.set(d.x + s * 0.6, 2.1, d.z + k * 0.6);
      c.lookAt(d.x + s * 20, 1.7, d.z + k * 20);
      c.updateMatrixWorld();
      this.body.g.visible = false;
      this.renderer.setRenderTarget(this.viewRT);
      this.renderer.clear();
      this.renderer.render(this.scene, c);
      this.renderer.setRenderTarget(null);
      this.body.g.visible = true;
      r.view.material.map = this.viewRT.texture;
      r.view.material.needsUpdate = true;
      r.door = d;
      this.room = r;
      const p = this.walker;
      p.city = r;
      p.baseY = undefined;
      p.place(...r.spawn);
      this.look.yaw = Math.PI;
      this.look.pitch = 0.16;
      r.scene.add(this.body.g, this.parts.mesh);
      this.parts.reset();
      this.ui.clear();
      this.body.first = true;
      if (d.kind !== 'cafe')
        setTimeout(() => this.room === r && this.game.say(r.clerk, 'Здравствуйте! Выбирай', 2.2), 500);
    });
  }
  leaveRoom() {
    this.audio.sfx('bell');
    this.fade(() => this.quitRoom());
  }
  quitRoom() {
    const r = this.room;
    if (!r) return;
    const p = this.walker,
      d = r.door;
    this.room = null;
    p.city = this.city;
    p.baseY = undefined;
    p.place(d.x + Math.sin(d.h) * 0.5, d.z + Math.cos(d.h) * 0.5, d.h);
    this.look.yaw = d.h;
    this.look.pitch = 0.12;
    this.scene.add(this.body.g, this.parts.mesh);
    this.parts.reset();
    this.ui.clear();
    this.body.first = true;
  }
  /** Рука тянется за товаром или отдаёт еду. */
  hand() {
    this.reach = 0.5;
  }
  /** Герой: поза, место, пакет в руке. */
  hero3d(dt) {
    const B = this.body,
      w = this.walker,
      g = this.game;
    this.reach = Math.max(0, (this.reach || 0) - dt);
    const bag = g.cargo.length && this.onFoot && g.state !== 'menu' ? bagModel() : null;
    if (bag !== (B.item || null)) B.hold(bag);
    if (this.ride) this.stepRide(dt);
    if (this.onFoot) {
      B.g.position.set(w.x, w.y, w.z);
      B.g.rotation.y = w.h;
      B.visible = this.camMode !== 2 || g.state !== 'play';
      B.update(dt, {
        sp: w.sp,
        ph: w.ph,
        air: w.air,
        fall: w.fall,
        carry: !!bag,
        pose: this.reach > 0 ? 'reach' : 'walk',
        look: angDiff(w.h, this.look.yaw) * 0.5,
      });
    } else {
      B.visible = true;
      const seated = !this.ride || this.rideIn;
      B.update(dt, {
        pose: seated ? 'drive' : 'walk',
        steer: -this.car.steer * 1.6,
        lean: this.model.info.driver[4],
      });
    }
  }
  /** Всё по местам: угнанное возвращается хозяевам, три своих машины стоят у кафе. */
  resetWorld(menu) {
    this.quitRoom();
    this.ride = null;
    for (const w of this.world) {
      if (w.box) this.city.removeBox(w.box);
      w.box = null;
      if (!w.hero) this.scene.remove(w.model.group);
    }
    this.world = this.world.filter((w) => w.hero);
    for (const p of this.stolen) {
      p.box = this.city.addBox(p.x, p.z, p.box.hw * 2, p.box.hd * 2, p.r, p.box.h);
      this.traffic.parked.push(p);
    }
    this.stolen = [];
    while (this.traffic.cars.length < 18)
      this.traffic.cars.push(this.traffic.fresh(this.traffic.cars.length));
    const c = this.city.cafePos;
    let i = 0;
    for (const w of this.world) {
      const mine = w.hero === this.hero;
      w.model.group.visible = mine || !menu;
      w.veh.place(
        mine ? c.x - (menu ? 0 : 4) : c.x + 13 + i++ * 7.5,
        c.z + (mine && !menu ? 3 : 0),
        Math.PI / 2,
      );
      if (!mine && !menu) this.park(w);
      else if (!mine) this.setDriver(w.model, false);
    }
    this.take(this.heroes[this.hero]);
    this.traffic.blockers = this.world.filter((w) => w !== this.cur && !menu).map((w) => w.veh);
  }
  /** Машина остаётся стоять: препятствие, фары погашены, за рулём никого. */
  park(w) {
    const v = w.veh;
    v.vx = v.vz = v.yaw = 0;
    v.slip = 0;
    w.box = this.city.addBox(v.x, v.z, v.spec.width * 0.95, v.spec.L * 0.96, v.h, v.spec.H);
    this.setDriver(w.model, false);
    setCarLights(w.model, { night: 0 });
    w.model.lamps.head.material.emissiveIntensity = 0.05;
    this.poseCar(w, 0);
  }
  poseCar(w, turn) {
    const m = w.model,
      car = w.veh;
    m.group.position.set(car.x, car.y, car.z);
    m.group.rotation.set(0, car.h, 0);
    m.chassis.rotation.set(car.baseP + car.pitch, 0, car.baseR + car.roll, 'YXZ');
    m.wheels.forEach((q, i) => {
      q.steer.position.y = q.baseY + car.wheelY[i] - car.y;
      if (q.front) q.steer.rotation.y = car.steer;
      q.spin.rotation.x = car.spin;
    });
    void turn;
  }

  /** Ближайшая машина, до двери которой можно дотянуться. */
  findCar() {
    const p = this.walker;
    let best = null,
      bd = 1.9;
    const test = (x, z, h, W, L, o) => {
      const dx = p.x - x,
        dz = p.z - z;
      if (dx * dx + dz * dz > 40) return;
      const s = Math.sin(h),
        c = Math.cos(h),
        a = Math.max(0, Math.abs(dx * c - dz * s) - W / 2),
        b = Math.max(0, Math.abs(dx * s + dz * c) - L / 2),
        d = Math.hypot(a, b);
      if (d < bd) {
        bd = d;
        best = o;
      }
    };
    for (const w of this.world) {
      const v = w.veh;
      test(v.x, v.z, v.h, v.spec.width, v.spec.L, { w, kind: v.kind, own: !!w.hero });
    }
    const F = this.traffic.fleets;
    for (const c of this.traffic.cars)
      test(c.x, c.z, c.h + c.spinOff, F[c.kind].info.width, F[c.kind].info.L, { c, kind: c.kind });
    for (const q of this.traffic.parked)
      test(q.x, q.z, q.r, F[q.kind].info.width, F[q.kind].info.L, { q, kind: q.kind });
    return best;
  }
  door() {
    if (this.game.state !== 'play' || this.paused) return;
    if (this.ride || this.fading) return;
    if (this.room) return void (this.walker.down <= 0 && this.room.near1(this.walker)?.use());
    if (this.onFoot) {
      if (this.walker.down > 0) return;
      const d = this.findDoor(),
        f = this.findCar();
      if (d) this.enterRoom(d);
      else if (f) this.enter(f);
    } else if (this.car.abs > 4) this.ui.popup('Сначала притормози', 'bad');
    else this.exit();
  }
  enter(f) {
    let w = f.w;
    if (!w) {
      const src = f.c || f.q,
        m = makeCar(f.kind, 'fleet', true);
      m.chassis.children.forEach((k) => {
        if (k.name === 'fleet') k.material = fleetPaint(src.col);
      });
      this.scene.add(m.group);
      w = { model: m, veh: new Vehicle(this.city, f.kind, m.info) };
      const v = w.veh;
      if (f.c) {
        v.place(src.x, src.z, src.h + src.spinOff);
        v.vx = Math.sin(src.h) * src.v;
        v.vz = Math.cos(src.h) * src.v;
        this.traffic.cars.splice(this.traffic.cars.indexOf(src), 1);
        this.traffic.cars.push(this.traffic.fresh(Math.floor(Math.random() * 10), v));
        // хозяин выскакивает и убегает, размахивая руками
        const sx = Math.cos(v.h),
          sz = -Math.sin(v.h),
          q = Math.sign((this.walker.x - v.x) * sx + (this.walker.z - v.z) * sz) || 1,
          n = this.crowd.spawn(v.x - sx * q * 1.6, v.z - sz * q * 1.6, { temp: true });
        n.scare = 5;
        n.panic = true;
        n.sx = -sx * q * 9 - Math.sin(v.h) * 6;
        n.sz = -sz * q * 9 - Math.cos(v.h) * 6;
        this.ui.bubble(
          n,
          ['Караул, угнали!', 'Э! Моя ласточка!', 'Верни, я в кредит брал!'][Math.floor(Math.random() * 3)],
          3,
          2.2,
        );
      } else {
        v.place(src.x, src.z, src.r);
        this.traffic.parked.splice(this.traffic.parked.indexOf(src), 1);
        this.city.removeBox(src.box);
        this.stolen.push(src);
      }
      this.world.push(w);
      this.trim();
    }
    // откуда герой садится — в координатах машины
    const p = this.walker,
      v = w.veh,
      sn = Math.sin(v.h),
      cs = Math.cos(v.h),
      lx = (p.x - v.x) * cs - (p.z - v.z) * sn,
      side = lx >= 0 ? 1 : -1;
    this.take(w);
    if (w.hero) this.game.capKind = w.hero;
    this.startRide(1, side, [side * (v.spec.width / 2 + 0.45), 0, w.model.info.driver[2] + 0.25]);
    this.orbit.yaw = angDiff(w.veh.h, this.look.yaw);
    this.orbit.pitch = 0;
    this.orbit.t = 0.4;
    this.camH = w.veh.h;
    this.traffic.blockers = this.world.filter((o) => o !== w).map((o) => o.veh);
  }
  exit() {
    const v = this.car,
      p = this.walker,
      s = Math.sin(v.h),
      c = Math.cos(v.h),
      W = v.spec.width / 2 + 0.55,
      L = v.spec.L / 2 + 0.6;
    // водительская дверь, пассажирская, сзади, спереди
    const spot = [
      [W, 0.2],
      [-W, 0.2],
      [0, -L],
      [0, L],
    ]
      .map(([a, b]) => [v.x + a * c + b * s, v.z - a * s + b * c])
      .map((q, i) => [...q, i])
      .find(([x, z]) => !blocked(this.city, x, z, 0.32));
    if (!spot) return this.ui.popup('Дверь не открыть — отъедь', 'bad');
    const finish = () => {
      this.park(this.cur);
      p.baseY = undefined;
      p.place(spot[0], spot[1], spot[2] < 2 ? v.h + (spot[2] ? -1 : 1) * Math.PI * 0.5 : v.h);
      this.look.yaw = v.h + this.orbit.yaw;
      this.look.pitch = 0.12;
      this.onFoot = true;
      this.out();
      this.game.car = p;
      this.traffic.blockers = this.world.map((o) => o.veh);
    };
    if (spot[2] > 1) {
      this.audio.sfx('door');
      return finish();
    }
    const side = spot[2] ? -1 : 1;
    this.startRide(-1, side, [side * W, 0, 0.2], finish);
  }
  /** Брошенных чужих машин не больше восьми: дальняя исчезает. */
  trim() {
    const a = this.actor,
      l = this.world
        .filter((w) => !w.hero && w !== this.cur)
        .sort((p, q) => Math.hypot(q.veh.x - a.x, q.veh.z - a.z) - Math.hypot(p.veh.x - a.x, p.veh.z - a.z));
    if (l.length < 8) return;
    const w = l[0];
    if (w.box) this.city.removeBox(w.box);
    this.scene.remove(w.model.group);
    this.world.splice(this.world.indexOf(w), 1);
  }
  shiftTime() {
    if (!this.game.free) return;
    this.sky.hour = (this.sky.hour + 3) % 24;
    this.sky.envTimer = 0;
    if (this.paused) this.redraw();
  }
  shiftWeather() {
    if (!this.game.free) return;
    const r = this.weather.rain ? 0 : 1;
    this.weather.rain = r;
    this.weather.cloud = r ? 0.95 : 0.4;
    if (this.paused) {
      this.weather.now = r;
      this.sky.cloud = this.weather.cloud;
      this.sky.envTimer = 0;
      this.redraw();
    }
  }
  redraw() {
    this.sky.update(0, this.actor, this.weather.now);
    this.renderer.toneMappingExposure = this.sky.exposure;
    this.draw();
  }
  toMenu() {
    if (this.game.state === 'play') this.game.store();
    for (const o of [...this.game.orders]) this.game.close(o);
    this.game.state = 'menu';
    this.paused = false;
    document.exitPointerLock?.();
    this.resetWorld(true);
    this.weather.rain = 0;
    this.weather.cloud = 0.45;
    this.sky.hour = 17.3;
    this.ptr.visible = false;
    if (!this.crowd.list.length) this.crowd.fill(30, this.car);
    this.ui.menu(this.game);
  }
  play(free = false) {
    this.audio.start();
    this.sound();
    this.paused = false;
    document.activeElement?.blur();
    for (const id of ['pay', 'pop', 'ban']) document.getElementById(id).classList.remove('on');
    this.resetWorld(false);
    this.game.startShift(free);
    this.crowd.fill(30, this.car);
    this.orbit.yaw = this.orbit.pitch = 0;
    this.camPos = null;
  }
  setPause(v) {
    if (this.game.state !== 'play') return;
    this.paused = v;
    if (v) document.exitPointerLock?.();
    this.ui.pause(v);
    if (this.audio.ctx) v ? this.audio.ctx.suspend() : this.audio.ctx.resume();
    if (!v) document.activeElement?.blur();
  }

  controls(cv) {
    const K = this.keys,
      map = {
        KeyW: 'gas',
        ArrowUp: 'gas',
        KeyS: 'brake',
        ArrowDown: 'brake',
        KeyA: 'left',
        ArrowLeft: 'left',
        KeyD: 'right',
        ArrowRight: 'right',
        Space: 'hand',
        ShiftLeft: 'run',
        ShiftRight: 'run',
      };
    addEventListener('keydown', (e) => {
      if (e.repeat && !map[e.code]) return;
      if (map[e.code]) {
        if (this.game.state === 'play' && !this.paused) e.preventDefault();
        K[map[e.code]] = true;
      }
      if (this.game.state !== 'play') return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.setPause(!this.paused);
      if (this.paused) return;
      if (e.code === 'KeyC') {
        this.camMode = (this.camMode + 1) % 3;
        this.camPos = null;
      }
      if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') {
        e.preventDefault();
        this.door();
      }
      if (e.code === 'KeyT') this.shiftTime();
      if (e.code === 'KeyG') this.shiftWeather();
      if (e.code === 'KeyR') this.rescue();
      if (e.code === 'KeyH' && !this.onFoot)
        this.audio.sfx('horn', { lada: 430, gaz: 290, lambo: 560 }[this.car.kind]);
      if (e.code === 'KeyM') {
        this.settings.sound = this.settings.sound > 1 ? 1 : 2;
        this.sound();
      }
    });
    addEventListener('keyup', (e) => {
      if (map[e.code]) K[map[e.code]] = false;
    });
    addEventListener('blur', () => {
      for (const k in K) K[k] = false;
      if (this.game.state === 'play' && !this.paused) this.setPause(true);
    });
    document.addEventListener(
      'visibilitychange',
      () => document.hidden && !this.paused && this.setPause(true),
    );
    let px = 0,
      py = 0;
    cv.addEventListener('pointerdown', (e) => {
      this.orbit.drag = true;
      px = e.clientX;
      py = e.clientY;
      if (
        e.pointerType === 'mouse' &&
        this.game.state === 'play' &&
        !this.paused &&
        !document.pointerLockElement
      ) {
        // мышь «захватывается», как в больших играх; если браузер не дал — работает перетаскивание
        try {
          cv.requestPointerLock?.()?.catch?.(() => {});
        } catch {
          /* ок */
        }
      }
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* ок */
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const lock = document.pointerLockElement === cv;
      if (!this.orbit.drag && !lock) return;
      const k = lock ? 0.45 : 1,
        dx = (lock ? e.movementX : e.clientX - px) * k,
        dy = (lock ? e.movementY : e.clientY - py) * k;
      px = e.clientX;
      py = e.clientY;
      if (this.onFoot && this.game.state === 'play') {
        this.look.yaw -= dx * 0.006;
        this.look.pitch = clamp(this.look.pitch + dy * 0.005, -0.5, 1.1);
        return;
      }
      this.orbit.yaw -= dx * 0.006;
      this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.004, -0.25, 0.9);
      this.orbit.t = 1.6;
    });
    for (const n of ['pointerup', 'pointercancel'])
      cv.addEventListener(n, () => {
        this.orbit.drag = false;
      });
    document.addEventListener('pointerlockchange', () => {
      const on = document.pointerLockElement === cv;
      if (this.locked && !on && this.game.state === 'play' && !this.paused) this.setPause(true); // вышли по Esc
      this.locked = on;
    });
    document.querySelectorAll('#touch button').forEach((b) => {
      const k = b.dataset.k,
        set = (v) => (e) => {
          e.preventDefault();
          if (k === 'pause') {
            if (v) this.setPause(true);
          } else if (k === 'act') {
            if (v) this.door();
          } else K[k] = v;
        };
      b.addEventListener('pointerdown', set(true));
      for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(false));
    });
  }
  input() {
    const K = this.keys,
      o = {
        gas: K.gas ? 1 : 0,
        brake: K.brake ? 1 : 0,
        steer: (K.right ? 1 : 0) - (K.left ? 1 : 0),
        hand: !!K.hand,
        run: !!K.run || this.touch,
        y: 0,
      };
    let ax = 0;
    const p = navigator.getGamepads?.()?.[0];
    if (p) {
      if (Math.abs(p.axes[0]) > 0.12) o.steer = p.axes[0];
      o.gas = Math.max(o.gas, p.buttons[7]?.value || 0);
      o.brake = Math.max(o.brake, p.buttons[6]?.value || 0);
      o.hand = o.hand || !!p.buttons[0]?.pressed;
      o.run = o.run || !!p.buttons[10]?.pressed;
      if (Math.abs(p.axes[1]) > 0.15) o.y = -p.axes[1];
      const rx = Math.abs(p.axes[2]) > 0.15 ? p.axes[2] : 0;
      if (rx) {
        this.look.yaw -= rx * 0.045;
        this.orbit.yaw -= rx * 0.03;
        this.orbit.t = 0.8;
      }
      const y = !!p.buttons[3]?.pressed;
      if (y && !this.padY) this.door();
      this.padY = y;
    }
    o.x = o.steer;
    o.y = o.y || (K.gas ? 1 : 0) - (K.brake ? 1 : 0);
    o.jump = o.hand;
    void ax;
    return o;
  }
  rescue() {
    if (this.room) return this.walker.place(...this.room.spawn);
    const c = this.actor,
      k = (v) => roadPos(clamp(Math.round((v - roadPos(0)) / 84), 0, N)),
      x = k(c.x),
      z = k(c.z);
    if (Math.abs(c.x - x) < Math.abs(c.z - z)) c.place(x - 3.4, clamp(c.z, -245, 245), 0);
    else c.place(clamp(c.x, -245, 245), z + 3.4, Math.PI / 2);
    this.camPos = null;
  }

  /** Что происходит при ударах и брызгах. */
  events() {
    const a = this;
    return (this._ev = this._ev || {
      crash(p, x, z) {
        a.shake = Math.min(1, a.shake + p * 0.05);
        if (p > 2.5 && (!a.lastHit || a.time - a.lastHit > 0.15)) {
          a.lastHit = a.time;
          a.audio.sfx('crash', p);
          a.parts.sparks(x, 0.6, z, Math.min(24, p * 2));
        }
        a.game.onCrash(p);
      },
      splash(x, z, vx, vz, p, i) {
        a.sp = a.sp || [0, 0, 0, 0];
        if (a.time < a.sp[i]) return;
        a.sp[i] = a.time + 0.035;
        a.parts.splash(x, z, vx, vz, p);
        if (a.time > (a.sps || 0)) {
          a.sps = a.time + 0.3;
          a.audio.sfx('splash', clamp(p));
        }
      },
      bumped(n) {
        a.audio.sfx('bump');
        if (!n.mute)
          a.ui.bubble(
            n,
            ['Ты чё творишь?!', 'Я на зебре шёл!', 'Ай, мои семечки!', 'Номер запомнил!'][
              Math.floor(Math.random() * 4)
            ],
            2.2,
            2.1,
          );
        n.mute = 5;
      },
      scared(n) {
        if (n.mute) return;
        n.mute = 6;
        if (Math.random() < 0.5)
          a.ui.bubble(n, ['Ой, мамочки!', 'Куда летишь?!', 'Псих!'][Math.floor(Math.random() * 3)], 1.8, 2.1);
      },
      jump() {
        a.audio.sfx('step', 1);
      },
      land(v) {
        a.audio.sfx('step', 1);
        if (v > 5) a.shake = 0.15;
      },
      step(p) {
        const w = !a.room && p.alt < 0.05 && a.city.ground(p.x, p.z) < 0.05 ? puddleAt(p.x, p.z) : 0;
        if (w > 0.3) {
          a.audio.sfx('splat');
          a.parts.splash(p.x, p.z, p.vx, p.vz, 0.12);
        } else a.audio.sfx('step', clamp(p.sp / 6));
      },
      angry(c) {
        a.audio.sfx('horn', 340 + Math.random() * 120);
        a.ui.bubble(c, LINES.traffic[Math.floor(Math.random() * 4)], 2, 2.3);
      },
    });
  }

  loop(t) {
    const raw = (t - this.last) / 1000;
    this.last = t;
    const dt = clamp(raw, 0, 0.05);
    if (this.paused) return;
    this.frame(dt);
    const s = this.stat;
    if (raw < 0.25) {
      s.acc += raw;
      s.n++;
    }
    if (s.n >= 90) {
      const ms = (s.acc / s.n) * 1000;
      s.acc = s.n = 0;
      s.ms = ms;
      // если кадр долгий — снижаем разрешение; если это не помогло (монитор просто 30 Гц), возвращаем как было
      if (s.before && ms > s.before * 0.93) {
        s.scale = 1;
        s.stop = true;
        this.resize();
      } else if (ms > 24 && s.scale > 0.55 && !s.stop) {
        s.before = ms;
        s.scale = Math.max(0.55, s.scale - 0.15);
        this.resize();
        return;
      }
      s.before = 0;
    }
  }

  frame(dt, noAudio) {
    this.time += dt;
    wet.uTime.value = this.time;
    const g = this.game,
      car = this.car,
      m = this.model,
      playing = g.state === 'play',
      ev = this.events();
    const who = this.actor,
      busy = this.ride || this.fading,
      room = this.room;
    let inp =
      playing && !busy ? this.input() : { gas: 0, brake: 0, steer: 0, hand: !this.onFoot, x: 0, y: 0 };
    this.inp = inp;
    car.gasOn = !this.onFoot && inp.gas > 0;
    if (g.state !== 'menu') {
      const n = Math.max(1, Math.ceil(dt / 0.00834));
      for (let i = 0; i < n && dt > 0; i++)
        if (this.onFoot) who.step(dt / n, inp, this.look.yaw, ev);
        else car.step(dt / n, inp, ev);
      if (!room)
        this.junk.hit(who, (sp) => {
          this.audio.sfx('bump');
          this.shake = Math.min(1, this.shake + sp * 0.012);
        });
    }
    if (room) return this.frameRoom(dt, noAudio, playing);
    this.traffic.update(dt, who, this.cam, this.sky.night, ev);
    this.crowd.update(dt, this.cam.position, this.onFoot || !playing ? null : car, ev);
    this.junk.update(dt, this.cam.position);
    g.update(dt, this.cam.position);
    if (playing) this.sky.hour = (this.sky.hour + dt / 48) % 24;
    this.weather.now = damp(this.weather.now || 0, this.weather.rain, 0.8, dt);
    this.sky.cloud = damp(this.sky.cloud, this.weather.cloud, 0.6, dt);
    wet.uRain.value = this.weather.now;
    wet.uWet.value = lerp(0.76, 1, this.weather.now);
    wet.uLevel.value = lerp(0.455, 0.55, this.weather.now);
    if (!this.onFoot) {
      this.poseCar(this.cur);
      setCarLights(m, {
        night: this.sky.night,
        brake: car.braking && playing,
        reverse: car.reversing,
        turn: inp.steer,
        time: this.time,
      });
    }
    this.hero3d(dt);
    if (car.wheelPos && playing && !this.onFoot) {
      const s = Math.sin(car.h),
        c = Math.cos(car.h);
      for (let i = 0; i < 4; i++) {
        const on = car.slip > 0.42 && car.wet < 0.4 && car.abs > 2 && (i > 1 || car.braking),
          [x, z] = car.wheelPos[i];
        this.skid.mark(i, x, car.wheelY[i], z, c, -s, on);
        if (on && i > 1 && Math.random() < 0.5) this.parts.smoke(x, 0.25, z, 0.2 * car.slip);
      }
      if (inp.gas && Math.random() < 0.25) {
        const e = m.info.exhaust,
          x = car.x + e[0] * c + e[2] * s,
          z = car.z - e[0] * s + e[2] * c;
        this.parts.emit(x, e[1], z, -s * 1.4, 0.25, -c * 1.4, {
          life: 0.7,
          size: 0.18,
          color: [0.6, 0.6, 0.63],
          a: 0.16,
          grow: 0.8,
        });
      }
    }
    this.camera(dt);
    const cp = this.cam.position;
    this.crowd.draw(dt, this.cam);
    this.sky.update(
      dt,
      g.state === 'menu'
        ? V3(car.x, 0, car.z)
        : this.onFoot
          ? V3(who.x + Math.sin(this.look.yaw) * 22, 0, who.z + Math.cos(this.look.yaw) * 22)
          : V3(car.x + Math.sin(car.h) * 30, 0, car.z + Math.cos(car.h) * 30),
      this.weather.now,
    );
    gloss.uDay.value = this.sky.hemi.intensity;
    this.renderer.toneMappingExposure = this.sky.exposure;
    this.nightStuff(dt, cp);
    this.emitters(dt, cp);
    this.parts.update(dt, lerp(0.95, 0.3, this.sky.night));
    this.rain.update(dt, cp, this.weather.now);
    this.city.wind.value += dt * lerp(1, 2.2, this.weather.now);
    if (playing && g.next) {
      const p = this.ptr,
        b = Math.sin(this.time * 4) * 0.12;
      p.visible = this.camMode < 2;
      p.position.set(who.x, who.y + who.spec.H + (this.onFoot ? 0.95 : 1.15) + b, who.z);
      p.scale.setScalar(this.onFoot ? 0.55 : 1);
      const want = Math.atan2(g.next[0] - who.x, g.next[1] - who.z);
      p.rotation.y += angDiff(p.rotation.y, want) * (1 - Math.exp(-9 * dt));
      const col = g.target.cafe ? '#f0622a' : '#3fe07a';
      p.material.color.set(col);
      p.material.emissive.set(col);
    } else this.ptr.visible = false;
    if (playing && this.onFoot) {
      who.mapH = this.look.yaw;
      const d = this.findDoor(),
        f = d ? null : this.findCar(),
        nm = f && { lada: 'Ладу', gaz: 'ГАЗель', lambo: 'Ламборгини' }[f.kind];
      this.ui.action(d ? `Войти: ${d.name}` : f ? (f.own || f.w ? `Сесть в ${nm}` : `Угнать ${nm}`) : '');
    } else this.ui.action('');
    this.ui.marks([]);
    this.ui.frame(dt, this.cam);
    if (!noAudio) this.audio.update(car, this.weather.now, playing && !this.onFoot);
    this.draw();
  }
  /** Кадр внутри помещения: город стоит за дверью и не тратит видеокарту. */
  frameRoom(dt, noAudio, playing) {
    const r = this.room,
      w = this.walker,
      g = this.game;
    g.update(dt);
    if (this.room !== r) return;
    if (playing) this.sky.hour = (this.sky.hour + dt / 48) % 24;
    r.update(dt, w);
    this.hero3d(dt);
    this.camera(dt);
    this.parts.update(dt, 0.8);
    this.renderer.toneMappingExposure = 0.92;
    this.ptr.visible = false;
    const it = playing && !this.fading ? r.near1(w) : null;
    this.ui.action(it ? it.label() : '');
    this.ui.marks(
      !playing
        ? []
        : r === this.rooms.cafe
          ? g.orders.map((o) => ({
              x: o.g.p.x,
              y: 1.62,
              z: o.g.p.z,
              icon: o.want,
              ok: g.cargo.some((c) => c.id === o.want),
              vip: o.vip,
            }))
          : [...new Set(g.missing().map((o) => o.want))]
              .map((id) => r.items.find((i) => i.id === id))
              .filter(Boolean)
              .map((i) => ({ x: i.x, y: 1.95, z: i.z, text: 'НУЖНО', ok: true })),
    );
    this.ui.frame(dt, this.cam);
    if (!noAudio) this.audio.update(this.car, this.weather.now * 0.2, false);
    this.draw();
  }
  /** Есть ли дом или забор в точке (для камеры). */
  wall(x, y, z, pad = 0.35) {
    return (this.room || this.city).near(x, z).some((b) => {
      if (b.hw === undefined || b.h < y || b === this.cur.box) return false;
      const ax = x - b.x,
        az = z - b.z;
      return Math.abs(ax * b.c - az * b.s) < b.hw + pad && Math.abs(ax * b.s + az * b.c) < b.hd + pad;
    });
  }
  footCamera(dt) {
    const w = this.walker,
      cam = this.cam,
      L = this.look,
      cp = Math.cos(L.pitch),
      sx = Math.sin(L.yaw),
      sz = Math.cos(L.yaw);
    if (this.camMode === 2) {
      const e = V3(
        w.x + sx * 0.12,
        w.y + 1.66 + Math.abs(Math.cos(w.ph)) * 0.04 * Math.min(1, w.sp),
        w.z + sz * 0.12,
      );
      cam.position.copy(e);
      this.camPos = e;
      cam.lookAt(e.x + sx * cp, e.y - Math.sin(L.pitch), e.z + sz * cp);
      cam.fov = damp(cam.fov, 70, 6, dt);
    } else {
      const far = this.room ? (this.camMode ? 3.6 : 2.6) : this.camMode ? 6.2 : 3.7,
        ty = w.y + 1.62,
        // камера из-за правого плеча
        ox = -sz * 0.45,
        oz = sx * 0.45;
      let k = 1;
      for (let i = 2; i <= 10; i++) {
        const t = i / 10;
        if (
          this.wall(
            w.x + (ox - sx * cp * far) * t,
            ty + (0.3 + Math.sin(L.pitch) * far) * t,
            w.z + (oz - sz * cp * far) * t,
            0.2,
          )
        ) {
          k = Math.max(0.16, (i - 1.4) / 10);
          break;
        }
      }
      const want = V3(
        w.x + (ox - sx * cp * far) * k,
        Math.max(w.y - w.alt + 0.25, ty + (0.3 + Math.sin(L.pitch) * far) * k),
        w.z + (oz - sz * cp * far) * k,
      );
      if (this.room) want.y = Math.min(want.y, this.room.h - 0.3);
      if (!this.camPos) this.camPos = want.clone();
      this.camPos.x += w.vx * dt;
      this.camPos.z += w.vz * dt;
      this.camPos.lerp(want, 1 - Math.exp(-16 * dt));
      this.shake = damp(this.shake, 0, 5, dt);
      cam.position.copy(this.camPos);
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.2;
      cam.lookAt(w.x + ox * k + sx * 2.5, ty + 0.05 - Math.sin(L.pitch) * 2, w.z + oz * k + sz * 2.5);
      cam.fov = damp(cam.fov, (w.sp > 4 ? 66 : 58) + (cam.aspect < 1 ? 14 : 0), 5, dt);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  camera(dt) {
    if (this.onFoot && this.game.state !== 'menu') return this.footCamera(dt);
    const c = this.car,
      cam = this.cam,
      o = this.orbit,
      g = this.game;
    o.t -= dt;
    if (!o.drag && o.t <= 0) {
      o.yaw = damp(angDiff(0, o.yaw), 0, 3.5, dt);
      o.pitch = damp(o.pitch, 0, 3.5, dt);
    }
    if (g.state === 'menu') {
      const a = this.time * 0.1 + 0.55 + o.yaw,
        big = c.spec.L > 5 ? 1.35 : 1,
        r = 7.6 * big,
        sw = Math.sin(a) * 0.95;
      cam.fov = 44;
      cam.updateProjectionMatrix();
      cam.position.set(c.x + Math.sin(sw) * r * 1.02, 1.75 * big + o.pitch * 4, c.z + Math.cos(sw) * r);
      const q = cam.aspect < 1 ? 0 : 0;
      cam.lookAt(c.x + q, 0.95 * big + 0.35, c.z);
      cam.updateMatrixWorld();
      return;
    }
    const sp = c.abs,
      L = c.spec.L,
      f = clamp(sp / 45),
      back = c.speed < -2 ? 0 : 0;
    let fov = lerp(58, 76, f) + (cam.aspect < 1 ? 16 : 0),
      want,
      look;
    const lag = (this.camH =
        this.camH === undefined || !this.camPos
          ? c.h
          : this.camH + angDiff(this.camH, c.h) * (1 - Math.exp(-5.5 * dt))),
      h = lag + o.yaw + back;
    if (this.camMode === 2) {
      const s = Math.sin(c.h),
        k = Math.cos(c.h),
        z = L * 0.2,
        y = c.spec.H + 0.16;
      want = V3(c.x + s * z, c.y + y, c.z + k * z);
      const a = c.h + o.yaw;
      look = V3(want.x + Math.sin(a) * 10, want.y - 0.7 - o.pitch * 5, want.z + Math.cos(a) * 10);
      this.camPos = want;
    } else {
      const far = (this.camMode ? 1.75 : 1) * (L * 0.62 + 4.1) + f * 1.2,
        up = (this.camMode ? 1.9 : 1) * (c.spec.H * 0.62 + 1.5) + o.pitch * far;
      want = V3(c.x - Math.sin(h) * far, c.y + up, c.z - Math.cos(h) * far);
      look = V3(c.x + Math.sin(h) * 3.2, c.y + c.spec.H * 0.75 + 0.35, c.z + Math.cos(h) * 3.2);
      // не залезаем камерой в дома
      const dx = want.x - c.x,
        dz = want.z - c.z;
      let k = 1;
      for (let i = 3; i <= 12; i++) {
        const t = i / 12,
          x = c.x + dx * t,
          z = c.z + dz * t,
          y = c.y + 1 + (up - 1) * t;
        if (this.wall(x, y, z)) {
          k = (i - 1) / 12;
          break;
        }
      }
      const lim = LIMIT + 0.2;
      want.x = clamp(c.x + dx * k, -lim, lim);
      want.z = clamp(c.z + dz * k, -lim, lim);
      if (k < 1) want.y += (1 - k) * 1.6;
      if (!this.camPos) this.camPos = want.clone();
      this.camPos.x += c.vx * dt;
      this.camPos.z += c.vz * dt;
      this.camPos.lerp(want, 1 - Math.exp(-(k < 1 ? 14 : 8) * dt));
      this.camPos.y = Math.max(this.camPos.y, 0.6);
    }
    this.shake = damp(this.shake, 0, 5, dt);
    const s = this.shake * 0.35 + (c.slip > 0.5 ? 0.012 : 0) + f * 0.008;
    cam.position
      .copy(this.camPos)
      .add(V3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    cam.lookAt(look);
    cam.fov = damp(cam.fov, fov, 4, dt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  nightStuff(dt, cp) {
    const n = Math.max(this.sky.night, this.weather.now * 0.35);
    setNight(n);
    const c = this.car,
      s = Math.sin(c.h),
      k = Math.cos(c.h);
    this.head.intensity = this.onFoot ? 0 : n * 30;
    const H = this.model.info.head;
    this.head.position.set(c.x + s * H[2], c.y + H[1] + 0.15, c.z + k * H[2]);
    this.head.target.position.set(c.x + s * 24, c.y - 0.6, c.z + k * 24);
    this.cafeLight.intensity = 6 + n * 34;
    this.lt = (this.lt || 0) - dt;
    if (this.lt <= 0) {
      this.lt = 0.25;
      const near = (list, q, pool, x, z) => {
        const a = list.map((p) => [(p[0] - x) ** 2 + (p[2] - z) ** 2, p]).sort((a, b) => a[0] - b[0]);
        pool.forEach((l, i) => {
          l.position.set(...a[i][1]);
          l.position.y += q;
        });
      };
      const a = this.actor,
        q = this.onFoot ? 2 : 12;
      near(this.city.lamps, -0.35, this.lampPool, a.x + s * q, a.z + k * q);
      near(this.city.fires, 0.5, this.firePool, cp.x, cp.z);
    }
    for (const l of this.lampPool) l.intensity = n * 130;
    this.firePool.forEach((l, i) => {
      l.intensity =
        (6 + n * 34) * (0.75 + 0.25 * Math.sin(this.time * 13 + i * 4) * Math.sin(this.time * 7.3));
    });
  }
  emitters(dt, cp) {
    const P = this.parts,
      R = Math.random;
    if (dt <= 0) return;
    for (const [x, y, z] of this.city.fires) {
      const d = Math.hypot(x - cp.x, z - cp.z);
      if (d > 75) continue;
      if (R() < dt * 26)
        P.emit(
          x + (R() - 0.5) * 0.3,
          y,
          z + (R() - 0.5) * 0.3,
          (R() - 0.5) * 0.3,
          1.2 + R(),
          (R() - 0.5) * 0.3,
          { life: 0.5, size: -0.42, color: [2.6, 0.85 + R() * 0.5, 0.16], a: 0.75, grow: -0.5, glow: true },
        );
      if (R() < dt * 4)
        P.emit(x, y + 0.7, z, (R() - 0.5) * 0.4, 1.1, (R() - 0.5) * 0.4, {
          life: 2.4,
          size: 0.4,
          color: [0.28, 0.27, 0.27],
          a: 0.22,
          grow: 0.8,
          drag: 0.4,
        });
    }
    for (const [x, y, z] of this.city.steam)
      if (Math.hypot(x - cp.x, z - cp.z) < 140 && R() < dt * 9)
        P.emit(x, y, z, 0.4 + R() * 0.3, 1.1, R() * 0.3, {
          life: 4,
          size: 0.7,
          color: [0.9, 0.88, 0.86],
          a: 0.3,
          grow: 0.9,
          drag: 0.2,
        });
    for (const [x, y, z] of this.city.fountain || [])
      if (Math.hypot(x - cp.x, z - cp.z) < 95)
        for (let i = 0; i < 3; i++)
          if (R() < dt * 45) {
            const a = R() * TAU,
              r = i ? 1.9 : 0.5;
            P.emit(x, y, z, Math.cos(a) * r, i ? 3.2 : 5.5, Math.sin(a) * r, {
              life: 1.15,
              size: -0.13,
              color: [0.78, 0.86, 0.93],
              a: 0.6,
              g: 8,
              drag: 0.1,
            });
          }
  }
  draw() {
    const r = this.renderer,
      q = this.settings.quality,
      room = this.room;
    this.view.scene = room ? room.scene : this.scene;
    if (room) {
      if (q === 0) return r.render(room.scene, this.cam);
      this.bloom.strength = 0.07;
      this.view.u.uAO.value.set(0.45, 0.085);
      this.view.sun(this.sky.u.uSun.value, this.sky.u.uSunC.value, 0);
      this.grade.u.uT.value = this.time % 7;
      this.grade.u.uNight.value = this.grade.u.uSpeed.value = 0;
      return this.comp.render();
    }
    this.view.u.uAO.value.set(0.95, 0.16);
    if (this.sky.sun.shadow.map) {
      // улица отражается в машине игрока; сама машина и стрелка в свой же куб не попадают
      const g = this.model.group,
        a = this.actor,
        v = g.visible,
        p = this.ptr.visible;
      if (!this.onFoot) g.visible = false;
      this.ptr.visible = false;
      this.cube.render(r, this.scene, V3(a.x, a.y + (this.onFoot ? 2.6 : 1.25), a.z), q > 1 ? 2 : 1);
      g.visible = v;
      this.ptr.visible = p;
      this.refl.render(r, this.scene, this.cam);
    } else wet.uReflOn.value = 0;
    if (q > 0) {
      const n = this.sky.night,
        S = this.sky.u;
      this.bloom.strength = lerp(0.16, 0.44, n);
      this.view.sun(S.uSun.value, S.uSunC.value, 0.5 * (1 - n) * S.uPow.value);
      this.grade.u.uT.value = this.time % 7;
      this.grade.u.uNight.value = n;
      this.grade.u.uSpeed.value = this.game.state === 'play' ? clamp((this.actor.abs - 14) / 32) : 0;
      this.comp.render();
    } else r.render(this.scene, this.cam);
  }
}
lock();
const app = new App();
window.gtt = app;
app.load().catch((e) => {
  console.error(e);
  const t = document.getElementById('loadText');
  if (t) t.textContent = 'Не получилось загрузить: ' + e.message;
});
