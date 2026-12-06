const { app, BrowserWindow, ipcMain, session: ses, safeStorage } = require('electron');
const path = require('path'), os = require('os'), fs = require('fs'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const dir = () => app.getPath('userData'), uf = () => path.join(dir(), 'users.json');
const readU = () => { try { return JSON.parse(fs.readFileSync(uf())); } catch { return {}; } };
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64);
const codeOf = pubB64 => { const h = crypto.createHash('sha256').update(Buffer.from(pubB64, 'base64')).digest('hex').toUpperCase(); return `GC-${h.slice(0,4)}-${h.slice(4,8)}-${h.slice(8,12)}`; };
let session = null, info = null;
const pub = u => ({ name: u.name, code: u.code, pub: u.pub, friends: u.friends, tables: u.tables, avatar: u.avatar || null });

// ---------- Contas locais (senha com scrypt; identidade = par de chaves ed25519) ----------
ipcMain.handle('auth', (e, user, pw, reg) => {
  user = String(user || '').trim(); pw = String(pw || ''); const k = user.toLowerCase(), db = readU();
  if (user.length < 3 || user.length > 24) return { err: 'Usuário: 3 a 24 caracteres.' };
  if (reg) {
    if (db[k]) return { err: 'Usuário já existe neste computador.' };
    if (pw.length < 6) return { err: 'Senha: mínimo 6 caracteres.' };
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const p = publicKey.export({ type: 'spki', format: 'der' }).toString('base64'), salt = crypto.randomBytes(16).toString('hex');
    db[k] = { name: user, salt, hash: hash(pw, salt).toString('hex'), pub: p, code: codeOf(p),
      priv: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), friends: [], tables: [] };
    fs.writeFileSync(uf(), JSON.stringify(db));
  } else {
    const u = db[k];
    if (!u || !crypto.timingSafeEqual(hash(pw, u.salt), Buffer.from(u.hash, 'hex'))) return { err: 'Usuário ou senha incorretos.' };
  }
  session = k; return { profile: pub(db[k]) };
});
ipcMain.handle('save', (e, P) => {
  const db = readU(), u = db[session]; if (!u) return;
  u.friends = (P.friends || []).slice(0, 500).map(f => ({ code: String(f.code), name: f.name ? String(f.name).slice(0, 24) : null }));
  u.tables = (P.tables || []).slice(0, 50).map(String);
  u.avatar = typeof P.avatar === 'string' && /^data:image\//.test(P.avatar) && P.avatar.length < 80000 ? P.avatar : null; fs.writeFileSync(uf(), JSON.stringify(db));
});
ipcMain.handle('sign', (e, nonce) => {
  const u = readU()[session]; if (!u) return '';
  return crypto.sign(null, Buffer.from(String(nonce)), crypto.createPrivateKey({ key: Buffer.from(u.priv, 'base64'), format: 'der', type: 'pkcs8' })).toString('base64');
});

