// Вход по коду. В коде игры хранится не сам код, а его отпечаток (SHA-256), так что прочитать код отсюда нельзя.
// Сменить код: node tools/set-code.mjs НОВЫЙ-КОД
const SALT = '784d3a01f7e96cac',
  HASH = 'abd4c3a081e062a7c6bb36362f102b6092708633b65c01f5eb1b12ffd7baea95',
  KEY = 'gtt-code';

// SHA-256 без crypto.subtle: тот при открытии файла с диска есть не везде
function sha256(str) {
  const b = new TextEncoder().encode(str),
    K = [],
    H = [],
    w = new Array(64);
  const isP = (n) => {
    for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
    return true;
  };
  for (let n = 2, i = 0; i < 64; n++)
    if (isP(n)) {
      if (i < 8) H[i] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0;
      K[i++] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0;
    }
  const l = b.length,
    n = ((l + 9 + 63) >> 6) << 6,
    m = new Uint8Array(n);
  m.set(b);
  m[l] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(n - 4, l * 8);
  dv.setUint32(n - 8, Math.floor((l * 8) / 2 ** 32));
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15],
        c = w[i - 2];
      w[i] =
        (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(c, 17) ^ r(c, 19) ^ (c >>> 10))) | 0;
    }
    let [a, bb, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0,
        t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = bb;
      bb = a;
      a = (t1 + t2) | 0;
    }
    [a, bb, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) | 0));
  }
  return H.map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

const norm = (s) =>
  s
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^(GTT)-?/, 'GTT-');
const ok = (s) => sha256(SALT + norm(s)) === HASH;

export function lock() {
  let saved = '';
  try {
    saved = localStorage.getItem(KEY) || '';
  } catch {}
  const el = document.getElementById('lock');
  if (saved && ok(saved)) return el.remove();
  el.hidden = false;
  const f = el.querySelector('form'),
    inp = el.querySelector('input'),
    msg = el.querySelector('.err');
  // пока замок висит, клавиши не уходят в игру
  const stop = (e) => {
    if (document.body.contains(el)) e.stopImmediatePropagation();
  };
  for (const t of ['keydown', 'keyup']) addEventListener(t, stop, true);
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!ok(inp.value)) {
      msg.textContent = 'Неверный код';
      inp.select();
      el.querySelector('.box').animate(
        [{ transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'none' }],
        { duration: 240 },
      );
      return;
    }
    try {
      localStorage.setItem(KEY, norm(inp.value));
    } catch {}
    for (const t of ['keydown', 'keyup']) removeEventListener(t, stop, true);
    el.classList.add('off');
    setTimeout(() => el.remove(), 500);
  });
  setTimeout(() => inp.focus(), 50);
}
