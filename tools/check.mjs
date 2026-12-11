import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('..', import.meta.url));
const SLOTS = ['praise', 'comfort', 'streak', 'streakAny', 'streakN', 'celebrate', 'deckDone', 'todo', 'done'];
const RARITY = ['c', 'r', 'e'];

export const newKey = (m) => {
  const t = typeof m === 'string' ? m : [m?.title, m?.body, m?.gr, m?.ru].filter(Boolean).join('|');
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

if (process.argv[2] === 'key') {
  const [, , , text] = process.argv;
  console.log(newKey(text));
  process.exit(0);
}

const read = (f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
const index = read('index.json');
const errors = [];
const keys = new Map();
const olds = new Map();
let total = 0;

for (const file of index.packs) {
  const pack = read(file);
  const items = [];
  for (const [slot, v] of Object.entries(pack)) {
    if (['id', 'name'].includes(slot)) continue;
    if (!SLOTS.includes(slot)) { errors.push(`${file}: неизвестный вид «${slot}»`); continue; }
    if (slot === 'streakN') for (const [n, l] of Object.entries(v)) l.forEach((m, i) => items.push([`${slot}.${n}[${i}]`, m]));
    else v.forEach((m, i) => items.push([`${slot}[${i}]`, m]));
  }
  for (const [where, m] of items) {
    total++;
    const at = `${file} ${where}`;
    if (!m || typeof m !== 'object') { errors.push(`${at}: табличка должна быть объектом`); continue; }
    if (typeof m.k !== 'string' || !m.k) errors.push(`${at}: нет ключа k (node tools/check.mjs key "текст")`);
    else if (keys.has(m.k)) errors.push(`${at}: ключ ${m.k} уже занят в ${keys.get(m.k)}`);
    else keys.set(m.k, at);
    for (const w of m.was || []) {
      if (olds.has(w)) errors.push(`${at}: старый ключ ${w} уже указан в ${olds.get(w)}`);
      olds.set(w, at);
    }
    if (!Array.isArray(m.t) || !m.t.length) errors.push(`${at}: нет тем t`);
    else for (const t of m.t) if (!index.topics[t]) errors.push(`${at}: темы ${t} нет в index.json`);
    if (m.r && !RARITY.includes(m.r)) errors.push(`${at}: редкость ${m.r}, допустимо c, r, e`);
    if (!(m.ru || m.gr || m.title)) errors.push(`${at}: пустой текст`);
  }
}
for (const [w, at] of olds) if (keys.has(w)) errors.push(`${at}: старый ключ ${w} совпадает с действующим в ${keys.get(w)}`);
for (const t of Object.keys(index.topics)) if (t.includes('/') && !index.topics[t.split('/')[0]]) errors.push(`index.json: у темы ${t} нет родителя`);

if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`ok: ${total} табличек, ${index.packs.length} файлов`);
