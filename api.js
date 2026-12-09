// Общение с Supabase напрямую через REST, без библиотек
(() => {
  const c = window.VG_CONFIG || {};
  const base = String(c.url || '').replace(/\/+$/, '');
  const key = String(c.key || '');
  const ready = /^(https:\/\/[^/]+|http:\/\/localhost(:\d+)?)$/.test(base) && key.length > 20;
  const headers = (extra = {}) => {
    const h = { apikey: key, ...extra };
    if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key; // старый формат ключа (JWT)
    return h;
  };
  async function err(r) {
    try { const d = await r.json(); return d.message || d.error || d.msg || ('Ошибка ' + r.status); }
    catch { return 'Ошибка ' + r.status; }
  }
  window.VG = {
    ready,
    videoUrl: p => `${base}/storage/v1/object/public/videos/${encodeURIComponent(p)}`,
    async list() {
      const r = await fetch(`${base}/rest/v1/greetings?select=id,created_at,to_name,from_name,msg,path&order=created_at.desc`, { headers: headers(), cache: 'no-store' });
      if (!r.ok) throw new Error(await err(r));
      return r.json();
    },
    // Загрузка видео с прогрессом: onProgress(0..100)
    upload(path, blob, type, onProgress) {
      return new Promise((resolve, reject) => {
        const x = new XMLHttpRequest();
        x.open('POST', `${base}/storage/v1/object/videos/${encodeURIComponent(path)}`);
        const h = headers({ 'Content-Type': type, 'x-upsert': 'false', 'cache-control': '3600' });
        for (const k in h) x.setRequestHeader(k, h[k]);
        x.upload.onprogress = e => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
        x.onload = () => {
          if (x.status >= 200 && x.status < 300) return resolve();
          let m = 'Ошибка ' + x.status;
          try { const d = JSON.parse(x.responseText); m = d.message || d.error || m; } catch {}
          if (/maximum allowed size|too large/i.test(m)) m = 'Видео больше 50 МБ — снимите покороче.';
          reject(new Error(m));
        };
        x.onerror = () => reject(new Error('Нет связи с сервером.'));
        x.send(blob);
      });
    },
    async add(row) {
      const r = await fetch(`${base}/rest/v1/greetings`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
        body: JSON.stringify(row)
      });
      if (!r.ok) throw new Error(await err(r));
    }
  };
})();
