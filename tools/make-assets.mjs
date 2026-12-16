// Готовит спрайты из исходных картинок: вырезает фон, чистит края, собирает листы.
import sharp from 'sharp';
import fs from 'node:fs';

fs.mkdirSync('assets', { recursive: true });

async function load(n, crop) {
  let s = sharp(`art/${n}.webp`).ensureAlpha();
  if (crop) s = s.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] });
  const { data, info } = await s.raw().toBuffer({ resolveWithObject: true });
  return { d: data, w: info.width, h: info.height };
}
const save = (im, name, width, q = 86) =>
  sharp(im.d, { raw: { width: im.w, height: im.h, channels: 4 } })
    .resize({ width: Math.min(width, im.w) })
    .webp({ quality: q, alphaQuality: 95 })
    .toFile(`assets/${name}.webp`);

/** Заливка фона от краёв: test(r,g,b) === true — это фон. */
function floodBackground(im, test, keep = () => false) {
  const { d, w, h } = im,
    seen = new Uint8Array(w * h),
    st = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (seen[i] || keep(x, y)) return;
    if (!test(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) return;
    seen[i] = 1;
    st.push(i);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (st.length) {
    const i = st.pop(),
      x = i % w,
      y = (i / w) | 0;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  for (let i = 0; i < seen.length; i++) if (seen[i]) d[i * 4 + 3] = 0;
  return im;
}

/** Маска по многоугольникам (координаты исходника) с мягким краем. */
async function polygonMask(im, polys, ox = 0, oy = 0, blur = 0.8) {
  const p = polys
    .map((a) => `<polygon fill="#fff" points="${a.map(([x, y]) => `${x - ox},${y - oy}`).join(' ')}"/>`)
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${im.w}" height="${im.h}"><rect width="100%" height="100%" fill="#000"/>${p}</svg>`;
  const m = await sharp(Buffer.from(svg)).blur(blur).removeAlpha().extractChannel(0).raw().toBuffer();
  for (let i = 0; i < im.w * im.h; i++) im.d[i * 4 + 3] = Math.min(im.d[i * 4 + 3], m[i]);
  return im;
}

/** Связные области непрозрачных пикселей крупнее min. */
function components(im, min = 150) {
  const { d, w, h } = im,
    lab = new Int32Array(w * h),
    out = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] || d[s * 4 + 3] < 40) continue;
    const id = out.length + 1,
      st = [s],
      c = { id, n: 0, x0: w, y0: h, x1: 0, y1: 0 };
    lab[s] = id;
    while (st.length) {
      const i = st.pop(),
        x = i % w,
        y = (i / w) | 0;
      c.n++;
      c.x0 = Math.min(c.x0, x);
      c.x1 = Math.max(c.x1, x);
      c.y0 = Math.min(c.y0, y);
      c.y1 = Math.max(c.y1, y);
      for (const j of [x < w - 1 ? i + 1 : -1, x ? i - 1 : -1, i + w, i - w])
        if (j >= 0 && j < w * h && !lab[j] && d[j * 4 + 3] >= 40) {
          lab[j] = id;
          st.push(j);
        }
    }
    out.push(c);
  }
  return { lab, list: out.filter((c) => c.n >= min) };
}
const layer = (im, lab, ids) => {
  const d = Buffer.from(im.d);
  for (let i = 0; i < lab.length; i++) if (!ids.includes(lab[i])) d[i * 4 + 3] = 0;
  return { d, w: im.w, h: im.h };
};

// 1. Иконка игры
await sharp('art/1.webp')
  .extract({ left: 10, top: 0, width: 1040, height: 1112 })
  .resize({ width: 900 })
  .webp({ quality: 85 })
  .toFile('assets/cover.webp');
await sharp('art/1.webp')
  .extract({ left: 10, top: 40, width: 1040, height: 1040 })
  .resize(96, 96)
  .webp({ quality: 85 })
  .toFile('assets/icon.webp');

