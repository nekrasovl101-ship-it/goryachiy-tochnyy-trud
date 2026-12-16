// Запуск игры для разработки: собирает, раздаёт на http://localhost:5173 и пересобирает, когда меняется код.
import http from 'node:http';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';

const PORT = Number(process.env.PORT) || 5173,
  URL_ = `http://localhost:${PORT}`,
  OPEN = process.argv.includes('--open');
const show = () => {
  if (OPEN && process.platform === 'darwin') spawn('open', [URL_]);
  else if (OPEN && process.platform === 'win32') spawn('cmd', ['/c', 'start', URL_]);
  else if (OPEN) spawn('xdg-open', [URL_]);
};
if (!fs.existsSync('node_modules/esbuild')) {
  console.log('Первый запуск: скачиваю библиотеки…');
  const r = spawnSync('npm', ['install'], { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status) {
    console.log('ОШИБКА index.html:1:1: библиотеки не скачались, проверь интернет');
    process.exit(1);
  }
}
let busy = false,
  again = false,
  version = 0;
const build = () =>
  new Promise((done) => {
    if (busy) return done((again = true));
    busy = true;
    console.log('Собираю…');
    const p = spawn(process.execPath, ['tools/build.mjs'], { stdio: ['ignore', 'inherit', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      busy = false;
      if (code) {
        const m = err.match(/(src\/[^:]+):(\d+):(\d+): ERROR: (.*)/);
        console.log(
          m ? `ОШИБКА ${m[1]}:${m[2]}:${m[3]}: ${m[4]}` : `ОШИБКА index.html:1:1: ${err.slice(0, 400)}`,
        );
      } else {
        version++;
        console.log(`Готово: http://localhost:${PORT}`);
      }
      if (again) {
        again = false;
        build();
      }
      done();
    });
  });
const LIVE = `<script>(()=>{let v;setInterval(async()=>{try{const n=await(await fetch('/__v')).text();if(v&&n!==v)location.reload();v=n}catch{}},1000)})()</script>`;
http
  .createServer((q, r) => {
    if (q.url === '/__v') return r.end(String(version));
    if (q.url !== '/' && q.url !== '/index.html') {
      r.statusCode = 404;
      return r.end();
    }
    r.setHeader('content-type', 'text/html; charset=utf-8');
    r.setHeader('cache-control', 'no-store');
    r.end(fs.readFileSync('index.html', 'utf8') + LIVE);
  })
  .on('error', async (e) => {
    const ours =
      e.code === 'EADDRINUSE' &&
      (await fetch(URL_ + '/__v')
        .then(async (r) => r.ok && /^\d+$/.test(await r.text()))
        .catch(() => false));
    if (ours) {
      console.log(`Готово: игра уже запущена, ${URL_}`);
      show();
      setTimeout(() => process.exit(0), 300);
    } else {
      console.log(`ОШИБКА index.html:1:1: ${e.code === 'EADDRINUSE' ? `порт ${PORT} занят` : e.message}`);
      process.exit(1);
    }
  })
  .listen(PORT, '127.0.0.1', () => {
    build().then(show);
    watch();
  });
let t;
const watch = () =>
  fs.watch('src', { recursive: true }, () => {
    clearTimeout(t);
    t = setTimeout(build, 250);
  });
