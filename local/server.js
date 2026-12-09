// Видеопоздравления — простой сервер без зависимостей.
// Запуск: node server.js   (порт можно поменять: PORT=8080 node server.js)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
// На хостинге укажите DATA_DIR = путь к постоянному диску, иначе видео пропадут при перезапуске
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const VIDS = path.join(DATA, 'videos');
const DB = path.join(DATA, 'videos.json');
const MAX = 150 * 1024 * 1024; // 150 МБ на одно видео

fs.mkdirSync(VIDS, { recursive: true });
let list = [];
try { list = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch { list = []; }
const save = () => fs.writeFileSync(DB, JSON.stringify(list, null, 2));

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4', '.mov': 'video/quicktime' };
const EXT = { 'video/webm': '.webm', 'video/mp4': '.mp4', 'video/quicktime': '.mov' };

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type });
  res.end(body);
}
const json = (res, code, obj) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8');
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

function serveFile(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Не найдено');
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range && type.startsWith('video/')) {
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      let start = m && m[1] ? +m[1] : 0;
      let end = m && m[2] ? +m[2] : st.size - 1;
      if (m && !m[1] && m[2]) { start = st.size - +m[2]; end = st.size - 1; }
      if (start >= st.size || end >= st.size || start > end) {
        res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end();
      }
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${st.size}` });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
}

function upload(req, res, url) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const ext = EXT[type];
  if (!ext) return json(res, 415, { error: 'Нужен видеофайл (mp4, webm или mov).' });
  const len = Number(req.headers['content-length'] || 0);
  if (len > MAX) return json(res, 413, { error: 'Видео слишком большое (больше 150 МБ).' });
  const to = clean(url.searchParams.get('to'), 80);
  const from = clean(url.searchParams.get('from'), 80);
  const msg = clean(url.searchParams.get('msg'), 500).replace(/ {2,}/g, ' ');
  if (!to || !from) return json(res, 400, { error: 'Укажите, кого поздравляете и своё имя.' });

  const id = Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
  const file = id + ext;
  const tmp = path.join(VIDS, file + '.part');
  const out = fs.createWriteStream(tmp);
  let size = 0, failed = false;
  const fail = (code, error) => {
    if (failed) return; failed = true;
    out.destroy(); fs.rm(tmp, { force: true }, () => {});
    json(res, code, { error });
  };
  req.on('data', c => { size += c.length; if (size > MAX) { fail(413, 'Видео слишком большое (больше 150 МБ).'); req.destroy(); } });
  req.on('error', () => fail(400, 'Загрузка прервалась.'));
  out.on('error', () => fail(500, 'Не удалось сохранить видео.'));
  out.on('finish', () => {
    if (failed) return;
    if (size < 1000) return fail(400, 'Видео пустое.');
    fs.renameSync(tmp, path.join(VIDS, file));
    const item = { id, file, type, to, from, msg, createdAt: Date.now() };
    list.unshift(item); save();
    json(res, 201, item);
  });
  req.pipe(out);
}

// Пароль администратора — переменная окружения ADMIN_PASSWORD. Без неё удаление выключено.
const ADMIN = process.env.ADMIN_PASSWORD || '';
const hash = s => crypto.createHash('sha256').update(String(s)).digest();
const fails = new Map(); // ip -> {n, until}: пауза после неудачных попыток
function isAdmin(req) {
  if (!ADMIN) return { ok: false, code: 503, error: 'Удаление выключено: на сервере не задан ADMIN_PASSWORD.' };
  const ip = req.socket.remoteAddress;
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return { ok: false, code: 429, error: 'Слишком много попыток. Подождите минуту.' };
  if (crypto.timingSafeEqual(hash(req.headers['x-admin-password'] || ''), hash(ADMIN))) { fails.delete(ip); return { ok: true }; }
  const n = (f ? f.n : 0) + 1;
  fails.set(ip, { n, until: n >= 5 ? Date.now() + 60000 : 0 });
  return { ok: false, code: 401, error: 'Неверный пароль.' };
}

function remove(req, res, id) {
  const a = isAdmin(req);
  if (!a.ok) return json(res, a.code, { error: a.error });
  const i = list.findIndex(x => x.id === id);
  if (i < 0) return json(res, 404, { error: 'Такого видео уже нет.' });
  const [item] = list.splice(i, 1);
  save();
  fs.rm(path.join(VIDS, item.file), { force: true }, () => {});
  json(res, 200, { ok: true });
}

const PAGES = { '/': 'index.html', '/record': 'index.html', '/watch': 'watch.html', '/admin': 'admin.html', '/style.css': 'style.css' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  if (req.method === 'GET' && PAGES[p]) return serveFile(req, res, path.join(PUB, PAGES[p]));
  if (p === '/api/videos' && req.method === 'GET') return json(res, 200, list);
  if (p === '/api/videos' && req.method === 'POST') return upload(req, res, url);
  if (p === '/api/admin/check' && req.method === 'POST') { const a = isAdmin(req); return json(res, a.ok ? 200 : a.code, a.ok ? { ok: true } : { error: a.error }); }
  const del = /^\/api\/videos\/([a-z0-9]+)$/.exec(p);
  if (del && req.method === 'DELETE') return remove(req, res, del[1]);
  if (req.method === 'GET' && p.startsWith('/videos/')) {
    const name = path.basename(p);
    if (!/^[a-z0-9]+\.(webm|mp4|mov)$/.test(name)) return send(res, 404, 'Не найдено');
    return serveFile(req, res, path.join(VIDS, name));
  }
  send(res, 404, 'Не найдено');
}).listen(PORT, () => {
  console.log(`Видеопоздравления: http://localhost:${PORT}`);
});
