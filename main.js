const { app, BrowserWindow, ipcMain, session: ses } = require('electron');
const path = require('path'), os = require('os'), fs = require('fs'), crypto = require('crypto');
const { WebSocketServer } = require('ws');

const dir = () => app.getPath('userData'), uf = () => path.join(dir(), 'users.json');
const readU = () => { try { return JSON.parse(fs.readFileSync(uf())); } catch { return {}; } };
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64);
const codeOf = pubB64 => { const h = crypto.createHash('sha256').update(Buffer.from(pubB64, 'base64')).digest('hex').toUpperCase(); return `GC-${h.slice(0,4)}-${h.slice(4,8)}-${h.slice(8,12)}`; };
let session = null, info = null;
const pub = u => ({ name: u.name, code: u.code, pub: u.pub, friends: u.friends, tables: u.tables });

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
  u.tables = (P.tables || []).slice(0, 50).map(String); fs.writeFileSync(uf(), JSON.stringify(db));
});
ipcMain.handle('sign', (e, nonce) => {
  const u = readU()[session]; if (!u) return '';
  return crypto.sign(null, Buffer.from(String(nonce)), crypto.createPrivateKey({ key: Buffer.from(u.priv, 'base64'), format: 'der', type: 'pkcs8' })).toString('base64');
});

// ---------- Mesa (servidor embutido; dados salvos no PC do Mestre) ----------
const ADMIN = ['room', 'media', 'theme', 'fx', 'invite', 'clear', 'delmsg', 'delroom', 'bg'];
const DICE = [4, 6, 8, 10, 12, 20, 100];
function host() {
  if (info) return info;
  const t0 = Date.now(), me = readU()[session], key = crypto.randomBytes(16).toString('hex'), port = 7777;
  const file = path.join(dir(), `mesa-${me.code}.json`);
  let st = { rooms: ['Taverna', 'Masmorra'], invited: [], logs: {}, items: [], bg: {} };
  try { st = { ...st, ...JSON.parse(fs.readFileSync(file)) }; } catch {}
  let t; const save = () => { clearTimeout(t); t = setTimeout(() => fs.writeFile(file, JSON.stringify(st), () => {}), 500); };
  const wss = new WebSocketServer({ port, maxPayload: 300 * 1024 * 1024 });
  const bc = m => { const s = JSON.stringify(m); wss.clients.forEach(c => c.readyState === 1 && c.send(s)); };
  const users = () => [...wss.clients].filter(c => c.joined).map(c => ({ code: c.code, name: c.name, admin: c.admin, voice: c.voice || null }));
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
          if (!ok || !st.invited.includes(code)) throw 0;
        } catch { ws.send(JSON.stringify({ t: 'denied' })); return ws.close(); }
        ws.joined = true; ws.admin = admin; ws.code = code; ws.name = String(m.name || '?').slice(0, 24);
        ws.send(JSON.stringify({ t: 'state', admin, rooms: st.rooms, invited: st.invited, logs: st.logs, items: st.items, bg: st.bg, up: Date.now() - t0, users: users() }));
        return bc({ t: 'users', users: users() });
      }
      if (!ws.joined || (ADMIN.includes(m.t) && !ws.admin)) return;
      const R = x => st.rooms.includes(x), log = r => (st.logs[r] = st.logs[r] || []);
      if (m.t === 'vjoin') { // voz: o servidor só faz a sinalização; o áudio vai direto entre os PCs (WebRTC)
        if (!R(m.r)) return; ws.voice = m.r;
        ws.send(JSON.stringify({ t: 'vpeers', peers: [...wss.clients].filter(c => c !== ws && c.joined && c.voice === m.r && c.code !== ws.code).map(c => c.code) }));
        return bc({ t: 'users', users: users() });
      }
      else if (m.t === 'vleave') { ws.voice = null; return bc({ t: 'users', users: users() }); }
      else if (m.t === 'sig') {
        wss.clients.forEach(c => c.joined && c.code === m.to && c.voice && c.voice === ws.voice && c.readyState === 1 && c.send(JSON.stringify({ t: 'sig', from: ws.code, data: m.data })));
        return;
      }
      else if (m.t === 'room') { const r = String(m.r || '').trim().slice(0, 30); if (!r || R(r)) return; st.rooms.push(r); st.logs[r] = []; m = { t: 'room', r }; }
      else if (m.t === 'delroom') { if (st.rooms.length < 2 || !R(m.r)) return; wss.clients.forEach(c => { if (c.voice === m.r) c.voice = null; }); st.rooms = st.rooms.filter(x => x !== m.r); delete st.logs[m.r]; delete st.bg[m.r]; st.items = st.items.filter(x => x.r !== m.r); }
      else if (m.t === 'invite') {
        const c = String(m.code), on = !!m.on; st.invited = st.invited.filter(x => x !== c); if (on) st.invited.push(c);
        if (!on) wss.clients.forEach(w => !w.admin && w.code === c && w.close());
        m = { t: 'invite', invited: st.invited };
      }
      else if (m.t === 'bg') { // fundo do chat (só o Mestre)
        if (!R(m.r)) return; const img = /^data:image\//.test(m.img || '') && m.img.length < 12e6 ? m.img : null;
        if (img) st.bg[m.r] = img; else delete st.bg[m.r]; m = { t: 'bg', r: m.r, img };
      }
      else if (m.t === 'clear') { if (!R(m.r)) return; st.logs[m.r] = []; }
      else if (m.t === 'delmsg') { if (!R(m.r)) return; st.logs[m.r] = log(m.r).filter(x => x.id !== m.id); }
      else if (m.t === 'media') { if (!R(m.r) || !['theme', 'fx'].includes(m.k)) return; st.items.push(m); }
      else if (m.t === 'theme' || m.t === 'fx') { if (!R(m.r)) return; }
      else if (m.t === 'chat') {
        if (!R(m.r)) return; const img = /^data:image\//.test(m.img || '') ? m.img : undefined;
        m = { t: 'chat', r: m.r, id: crypto.randomUUID(), ts: Date.now(), who: ws.name, code: ws.code, x: String(m.x || '').slice(0, 2000), img };
        if (!m.x && !img) return; log(m.r).push(m);
      }
      else if (m.t === 'roll') { // o servidor rola os dados: ninguém pode forjar resultado
        const die = +m.die, qty = Math.min(20, Math.max(1, +m.qty | 0)), bonus = Math.min(999, Math.max(0, +m.bonus | 0));
        if (!R(m.r) || !DICE.includes(die)) return;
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
