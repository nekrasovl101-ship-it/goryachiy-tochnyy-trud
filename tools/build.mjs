// Сборка: вся игра (код, three.js, картинки) — в один index.html, который открывается двойным щелчком.
import * as esbuild from 'esbuild';
import fs from 'node:fs';
const entry = process.argv[2] || 'src/main.js',
  out = process.argv[3] || 'index.html';
const r = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  minify: !process.argv[2],
  format: 'iife',
  target: 'es2022',
  write: false,
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.bin': 'binary' },
  legalComments: 'none',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'),
  icon = 'data:image/webp;base64,' + fs.readFileSync('assets/icon.webp').toString('base64');
const rd = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '');
const html = fs
  .readFileSync('src/template.html', 'utf8')
  .replace('__ICON__', () => icon)
  .replace('__CSS__', () =>
    rd('src/style.css').replace(
      /__F(\d)__/g,
      (_, i) =>
        'data:font/woff2;base64,' +
        fs
          .readFileSync(
            'node_modules/@fontsource/' +
              [
                'russo-one/files/russo-one-cyrillic-400',
                'russo-one/files/russo-one-latin-400',
                'rubik/files/rubik-cyrillic-500',
                'rubik/files/rubik-latin-500',
                'russo-one/files/russo-one-latin-ext-400',
              ][i] +
              '-normal.woff2',
          )
          .toString('base64'),
    ),
  )
  .replace('__BODY__', () => rd('src/body.html'))
  .replace('__JS__', () => js);
fs.writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2) + ' МБ');