// 2. Кир-повар во весь рост
{
  const im = await load(2);
  await polygonMask(im, [
    [
      [117, 560],
      [121, 541],
      [132, 534],
      [225, 523],
      [330, 502],
      [400, 489],
      [331, 462],
      [326, 450],
      [332, 402],
      [345, 392],
      [341, 368],
      [322, 351],
      [313, 325],
      [318, 292],
      [336, 272],
      [362, 263],
      [386, 266],
      [410, 256],
      [440, 254],
      [470, 259],
      [500, 276],
      [521, 303],
      [546, 305],
      [565, 322],
      [576, 346],
      [575, 376],
      [562, 400],
      [541, 414],
      [515, 416],
      [510, 438],
      [499, 492],
      [489, 499],
      [479, 501],
      [488, 517],
      [495, 545],
      [498, 600],
      [496, 690],
      [494, 705],
      [506, 732],
      [519, 733],
      [524, 745],
      [518, 762],
      [540, 780],
      [547, 808],
      [542, 840],
      [526, 858],
      [524, 880],
      [527, 900],
      [521, 915],
      [524, 968],
      [528, 975],
      [527, 1002],
      [522, 1010],
      [523, 1040],
      [520, 1058],
      [510, 1072],
      [490, 1088],
      [455, 1093],
      [425, 1092],
      [400, 1085],
      [393, 1066],
      [350, 1070],
      [310, 1070],
      [285, 1060],
      [274, 1040],
      [278, 1018],
      [293, 1005],
      [313, 1000],
      [305, 978],
      [290, 962],
      [283, 960],
      [285, 925],
      [279, 900],
      [282, 880],
      [290, 876],
      [287, 842],
      [278, 835],
      [262, 822],
      [254, 800],
      [258, 770],
      [270, 735],
      [276, 712],
      [272, 692],
      [235, 692],
      [180, 672],
      [145, 648],
      [125, 615],
    ],
  ]);
  await save(im, 'kir', 723);
}
// 3. Бомж-смайлик: слои рука / лицо / тарелка
{
  const im = floodBackground(await load(3), (r, g, b) => r < 13 && g < 13 && b < 13);
  const { lab, list } = components(im, 60);
  console.log(list.map((c) => [c.id, c.n, c.x0, c.y0, c.x1, c.y1].join()).join(' | '));
  const ids = (f) => list.filter(f).map((c) => c.id);
  const hand = layer(
    im,
    lab,
    ids((c) => c.x1 < 165 && c.y1 < 340),
  );
  const face = layer(
    im,
    lab,
    ids((c) => c.y0 < 200 && c.x1 > 165),
  );
  const dish = layer(
    im,
    lab,
    ids((c) => c.y0 > 340),
  );
  await save(hand, 'bum_hand', 500);
  await save(face, 'bum_face', 500);
  await save(dish, 'bum_dish', 500);
  // 5. Красная кепка поверх того же лица
  const cap = await load(5, [430, 300, 303, 262]);
  for (let i = 0; i < cap.w * cap.h; i++) {
    const r = cap.d[i * 4],
      g = cap.d[i * 4 + 1],
      b = cap.d[i * 4 + 2];
    const k = Math.min((r - g - 55) / 45, (r - b - 55) / 45);
    cap.d[i * 4 + 3] = Math.max(0, Math.min(1, k)) * 255;
    if (((i / cap.w) | 0) > 175 && i % cap.w < 95) cap.d[i * 4 + 3] = 0;
  }
  const k = 0.684,
    capPng = await sharp(cap.d, { raw: { width: cap.w, height: cap.h, channels: 4 } })
      .resize({ width: Math.round(cap.w * k) })
      .png()
      .toBuffer();
  const facePng = await sharp(face.d, { raw: { width: 500, height: 500, channels: 4 } })
    .png()
    .toBuffer();
  await sharp(facePng)
    .composite([{ input: capPng, left: 267, top: 5 }])
    .webp({ quality: 86 })
    .toFile('assets/bum_face_red.webp');
}
// 4. Водитель Ламбы
{
  const im = await load(4, [550, 195, 145, 145]);
  await polygonMask(
    im,
    [
      [
        [602, 209],
        [640, 207],
        [664, 220],
        [678, 246],
        [682, 275],
        [678, 305],
        [668, 326],
        [640, 330],
        [605, 326],
        [575, 318],
        [565, 295],
        [561, 262],
        [567, 235],
        [582, 218],
      ],
    ],
    550,
    195,
    0.6,
  );
  await save(im, 'drv_derp', 145, 92);
}
// 6. Водитель Газели
{
  const im = await load(6, [590, 230, 170, 138]);
  await polygonMask(
    im,
    [
      [
        [612, 262],
        [630, 243],
        [650, 237],
        [690, 236],
        [722, 240],
        [738, 250],
        [750, 272],
        [751, 290],
        [744, 310],
        [746, 340],
        [738, 354],
        [715, 360],
        [688, 357],
        [665, 348],
        [640, 338],
        [618, 320],
        [605, 303],
        [597, 285],
        [600, 273],
      ],
    ],
    590,
    230,
    0.6,
  );
  await save(im, 'drv_troll', 170, 92);
}
// 8. Кир за рулём Лады (берём крупное лицо с картинки 2)
{
  const im = await load(2, [110, 245, 475, 490]);
  await polygonMask(
    im,
    [
      [
        [117, 560],
        [121, 541],
        [132, 534],
        [225, 523],
        [330, 502],
        [400, 489],
        [331, 462],
        [326, 450],
        [332, 402],
        [345, 392],
        [341, 368],
        [322, 351],
        [313, 325],
        [318, 292],
        [336, 272],
        [362, 263],
        [386, 266],
        [410, 256],
        [440, 254],
        [470, 259],
        [500, 276],
        [521, 303],
        [546, 305],
        [565, 322],
        [576, 346],
        [575, 376],
        [562, 400],
        [541, 414],
        [515, 416],
        [510, 438],
        [499, 492],
        [489, 499],
        [479, 501],
        [488, 517],
        [495, 545],
        [498, 600],
        [496, 690],
        [490, 712],
        [440, 722],
        [370, 728],
        [300, 722],
        [276, 708],
        [272, 692],
        [235, 692],
        [180, 672],
        [145, 648],
        [125, 615],
      ],
    ],
    110,
    245,
  );
  await save(im, 'drv_kir', 400);
}
// 7. Логотип кафе
{
  const im = floodBackground(
    await load(7, [60, 6, 960, 1020]),
    (r, g, b) => r > 236 && g > 236 && b > 236,
    (x, y) => x > 500 && x < 678 && y < 110,
  ); // колпак обрезан сверху — не даём заливке протечь внутрь
  await save(im, 'logo', 800);
}
// Карточки машин
for (const [n, name] of [
  [8, 'card_lada'],
  [6, 'card_gaz'],
  [4, 'card_lambo'],
])
  await sharp(`art/${n}.webp`)
    .extract({ left: 0, top: 8, width: 1080, height: 780 })
    .resize({ width: 560 })
    .webp({ quality: 80 })
    .toFile(`assets/${name}.webp`);

if (process.argv[2]) {
  // контактный лист для проверки
  const names = [
    'kir',
    'bum_hand',
    'bum_face',
    'bum_dish',
    'bum_face_red',
    'drv_derp',
    'drv_troll',
    'drv_kir',
    'logo',
  ];
  const comp = [];
  let i = 0;
  for (const n of names)
    comp.push({
      input: await sharp(`assets/${n}.webp`)
        .resize(300, 300, { fit: 'contain', background: '#0000' })
        .png()
        .toBuffer(),
      left: (i % 5) * 310,
      top: ((i++ / 5) | 0) * 310,
    });
  await sharp({ create: { width: 1550, height: 620, channels: 4, background: '#e0f' } })
    .composite(comp)
    .png()
    .toFile(process.argv[2]);
}