// ---------- salvar login/senha (senha criptografada pelo sistema operacional) ----------
const remFile = () => path.join(dir(), 'remember.json');
ipcMain.handle('remGet', () => { try { const j = JSON.parse(fs.readFileSync(remFile())); let pw = ''; if (j.pw && safeStorage.isEncryptionAvailable()) pw = safeStorage.decryptString(Buffer.from(j.pw, 'base64')); return { user: j.user || '', pw }; } catch { return null; } });
ipcMain.handle('remSet', (e, user, pw) => { try { const o = { user: String(user) }; if (pw && safeStorage.isEncryptionAvailable()) o.pw = safeStorage.encryptString(String(pw)).toString('base64'); fs.writeFileSync(remFile(), JSON.stringify(o)); return { encrypted: !!o.pw }; } catch { return {}; } });
ipcMain.handle('remDel', () => { try { fs.unlinkSync(remFile()); } catch {} });
// ---------- playlists salvas no PC (Theme Song / Now) ----------
const plDir = () => { const d = path.join(dir(), 'playlists'); fs.mkdirSync(d, { recursive: true }); return d; };
ipcMain.handle('plList', () => fs.readdirSync(plDir()).filter(f => f.endsWith('.json')).map(f => { try { const j = JSON.parse(fs.readFileSync(path.join(plDir(), f))); return { id: f.slice(0, -5), name: j.name, kind: j.kind, count: j.items.length }; } catch { return null; } }).filter(Boolean));
ipcMain.handle('plSave', (e, name, kind, items) => {
  if (!['theme', 'fx'].includes(kind) || !Array.isArray(items)) return null;
  const id = Date.now().toString(36) + crypto.randomBytes(3).toString('hex');
  fs.writeFileSync(path.join(plDir(), id + '.json'), JSON.stringify({ name: String(name).slice(0, 40), kind, items: items.map(x => ({ name: String(x.name), b: String(x.b) })) })); return id;
});
ipcMain.handle('plGet', (e, id) => { if (!/^[a-z0-9]+$/.test(id)) return null; try { return JSON.parse(fs.readFileSync(path.join(plDir(), id + '.json'))); } catch { return null; } });
ipcMain.handle('plDel', (e, id) => { if (/^[a-z0-9]+$/.test(id)) try { fs.unlinkSync(path.join(plDir(), id + '.json')); } catch {} });
const fichaFile = u => path.join(dir(), `fichas-${u.code}.json`);
ipcMain.handle('sheetLoad', () => { const u = readU()[session]; if (!u) return {}; try { return JSON.parse(fs.readFileSync(fichaFile(u))); } catch { return {}; } });
ipcMain.handle('sheetSave', (e, g, data) => {
  const u = readU()[session]; if (!u || g !== 'vtm' || !data || typeof data !== 'object' || JSON.stringify(data).length > 500000) return;
  let all = {}; try { all = JSON.parse(fs.readFileSync(fichaFile(u))); } catch {}
  all[g] = data; fs.writeFileSync(fichaFile(u), JSON.stringify(all));
});
ipcMain.handle('rename', (e, name) => {
  const db = readU(), u = db[session]; if (!u) return { err: 'Sem sessão.' };
  name = String(name || '').trim(); if (name.length < 2 || name.length > 24) return { err: 'Nome: 2 a 24 caracteres.' };
  u.name = name; fs.writeFileSync(uf(), JSON.stringify(db)); return { name };
});

