// Каталог материалов города. tile — сколько метров занимает один повтор текстуры.
import * as THREE from 'three';
import * as T from './textures.js';
import { wetify } from './wet.js';
import { oily, weather, initDetail } from './gloss.js';

export const M = {};
export const nightGlow = []; // материалы, у которых ночью загорается свет

const mk = (t, o = {}) => {
  const { bump, ...r } = o;
  const m = new THREE.MeshStandardMaterial({ ...t, vertexColors: true, roughness: 1, metalness: 1, ...r });
  if (bump !== undefined) m.normalScale.set(bump, bump);
  return m;
};
const glowing = (m, k = 1.2) => {
  m.emissive = new THREE.Color('#fff');
  m.emissiveIntensity = 0;
  nightGlow.push([m, k]);
  return m;
};

/** Генерация по шагам, чтобы экран загрузки показывал настоящий прогресс. */
export const steps = [
  ['Перемалываем щебень', initDetail],
  [
    'Кладём асфальт',
    () => {
      const a = T.asphalt();
      M.road = { material: wetify(mk(a, { bump: 1.1 }), 1, true), tile: [9, 9], ground: true, cast: false };
      M.lot = {
        material: wetify(
          mk(a, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
          0.9,
          true,
        ),
        tile: [7, 7],
        ground: true,
        cast: false,
      };
    },
  ],
  [
    'Выкладываем плитку',
    () => {
      M.paving = {
        material: wetify(mk(T.paving(), { bump: 1 }), 0.55),
        tile: [3.2, 3.2],
        ground: true,
        cast: false,
      };
    },
  ],
  [
    'Сажаем траву',
    () => {
      M.grass = { material: mk(T.grass(), { bump: 0.9 }), tile: [5, 5], ground: true, cast: false };
      M.dirt = {
        material: wetify(
          mk(T.dirt(), { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
          0.8,
        ),
        tile: [4, 4],
        ground: true,
        cast: false,
      };
    },
  ],
  [
    'Заливаем бетон',
    () => {
      const c = T.concrete();
      M.concrete = { material: weather(mk(c)), tile: [4, 4] };
      M.curb = { material: weather(mk(c, { color: '#d6d4cf' })), tile: [2.4, 2.4] };
      M.plaster = { material: weather(mk(c, { bump: 0.5 })), tile: [6, 6] };
      M.roof = { material: weather(mk(T.roofing())), tile: [6, 6] };
      M.fence = { material: weather(mk(T.fencePO2(), { bump: 1.2 })), tile: [3, 3] };
    },
  ],
  [
    'Строим хрущёвки',
    () => {
      M.panel = {
        material: weather(glowing(mk(T.facadePanel('five'), { bump: 1.2 })), { cells: [8, 4, 3.2, 2.9] }),
        tile: [25.6, 11.6],
      };
    },
  ],
  [
    'Строим девятиэтажки',
    () => {
      M.nine = {
        material: weather(glowing(mk(T.facadePanel('nine'), { bump: 1 })), { cells: [8, 4, 3.2, 2.9] }),
        tile: [25.6, 11.6],
      };
    },
  ],
  [
    'Кладём кирпич',
    () => {
      M.brick = {
        material: weather(glowing(mk(T.facadeBrick(), { bump: 1.2 })), { cells: [8, 4, 3.2, 2.9] }),
        tile: [25.6, 11.6],
      };
    },
  ],
  [
    'Лепим сталинки',
    () => {
      M.stucco = {
        material: weather(glowing(mk(T.facadeStucco(), { bump: 1.3 })), { cells: [8, 4, 3.2, 2.9] }),
        tile: [25.6, 11.6],
      };
    },
  ],
  [
    'Стеклим бизнес-центр',
    () => {
      M.glass = {
        material: weather(glowing(mk(T.facadeGlass()), 1), { cells: [8, 4, 3.2, 2.9] }),
        tile: [25.6, 11.6],
      };
    },
  ],
  [
    'Открываем магазины',
    () => {
      M.shop = {
        material: weather(glowing(mk(T.shopfront()), 0.85), { cells: [4, 1, 6.4, 4] }),
        tile: [25.6, 4],
      };
      M.garage = { material: weather(mk(T.garageDoors())), tile: [12.8, 3.2] };
    },
  ],
  [
    'Пилим доски',
    () => {
      M.wood = { material: weather(mk(T.wood())), tile: [2, 2] };
      M.tin = { material: weather(mk(T.corrugated())), tile: [2, 2] };
      M.barkBirch = { material: weather(mk(T.bark(true))), tile: [1, 2] };
      M.bark = { material: weather(mk(T.bark(false))), tile: [1, 2] };
      M.paint = {
        material: wetify(
          new THREE.MeshStandardMaterial({
            map: T.paintWear(),
            transparent: true,
            roughness: 0.6,
            vertexColors: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3,
          }),
          1,
        ),
        tile: [5, 5],
        ground: true,
        cast: false,
        order: 1,
      };
      M.manhole = {
        material: wetify(
          mk(T.manhole(), {
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            polygonOffsetUnits: -4,
          }),
          0.8,
        ),
        ground: true,
        cast: false,
        order: 2,
      };
      M.metal = {
        material: oily(
          new THREE.MeshStandardMaterial({
            color: '#fff',
            vertexColors: true,
            metalness: 0.75,
            roughness: 0.38,
          }),
          { base: 0.12, rough: 2.4 },
        ),
      };
      M.matte = {
        material: weather(
          new THREE.MeshStandardMaterial({ color: '#fff', vertexColors: true, roughness: 0.72 }),
          { bump: 0.3, dirt: 0.5 },
        ),
      };
      M.enamel = {
        material: oily(
          new THREE.MeshPhysicalMaterial({
            color: '#fff',
            vertexColors: true,
            roughness: 0.4,
            clearcoat: 0.7,
            clearcoatRoughness: 0.15,
          }),
        ),
      };
      M.cloth = {
        material: weather(
          new THREE.MeshStandardMaterial({
            color: '#fff',
            vertexColors: true,
            roughness: 0.95,
            side: THREE.DoubleSide,
          }),
          { bump: 0.35, dirt: 0.2 },
        ),
      };
      M.pane = {
        material: oily(
          new THREE.MeshPhysicalMaterial({
            color: '#8fb0c4',
            roughness: 0.05,
            metalness: 0.2,
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
          }),
          { base: 0.1, power: 3 },
        ),
        cast: false,
        order: 3,
      };
      M.lamp = {
        material: glowing(new THREE.MeshStandardMaterial({ color: '#f4efe0', roughness: 0.4 }), 7),
        cast: false,
      };
      M.lamp.material.emissive.set('#ffc98a');
      M.water = {
        material: wetify(
          new THREE.MeshStandardMaterial({ color: '#33565e', roughness: 0.06, metalness: 0.1 }),
          1,
        ),
        ground: true,
        cast: false,
      };
      for (const a of ['NS', 'EW'])
        for (const c of ['red', 'yel', 'grn'])
          M['tl' + a + c] = {
            material: new THREE.MeshStandardMaterial({
              color: '#111',
              emissive: { red: '#ff2a1a', yel: '#ffb21a', grn: '#25ff7a' }[c],
              emissiveIntensity: 0,
            }),
            cast: false,
          };
      M.glow = {
        material: new THREE.MeshBasicMaterial({
          map: T.softDot(),
          color: '#ffb468',
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          polygonOffset: true,
          polygonOffsetFactor: -5,
          polygonOffsetUnits: -5,
        }),
        cast: false,
        receive: false,
        ground: true,
        order: 4,
      };
    },
  ],
];

let signId = 0;
/** Материал под вывеску или картинку (возвращает ключ каталога). */
export function pictureMaterial(texture, { glow = 0.9, transparent = false, double = false } = {}) {
  const k = 'sign' + signId++;
  const m = new THREE.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    emissive: '#fff',
    emissiveIntensity: 0,
    roughness: 0.5,
    alphaTest: transparent ? 0.4 : 0,
    side: double ? THREE.DoubleSide : THREE.FrontSide,
  });
  nightGlow.push([m, glow]);
  M[k] = { material: m };
  return k;
}
export function setNight(n) {
  for (const [m, k] of nightGlow) m.emissiveIntensity = n * k;
  M.glow.material.opacity = n * 0.34;
}
