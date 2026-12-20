// Меняет код входа: node tools/set-code.mjs НОВЫЙ-КОД, потом npm run build.
import crypto from 'node:crypto';
import fs from 'node:fs';
const code = (process.argv[2] || '').toUpperCase().replace(/\s+/g, '');
if (!code) {
  console.log('Напиши код: node tools/set-code.mjs GTT-МОЙКОД');
  process.exit(1);
}
const salt = crypto.randomBytes(8).toString('hex'),
  hash = crypto
    .createHash('sha256')
    .update(salt + code)
    .digest('hex');
let s = fs.readFileSync('src/lock.js', 'utf8');
s = s.replace(/SALT = '[0-9a-f]*'/, `SALT = '${salt}'`).replace(/HASH = '[0-9a-f]*'/, `HASH = '${hash}'`);
fs.writeFileSync('src/lock.js', s);
console.log('Код сменён на', code, '— теперь собери игру: npm run build');