// ---------- Mesa (servidor embutido; dados salvos no PC do Mestre) ----------
const ADMIN = ['room', 'media', 'theme', 'fx', 'invite', 'clear', 'delmsg', 'delroom', 'bg', 'tvol', 'move', 'setadmin', 'game', 'alarm'];
const DICE = [4, 6, 8, 10, 12, 20, 100], GAMES = ['vtm']; // vtm = Vampiro: A Idade das Trevas
function host() {
  if (info) return info;
  const t0 = Date.now(), me = readU()[session], key = crypto.randomBytes(16).toString('hex'), port = 7777;
  const file = path.join(dir(), `mesa-${me.code}.json`);
  let st = { rooms: ['Taverna', 'Masmorra'], invited: [], admins: [], logs: {}, items: [], bg: {}, vol: {}, game: null, sheets: {}, avatars: {} };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(file)) }; } catch {}
  let t; const save = () => { clearTimeout(t); t = setTimeout(() => fs.writeFile(file, JSON.stringify(st), () => {}), 500); };
  const wss = new WebSocketServer({ port, maxPayload: 300 * 1024 * 1024 });
  const now = () => Date.now(), pb = {}; // reprodução do Theme Song por sala: vive no servidor, não no cliente do admin
  const PB = r => pb[r] || (pb[r] = { idx: 0, playing: false, pos: 0, ref: 0 });
  const tlen = r => st.items.filter(x => x.r === r && x.k === 'theme').length;
  const tstate = r => { const p = PB(r); return { t: 'tstate', r, idx: p.idx, playing: p.playing, pos: p.pos + (p.playing ? (now() - p.ref) / 1000 : 0) }; };
  const out = (c, m) => c.readyState === 1 && c.send(JSON.stringify(m));
  const bc = m => wss.clients.forEach(c => out(c, m));
  const bcRoom = (r, m) => wss.clients.forEach(c => c.joined && c.at === r && out(c, m));
  const users = () => [...wss.clients].filter(c => c.joined).map(c => ({ code: c.code, name: c.name, admin: c.admin, voice: c.voice || null, at: c.at }));
  const files = {}, fkeys = [];
  const pubPoll = (p, code) => { // enquete fechada: o servidor nunca revela quem votou em quê
    const counts = p.opts.map(() => 0), names = p.opts.map(() => []); let mine = -1;
    for (const [c, v] of Object.entries(p.votes)) { counts[v.o]++; if (p.open) names[v.o].push(v.n); if (c === code) mine = v.o; }
    const { votes, ...rest } = p; return { ...rest, counts, names: p.open ? names : undefined, mine, total: Object.keys(p.votes).length };
  };
  const logsFor = code => { const o = {}; for (const r in st.logs) o[r] = st.logs[r].map(m => m.t === 'poll' ? pubPoll(m, code) : m); return o; };
  const roomInfo = (c, r) => { out(c, { t: 'tvol', r, v: st.vol[r] ?? 1 }); out(c, tstate(r)); };
  const enter = (c, r) => { c.at = r; c.voice = null; out(c, { t: 'moved', r }); roomInfo(c, r); };
  wss.on('connection', ws => {
    ws.nonce = crypto.randomBytes(16).toString('hex'); ws.send(JSON.stringify({ t: 'challenge', nonce: ws.nonce }));
    ws.on('close', () => setImmediate(() => bc({ t: 'users', users: users() })));
    ws.on('message', d => {
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.t === 'join') {
        if (ws.joined) return;
        let code, admin = m.key === key;
        if (admin) code = me.code;
        else try {
          code = codeOf(m.pub);
          const ok = crypto.verify(null, Buffer.from(ws.nonce), crypto.createPublicKey({ key: Buffer.from(m.pub, 'base64'), format: 'der', type: 'spki' }), Buffer.from(m.sig, 'base64'));
          if (!ok || !(st.invited.includes(code) || st.admins.includes(code))) throw 0;
          admin = st.admins.includes(code);
        } catch { ws.send(JSON.stringify({ t: 'denied' })); return ws.close(); }
        ws.joined = true; ws.admin = admin; ws.code = code; ws.name = String(m.name || '?').slice(0, 24); ws.at = st.rooms[0];
        out(ws, { t: 'state', admin, at: ws.at, rooms: st.rooms, invited: st.invited, logs: logsFor(code), avatars: st.avatars, items: st.items, bg: st.bg, game: st.game, sheets: admin ? st.sheets : undefined, up: now() - t0, users: users() });
        roomInfo(ws, ws.at);
        return bc({ t: 'users', users: users() });
      }
      if (!ws.joined || (ADMIN.includes(m.t) && !ws.admin)) return;
      const R = x => st.rooms.includes(x), log = r => (st.logs[r] = st.logs[r] || []), upd = () => bc({ t: 'users', users: users() });
      if (m.t === 'avatar') { const img = /^data:image\//.test(m.img || '') && m.img.length < 80000 ? m.img : null; if (img) st.avatars[ws.code] = img; else delete st.avatars[ws.code]; save(); return bc({ t: 'avatar', code: ws.code, img }); }
      if (m.t === 'poll') {
        if (!R(m.r) || ws.at !== m.r) return;
        const q = String(m.q || '').trim().slice(0, 200), opts = (Array.isArray(m.opts) ? m.opts : []).map(o => String(o).trim().slice(0, 100)).filter(Boolean).slice(0, 8);
        if (!q || opts.length < 2) return;
        const p = { t: 'poll', r: m.r, id: crypto.randomUUID(), ts: now(), who: ws.name, code: ws.code, q, opts, open: !!m.open, votes: {} };
        log(m.r).push(p); save(); wss.clients.forEach(c => c.joined && out(c, pubPoll(p, c.code))); return;
      }
      if (m.t === 'vote') {
        if (!R(m.r)) return; const p = log(m.r).find(x => x.id === m.id && x.t === 'poll'), o = +m.opt;
        if (!p || !(o >= 0 && o < p.opts.length)) return; p.votes[ws.code] = { o, n: ws.name }; save();
        wss.clients.forEach(c => c.joined && out(c, pubPoll(p, c.code))); return;
      }
      if (m.t === 'file') { // arquivos: ficam só na memória do PC do Mestre (até 120 MB no total)
        if (!R(m.r) || ws.at !== m.r || typeof m.b !== 'string' || m.b.length > 34e6) return;
        const name = String(m.name || 'arquivo').slice(0, 120), id = crypto.randomUUID(), to = m.to ? String(m.to) : null, size = Math.floor(m.b.length * 3 / 4);
        files[id] = { name, b: m.b, to, from: ws.code }; fkeys.push(id);
        while (fkeys.length > 1 && fkeys.reduce((s, k) => s + files[k].b.length, 0) > 160e6) delete files[fkeys.shift()];
        if (!to) { const msg = { t: 'chat', r: m.r, id: crypto.randomUUID(), ts: now(), who: ws.name, code: ws.code, x: '', file: { id, name, size } }; log(m.r).push(msg); save(); return bc(msg); }
        let ok = false; wss.clients.forEach(c => { if (c.joined && c.code === to) { ok = true; out(c, { t: 'pfile', id, who: ws.name, name, size }); } });
        return out(ws, { t: 'pfileok', name, ok });
      }
      if (m.t === 'getfile') { const f = files[m.id]; if (!f || (f.to && f.to !== ws.code && f.from !== ws.code)) return out(ws, { t: 'file', id: m.id, missing: true }); return out(ws, { t: 'file', id: m.id, name: f.name, b: f.b }); }
      if (m.t === 'alarm') { const ms = Math.min(864e5, Math.max(1000, +m.ms || 0)), label = String(m.label || 'Alarme').slice(0, 80); setTimeout(() => bc({ t: 'ring', label }), ms); return out(ws, { t: 'alarmok' }); }
      if (m.t === 'enter') { if (!R(m.r)) return; enter(ws, m.r); return upd(); }
      if (m.t === 'rename') { const n = String(m.name || '').trim().slice(0, 24); if (n.length < 2) return; ws.name = n; return upd(); }
      if (m.t === 'move') { if (!R(m.r)) return; wss.clients.forEach(c => c.joined && c.code === m.code && enter(c, m.r)); return upd(); }
      if (m.t === 'setadmin') {
        const c = String(m.code); if (c === me.code) return;
        st.admins = st.admins.filter(x => x !== c);
        if (m.on) { st.admins.push(c); if (!st.invited.includes(c)) st.invited.push(c); }
        wss.clients.forEach(w => { if (w.joined && w.code === c) w.admin = !!m.on; });
        save(); bc({ t: 'invite', invited: st.invited });
        if (m.on) wss.clients.forEach(w => w.joined && w.code === c && out(w, { t: 'sheets', sheets: st.sheets }));
        return upd();
      }
      if (m.t === 'vjoin') { // voz: o servidor só faz a sinalização; o áudio vai direto entre os PCs (WebRTC)
        if (!R(m.r) || ws.at !== m.r) return; ws.voice = m.r;
        out(ws, { t: 'vpeers', peers: [...wss.clients].filter(c => c !== ws && c.joined && c.voice === m.r && c.code !== ws.code).map(c => c.code) });
        return upd();
      }
      if (m.t === 'vleave') { ws.voice = null; return upd(); }
      if (m.t === 'sig') {
        wss.clients.forEach(c => c.joined && c.code === m.to && c.voice && c.voice === ws.voice && out(c, { t: 'sig', from: ws.code, data: m.data }));
        return;
      }
      // ---- fichas: o Mestre libera o tipo de jogo; a ficha de cada jogador fica salva no PC do Mestre também ----
      if (m.t === 'game') { if (m.g !== null && !GAMES.includes(m.g)) return; st.game = m.g || null; save(); return bc({ t: 'game', g: st.game }); }
      if (m.t === 'sheet') {
        if (!st.game || m.g !== st.game || !m.data || typeof m.data !== 'object' || JSON.stringify(m.data).length > 400000) return;
        st.sheets[ws.code] = { g: m.g, name: ws.name, data: m.data, ts: now() }; save();
        wss.clients.forEach(c => c.joined && c.admin && out(c, { t: 'sheetu', code: ws.code, ...st.sheets[ws.code] })); return;
      }
      // ---- Theme Song por sala ----
      if (m.t === 'theme') {
        if (!R(m.r)) return; const p = PB(m.r), n = tlen(m.r), cur = () => p.pos + (p.playing ? (now() - p.ref) / 1000 : 0);
        if (m.a === 'play') {
          if (m.i != null) { if (!(m.i >= 0 && m.i < n)) return; p.idx = m.i; p.pos = 0; }
          else { if (!n) return; if (p.idx >= n) p.idx = 0; if (p.playing) return; }
          p.playing = true; p.ref = now();
        }
        else if (m.a === 'pause') { if (p.playing) { p.pos = cur(); p.playing = false; } }
        else if (m.a === 'stop') { p.playing = false; p.pos = 0; }
        else if (m.a === 'next') { if (!n) return; p.idx = (p.idx + 1) % n; p.pos = 0; p.playing = true; p.ref = now(); }
        else return;
        return bcRoom(m.r, tstate(m.r));
      }
      if (m.t === 'tend') { // qualquer ouvinte avisa que a faixa acabou; o servidor avança uma única vez
        const p = PB(m.r), n = tlen(m.r);
        if (ws.at !== m.r || !p.playing || p.idx !== m.idx || !n || now() - p.ref < 1500) return;
        p.idx = (p.idx + 1) % n; p.pos = 0; p.ref = now(); return bcRoom(m.r, tstate(m.r));
      }
      if (m.t === 'tvol') { if (!R(m.r)) return; const v = Math.min(1, Math.max(0, +m.v || 0)); st.vol[m.r] = v; save(); return bcRoom(m.r, { t: 'tvol', r: m.r, v }); }
      if (m.t === 'fx') { if (!R(m.r)) return; return bcRoom(m.r, { t: 'fx', r: m.r, i: m.i | 0 }); }
      // ---- salas, mídia, chat ----
      if (m.t === 'room') { const r = String(m.r || '').trim().slice(0, 30); if (!r || R(r)) return; st.rooms.push(r); st.logs[r] = []; m = { t: 'room', r }; }
      else if (m.t === 'delroom') {
        if (st.rooms.length < 2 || !R(m.r)) return;
        st.rooms = st.rooms.filter(x => x !== m.r); delete st.logs[m.r]; delete st.bg[m.r]; delete st.vol[m.r]; delete pb[m.r];
        st.items = st.items.filter(x => x.r !== m.r);
        wss.clients.forEach(c => c.joined && c.at === m.r && enter(c, st.rooms[0]));
        setImmediate(upd);
      }
      else if (m.t === 'invite') {
        const c = String(m.code), on = !!m.on; st.invited = st.invited.filter(x => x !== c);
        if (on) st.invited.push(c); else { st.admins = st.admins.filter(x => x !== c); wss.clients.forEach(w => w.code === c && c !== me.code && w.close()); }
        m = { t: 'invite', invited: st.invited };
      }
      else if (m.t === 'bg') {
        if (!R(m.r)) return; const img = /^data:image\//.test(m.img || '') && m.img.length < 12e6 ? m.img : null;
        if (img) st.bg[m.r] = img; else delete st.bg[m.r]; m = { t: 'bg', r: m.r, img };
      }
      else if (m.t === 'clear') { if (!R(m.r)) return; st.logs[m.r] = []; }
      else if (m.t === 'delmsg') { if (!R(m.r)) return; st.logs[m.r] = log(m.r).filter(x => x.id !== m.id); }
      else if (m.t === 'media') { if (!R(m.r) || !['theme', 'fx'].includes(m.k)) return; st.items.push(m); }
      else if (m.t === 'chat') {
        if (!R(m.r) || ws.at !== m.r) return; const img = /^data:image\//.test(m.img || '') ? m.img : undefined;
        m = { t: 'chat', r: m.r, id: crypto.randomUUID(), ts: Date.now(), who: ws.name, code: ws.code, x: String(m.x || '').slice(0, 2000), img };
        if (!m.x && !img) return; log(m.r).push(m);
      }
      else if (m.t === 'roll') { // o servidor rola os dados: ninguém pode forjar resultado
        const die = +m.die, qty = Math.min(20, Math.max(1, +m.qty | 0)), bonus = Math.min(999, Math.max(0, +m.bonus | 0));
        if (!R(m.r) || ws.at !== m.r || !DICE.includes(die)) return;
        const rolls = Array.from({ length: qty }, () => 1 + crypto.randomInt(die));
        m = { t: 'roll', r: m.r, id: crypto.randomUUID(), ts: Date.now(), who: ws.name, code: ws.code, die, qty, bonus, rolls, total: rolls.reduce((a, b) => a + b, 0) + bonus };
        log(m.r).push(m);
      } else return;
      for (const r in st.logs) if (st.logs[r].length > 500) st.logs[r] = st.logs[r].slice(-500);
      save(); bc(m);
    });
  });
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  return (info = { key, port, ips });
}
ipcMain.handle('host', () => host());
app.whenReady().then(() => {
  ses.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  ses.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media');
  const w = new BrowserWindow({ width: 1100, height: 720, backgroundColor: '#0d0b09', show: false, autoHideMenuBar: true, title: "Girallon's Club", icon: path.join(__dirname, 'renderer', 'assets', 'girallon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  w.once('ready-to-show', () => w.show());
  w.loadFile('renderer/index.html');
});
app.on('window-all-closed', () => app.quit());
