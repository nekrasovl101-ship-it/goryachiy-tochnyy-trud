// Реплики героев и светящиеся круги у дверей.
import * as THREE from 'three';
import { clamp } from './util.js';

export const LINES = {
  hungry: [
    'Командир, есть чё горячее?',
    'Кушать хочу — сил нет!',
    'Мне бы супчику…',
    'Брат, накорми!',
    'Третий день на одних семечках',
    'Живот к спине прилип!',
    'Чую запах котлет!',
    'Борщика бы…',
    'Уважаемый, тут кормят?',
  ],
  hurry: ['Где моя еда?!', 'Щас помру с голоду!', 'Быстрее, родной!', 'Я уже ботинок доедаю!'],
  hot: [
    'Ух, горяченькое!',
    'Аж слеза пошла!',
    'Вот это я понимаю!',
    'Дай Бог здоровья!',
    'Как у бабушки!',
    'Пушка-бомба!',
  ],
  cold: ['Холодное, но спасибо…', 'Эх, остыло…', 'Со льдом что ли?', 'Съем, куда деваться'],
  vip: ['Я вообще-то в красной кепке!', 'Мне погорячее, я при деньгах', 'Элитному клиенту — элитный борщ!'],
  gone: ['Ну и ладно, пойду спать', 'Эх, ты…', 'Не дождался…'],
  wrong: ['Я не это просил…', 'Ну… тоже еда', 'Перепутал, родной!'],
  kir: [
    'Неси, пока горячее!',
    'Давай точно то, что просят!',
    'Труд кормит!',
    'Шеф дело знает',
    'Не гони по лужам, помнёшь еду!',
    'Кормим всех, никого не ищем!',
  ],
  clerk: [
    'Спасибо за покупку!',
    'Приходите ещё!',
    'Свежее, только привезли!',
    'Пакет нужен?',
    'Бомжам привет!',
  ],
  traffic: ['Куда прёшь?!', 'Глаза разуй!', 'Права купил?!', 'Э, слышь!'],
};

/** Светящийся круг-зона на земле. */
export class Zone {
  constructor(scene, color, r) {
    this.r = r;
    this.u = { uC: { value: new THREE.Color(color) }, uT: { value: 0 }, uP: { value: 0 }, uA: { value: 1 } };
    const common = {
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.u,
      fog: false,
    };
    this.g = new THREE.Group();
    const vs =
      'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, 1.7, 56, 1, true).translate(0, 0.85, 0),
      new THREE.ShaderMaterial({
        ...common,
        vertexShader: vs,
        fragmentShader:
          'varying vec2 vU; uniform vec3 uC; uniform float uT,uA; void main(){ float a=pow(clamp(1.-vU.y,0.,1.),2.2)*(.5+.22*sin(vU.x*75.+uT*3.)+.2*sin(uT*4.)); gl_FragColor=vec4(uC*1.6,a*uA); }',
      }),
    );
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2).translate(0, 0.21, 0),
      new THREE.ShaderMaterial({
        ...common,
        depthTest: true,
        vertexShader: vs,
        fragmentShader: `varying vec2 vU; uniform vec3 uC; uniform float uT,uP,uA; void main(){ vec2 p=vU*2.-1.; float d=length(p); if(d>1.) discard; float ring=smoothstep(.06,0.,abs(d-.95)); float bull=smoothstep(.025,0.,abs(d-.5))*.6+smoothstep(.025,0.,abs(d-.2))*.9; float an=atan(p.x,p.y)/6.2831+.5; float prog=step(an,uP)*smoothstep(.09,0.,abs(d-.82)); float pulse=smoothstep(.08,0.,abs(d-fract(uT*.5)))*.35; gl_FragColor=vec4(uC*1.5,(ring+bull+pulse+.07)*uA+prog*1.2); }`,
      }),
    );
    this.g.add(wall, disc);
    this.wall = wall;
    this.disc = disc;
    scene.add(this.g);
    this.p = 0;
  }
  place(x, y, z) {
    this.g.position.set(x, y, z);
    this.g.visible = true;
  }
  hide() {
    this.g.visible = false;
  }
  update(dt, progress = 0) {
    this.u.uT.value += dt;
    this.p = progress ? progress : 0;
    this.u.uP.value = clamp(this.p);
  }
}
