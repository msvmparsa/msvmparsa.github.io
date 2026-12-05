/* ==========================================================================
   common.js — एडमिन पैनल और "छात्र प्रबंधन" दोनों में काम आने वाले टूल
   GitHub से पढ़ना/लिखना, फ़ोटो छोटी करना, तारीख, रुपये, आदि।
   ========================================================================== */
'use strict';
window.M = (function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const td = () => ymd(new Date());
  const MON = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
  const fd = s => { if (!s) return ''; const [y, m, d] = String(s).split('-'); return (+d) + ' ' + MON[m - 1] + ' ' + y; };
  const rs = n => { const v = Math.round(+n || 0); return (v < 0 ? '−' : '') + '₹' + Math.abs(v).toLocaleString('en-IN'); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clone = o => JSON.parse(JSON.stringify(o));
  /* लॉग-इन: इसी फ़ोन में 30 दिन तक याद रहता है (ऐप बंद करने पर भी), "लॉग-आउट" दबाने पर हटता है */
  const SESS_DAYS = 30;
  function sessGet() {
    try {
      let raw = localStorage.getItem('msvm.session');
      if (!raw) { const old = sessionStorage.getItem('msvm.admin'); if (old) { sessSet(old); raw = localStorage.getItem('msvm.session'); } }
      if (!raw) return null; const o = JSON.parse(raw);
      if (!o.u || !(o.exp > Date.now())) { localStorage.removeItem('msvm.session'); return null; }
      if (o.exp - Date.now() < (SESS_DAYS - 1) * 864e5) sessSet(o.u);
      return o.u;
    } catch (e) { return null; }
  }
  function sessSet(u) { try { localStorage.setItem('msvm.session', JSON.stringify({ u, exp: Date.now() + SESS_DAYS * 864e5 })); sessionStorage.setItem('msvm.admin', u); } catch (e) {} }
  function sessDel() { try { localStorage.removeItem('msvm.session'); sessionStorage.removeItem('msvm.admin'); } catch (e) {} }
  /* एडमिन सूची: इंटरनेट/GitHub में दिक्कत हो तो पिछली सूची से काम चलता है — लॉग-आउट नहीं होता */
  async function loadAdminList() {
    try { const a = await readSiteJSON('data/admins.json'); if (a && Array.isArray(a.users)) { try { localStorage.setItem('msvm.adminsCache', JSON.stringify(a)); } catch (e) {} return { list: a, fresh: true }; } } catch (e) {}
    try { const c = JSON.parse(localStorage.getItem('msvm.adminsCache') || 'null'); if (c) return { list: c, fresh: false }; } catch (e) {}
    return { list: null, fresh: false };
  }
  const K = { session: 'msvm.admin', token: 'msvm.ghToken', repo: 'msvm.ghRepo', dataRepo: 'msvm.dataRepo', draft: 'msvm.draft' };
  const ls = {
    get: (k, s) => { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set: (k, v, s) => { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) {} },
    del: (k, s) => { try { (s ? sessionStorage : localStorage).removeItem(k); } catch (e) {} }
  };
  function toast(t, ms) { const el = $('#toast'); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms || 2800); }

  async function sha256(text) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  const hashFor = (u, p) => sha256('msvm|' + u.toLowerCase().trim() + '|' + p);
  const b64enc = s => { const b = typeof s === 'string' ? new TextEncoder().encode(s) : s; let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(o); };
  const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\n/g, '')), c => c.charCodeAt(0)));

  /* ---------------- GitHub ---------------- */
  function siteRepo() {
    try { const s = JSON.parse(ls.get(K.repo) || 'null'); if (s && s.owner && s.repo) return Object.assign({ branch: 'main' }, s); } catch (e) {}
    const h = location.hostname;
    if (h.endsWith('.github.io')) { const owner = h.split('.')[0]; const seg = location.pathname.split('/').filter(Boolean)[0]; return { owner, repo: seg && !/\.html?$/.test(seg) ? seg : h, branch: 'main' }; }
    return { owner: '', repo: '', branch: 'main' };
  }
  const dataRepo = () => ({ owner: siteRepo().owner, repo: ls.get(K.dataRepo) || 'msvm-data' });
  const token = () => ls.get(K.token) || '';
  function ghMsg(status, priv) {
    if (status === 401) return 'GitHub टोकन ग़लत है या उसकी मियाद ख़त्म हो गई। एडमिन पैनल के GitHub टैब में नया टोकन डालें।';
    if (status === 403) return priv ? 'टोकन को प्राइवेट रिपॉज़िटरी "' + dataRepo().repo + '" की अनुमति नहीं है।' : 'इस टोकन को बदलाव की अनुमति नहीं है। टोकन में "Contents: Read and write" चुनें।';
    if (status === 404) return priv ? 'प्राइवेट रिपॉज़िटरी "' + dataRepo().repo + '" नहीं मिली, या टोकन में वह चुनी नहीं गई।' : 'वेबसाइट की रिपॉज़िटरी नहीं मिली। GitHub टैब में नाम जाँचें।';
    if (status === 409 || status === 422) return 'GitHub पर अभी कोई और बदलाव हुआ है। थोड़ी देर बाद फिर कोशिश करें।';
    return 'GitHub से जुड़ नहीं पाए (' + status + ')।';
  }
  /** priv=true → private data repo, otherwise the website repo */
  async function gh(path, opt, priv) {
    opt = opt || {};
    if (DEMO() && path === '') return { private: true, demo: true }; const R = priv ? dataRepo() : siteRepo();
    if (!token()) { const e = new Error('पहले एडमिन पैनल के GitHub टैब में टोकन जोड़ें।'); e.noToken = true; throw e; }
    if (!R.owner || !R.repo) throw new Error('GitHub टैब में यूज़र नाम और रिपॉज़िटरी का नाम भरें।');
    let res;
    try {
      res = await fetch('https://api.github.com/repos/' + R.owner + '/' + R.repo + path, {
        method: opt.method || 'GET', cache: 'no-store',
        headers: Object.assign({ Authorization: 'Bearer ' + token(), Accept: opt.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' }, opt.body ? { 'Content-Type': 'application/json' } : {}),
        body: opt.body ? JSON.stringify(opt.body) : undefined
      });
    } catch (e) { const er = new Error('इंटरनेट से जुड़ नहीं पाए। नेटवर्क जाँचें।'); er.offline = true; throw er; }
    if (opt.allow404 && res.status === 404) return null;
    if (!res.ok) { const er = new Error(ghMsg(res.status, priv)); er.status = res.status; throw er; }
    if (opt.raw) return res.text();
    return res.status === 204 ? null : res.json();
  }
  /** many files in ONE commit (website repo or private repo) */
  async function commit(files, message, priv) {
    if (DEMO()) { for (const f of files) { const k = demoKey(priv, f.path); if (/^videos\//.test(f.path)) { if (f.remove) await idbDel(k); else await idbPut(k, f.blob); continue; } if (f.remove) ls.del(k); else demoSet(k, f.encoding === 'base64' ? f.content : b64enc(f.content)); } return; }
    const br = priv ? 'main' : (siteRepo().branch || 'main');
    let ref;
    try { ref = await gh('/git/ref/heads/' + br, {}, priv); }
    catch (e) { if (priv && e.status === 404 || priv && e.status === 409) { ref = null; } else throw e; }
    if (!ref) {   // empty private repo: first file through the contents API
      const f = files.shift(); await gh('/contents/' + f.path, { method: 'PUT', body: { message, content: f.encoding === 'base64' ? f.content : b64enc(f.content) } }, priv);
      if (!files.length) return; ref = await gh('/git/ref/heads/' + br, {}, priv);
    }
    const parent = await gh('/git/commits/' + ref.object.sha, {}, priv);
    const tree = [];
    for (const f of files) {
      if (f.remove) { const ex = await gh('/contents/' + f.path.split('/').map(encodeURIComponent).join('/') + '?ref=' + br, { allow404: true }, priv); if (ex) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null }); continue; }
      const blob = await gh('/git/blobs', { method: 'POST', body: { content: f.content, encoding: f.encoding || 'utf-8' } }, priv);
      tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
    }
    const nt = await gh('/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree } }, priv);
    const c = await gh('/git/commits', { method: 'POST', body: { message, tree: nt.sha, parents: [ref.object.sha] } }, priv);
    await gh('/git/refs/heads/' + br, { method: 'PATCH', body: { sha: c.sha } }, priv);
  }
  /** read a JSON file: from GitHub (fresh) when a token exists, else from the website itself */
  const DEMO = () => !token();
  const demoKey = (priv, p) => 'msvm.demo.' + (priv ? 'data' : 'site') + ':' + p;
  function demoSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { toast('डेमो में जगह भर गई — कुछ फ़ोटो हटाएँ।', 5000); throw new Error('डेमो में जगह भर गई।'); } }
  let liveDemo = null;
  /** is the real (published) website still showing demo data? If not, old demo copies in this browser are thrown away */
  async function isLiveDemo() {
    if (liveDemo !== null) return liveDemo;
    try { const r = await fetch('data/site.json?v=' + Date.now(), { cache: 'no-store' }); liveDemo = !!(r.ok && (await r.json()).demo); } catch (e) { liveDemo = false; }
    if (!liveDemo) clearDemoStore();
    return liveDemo;
  }
  function clearDemoStore() {
    try { Object.keys(localStorage).filter(k => k.startsWith('msvm.demo.') || k === 'msvm.demoWiped').forEach(k => localStorage.removeItem(k)); } catch (e) {}
    try { indexedDB.deleteDatabase('msvm-demo'); } catch (e) {}
  }
  async function readSiteJSON(path) {
    if (DEMO() && await isLiveDemo()) { const o = ls.get(demoKey(false, path)); if (o) return JSON.parse(b64dec(o)); }
    if (token()) { try { const t = await gh('/contents/' + path + '?ref=' + (siteRepo().branch || 'main'), { raw: true, allow404: true }); if (t) return JSON.parse(t); if (t === null) return null; } catch (e) { if (e.status === 401) throw e; } }
    const r = await fetch(path + '?v=' + Date.now(), { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw new Error(path); return r.json();
  }
  /* ---------------- private repo: JSON files with sha + offline queue ---------------- */
  const PS = { files: {}, busy: {}, again: {}, onStatus: null };
  const cacheKey = p => 'msvm.p.' + p;
  function psStatus() {
    const dirty = Object.keys(PS.files).some(p => PS.files[p].dirty);
    const busy = Object.keys(PS.busy).some(p => PS.busy[p]);
    const err = Object.keys(PS.files).map(p => PS.files[p].err).find(Boolean);
    PS.onStatus && PS.onStatus(busy ? 'saving' : err || (dirty ? 'offline' : 'ok'));
  }
  async function pLoad(path, def) {
    if (DEMO()) { const o = ls.get(demoKey(true, path)); const data = o ? JSON.parse(b64dec(o)) : def; PS.files[path] = { data, sha: null, dirty: false }; return data; }
    let cached = null; try { cached = JSON.parse(ls.get(cacheKey(path)) || 'null'); } catch (e) {}
    if (cached && cached.dirty) { PS.files[path] = cached; pSave(path); return cached.data; }
    try {
      const meta = await gh('/contents/' + path, { allow404: true }, true);
      let data = def;
      if (meta) { const blob = await gh('/git/blobs/' + meta.sha, {}, true); data = JSON.parse(b64dec(blob.content)); }
      PS.files[path] = { data, sha: meta ? meta.sha : null, dirty: false };
      ls.set(cacheKey(path), JSON.stringify(PS.files[path]));
      return data;
    } catch (e) {
      if (e.offline && cached) { PS.files[path] = cached; return cached.data; }
      throw e;
    }
  }
  function pChanged(path) { if (DEMO()) { demoSet(demoKey(true, path), b64enc(JSON.stringify(PS.files[path].data))); psStatus(); return; } const f = PS.files[path]; f.dirty = true; f.err = null; ls.set(cacheKey(path), JSON.stringify(f)); pSave(path); }
  async function pSave(path) {
    if (PS.busy[path]) { PS.again[path] = true; return; }
    const f = PS.files[path]; if (!f || !f.dirty) return;
    PS.busy[path] = true; psStatus();
    try {
      const body = { message: 'अपडेट: ' + path, content: b64enc(JSON.stringify(f.data)) }; if (f.sha) body.sha = f.sha;
      const r = await gh('/contents/' + path, { method: 'PUT', body }, true);
      f.sha = r.content.sha; if (!PS.again[path]) f.dirty = false; f.err = null; ls.set(cacheKey(path), JSON.stringify(f));
    } catch (e) {
      f.err = e.offline ? null : (e.status === 409 || e.status === 422 ? 'conflict' : 'error'); if (f.err) f.errMsg = e.message;
    } finally {
      PS.busy[path] = false;
      if (PS.again[path]) { PS.again[path] = false; pSave(path); } else psStatus();
    }
  }
  function pRetry() { if (DEMO()) return; Object.keys(PS.files).forEach(p => { if (PS.files[p].dirty) { PS.files[p].err = null; pSave(p); } }); }
  addEventListener('online', pRetry);
  async function pReadRaw(path) { if (DEMO()) return ls.get(demoKey(true, path)); try { const meta = await gh('/contents/' + path, { allow404: true }, true); if (!meta) return null; const blob = await gh('/git/blobs/' + meta.sha, {}, true); return blob.content.replace(/\n/g, ''); } catch (e) { return null; } }
  async function pPutRaw(path, b64) {
    if (DEMO()) { demoSet(demoKey(true, path), b64); return; }
    const meta = await gh('/contents/' + path, { allow404: true }, true);
    const body = { message: 'फ़ोटो: ' + path, content: b64 }; if (meta) body.sha = meta.sha;
    await gh('/contents/' + path, { method: 'PUT', body }, true);
  }
  async function pDelRaw(path) { if (DEMO()) { ls.del(demoKey(true, path)); return; } try { const meta = await gh('/contents/' + path, { allow404: true }, true); if (meta) await gh('/contents/' + path, { method: 'DELETE', body: { message: 'हटाया: ' + path, sha: meta.sha } }, true); } catch (e) {} }


  /* ---------------- हिंदी ↔ English names ---------------- */
  const RV = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au' };
  const RM = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o' };
  const RC = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h' };
  const RN = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f' };
  /** देवनागरी नाम → English अक्षर (जैसे "आरव कुमार" → "Aarav Kumar") */
  function romanize(str) {
    return String(str || '').normalize('NFC').split(/(\s+)/).map(w => {
      if (!/[\u0900-\u097F]/.test(w)) return w;
      const ch = [...w.normalize('NFD')]; let o = '';
      for (let i = 0; i < ch.length; i++) {
        const c = ch[i];
        if (RV[c]) { o += (c === 'आ' && o.length) ? 'a' : RV[c]; continue; }
        if (RC[c]) {
          let cons = RC[c]; if (ch[i + 1] === '\u093C') { cons = RN[c] || cons; i++; }
          const nx = ch[i + 1];
          if (nx === '्') { o += cons; i++; continue; }
          if (RM[nx]) { o += cons + RM[nx]; i++; continue; }
          const last = i === ch.length - 1 || (ch[i + 1] === 'ं' || ch[i + 1] === 'ँ') && i + 1 === ch.length - 1;
          const medial = o.length && /[aeiou]$/.test(o) && RC[ch[i + 1]] && (RM[ch[i + 2]] || ch[i + 2] === '\u093C' && RM[ch[i + 3]]);
          o += cons + (((last && ch[i - 1] !== '्') || medial) && o.length ? '' : 'a'); continue;
        }
        if (c === 'ं' || c === 'ँ') { o += (ch[i + 1] === 'ह' && i + 2 >= ch.length - 1) ? 'ng' : 'n'; continue; }
        if (c === 'ः') { o += 'h'; continue; }
        if (/[a-zA-Z0-9.]/.test(c)) o += c;
      }
      o = o.replace(/ngh$/, 'ngh').replace(/nh$/, 'ngh');
      return o.charAt(0).toUpperCase() + o.slice(1);
    }).join('');
  }
  /** a loose "sound skeleton" so aarav / arav / आरव all match */
  function skel(str) {
    let t = /[\u0900-\u097F]/.test(str || '') ? romanize(str) : String(str || '');
    t = t.toLowerCase().replace(/[^a-z]/g, '');
    t = t.replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks').replace(/ck/g, 'k').replace(/(sh|ch|kh|gh|th|dh|bh|jh)/g, m => m[0])
      .replace(/aa/g, 'a').replace(/(ee|ii)/g, 'i').replace(/(oo|uu)/g, 'u').replace(/(.)\1+/g, '$1');
    return t.length > 2 ? t.replace(/a$/, '') : t;
  }
  /** does query q match any of the given texts (Hindi or English, spelling-tolerant)? */
  function nameMatch(q, fields) {
    q = String(q || '').trim().toLowerCase(); if (!q) return true;
    const hay = fields.filter(Boolean).join(' ').toLowerCase(); if (hay.includes(q)) return true;
    const words = q.split(/\s+/).filter(Boolean);
    return words.every(w => { if (hay.includes(w)) return true; const k = skel(w); if (k.length < 2) return false; return fields.some(f => String(f || '').split(/\s+/).some(fw => skel(fw).startsWith(k))); });
  }


  /* ---------------- photo editor: zoom, left↔right, up↕down, drag ---------------- */
  // CROP presets: aspect (width/height), round frame, output width in px
  const CROP = { round: [1, true, 400], logo: [1, true, 300], hero: [3, false, 1800], about: [1.6, false, 960], gallery: [4 / 3, false, 1400], custom: [4 / 3, false, 1400], id: [5 / 6, false, 300], sign: [3, false, 1200], seal: [1, false, 700] };
  function loadImg(src) { return new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('यह फ़ोटो खुल नहीं रही। JPG या PNG फ़ोटो चुनें।')); im.src = src; }); }
  function photoEditor(src, kind, title) {
    const [aspect, round, outW] = CROP[kind] || CROP.gallery;
    return new Promise(async (resolve) => {
      let im; try { im = await loadImg(src); } catch (e) { toast(e.message); return resolve(null); }
      let dlg = $('#ped');
      if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'ped'; dlg.className = 'ed pe'; document.body.appendChild(dlg); }
      const W = Math.min(round ? 300 : 460, innerWidth - 70), H = Math.round(W / aspect);
      dlg.innerHTML = `<form method="dialog" class="pe-form"><h2 style="margin:0">${esc(title || 'फ़ोटो सेट करें')}</h2><p class="help" style="margin:0">फ़ोटो पर उँगली या माउस से <b>खींचकर</b>, या स्लाइडर से फ़ोटो सेट करें।</p>
        <div class="pe-frame ${round ? 'round' : ''}" style="width:${W}px;height:${H}px"><img alt="" draggable="false"></div>
        <label>ज़ूम<input type="range" name="z" min="100" max="400" value="100"></label><label>बाएँ ↔ दाएँ<input type="range" name="x" min="0" max="100" value="50"></label><label>ऊपर ↕ नीचे<input type="range" name="y" min="0" max="100" value="${round ? 35 : 50}"></label>
        <div class="row"><button type="button" class="btn btn-line btn-sm" data-pe="reset">रीसेट</button><button type="button" class="btn btn-line" data-pe="cancel">रद्द करें</button><button type="button" class="btn btn-blue" data-pe="ok">ठीक है</button></div></form>`;
      const img = dlg.querySelector('img'), fr = dlg.querySelector('.pe-frame'), f = dlg.querySelector('form');
      img.src = im.src;
      const base = Math.max(W / im.naturalWidth, H / im.naturalHeight);
      const geo = () => { const sc = base * f.z.value / 100, dw = im.naturalWidth * sc, dh = im.naturalHeight * sc; return { dw, dh, ox: dw - W, oy: dh - H, left: -(dw - W) * f.x.value / 100, top: -(dh - H) * f.y.value / 100 }; };
      const paint = () => { const g = geo(); img.style.cssText = `width:${g.dw}px;height:${g.dh}px;left:${g.left}px;top:${g.top}px`; };
      f.addEventListener('input', paint); paint();
      let drag = null;
      fr.addEventListener('pointerdown', e => { fr.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, fx: +f.x.value, fy: +f.y.value }; fr.classList.add('drag'); });
      fr.addEventListener('pointermove', e => { if (!drag) return; const g = geo(); if (g.ox > 0) f.x.value = Math.max(0, Math.min(100, drag.fx - (e.clientX - drag.x) / g.ox * 100)); if (g.oy > 0) f.y.value = Math.max(0, Math.min(100, drag.fy - (e.clientY - drag.y) / g.oy * 100)); paint(); });
      ['pointerup', 'pointercancel'].forEach(t => fr.addEventListener(t, () => { drag = null; fr.classList.remove('drag'); }));
      fr.addEventListener('wheel', e => { e.preventDefault(); f.z.value = Math.max(100, Math.min(400, +f.z.value - Math.sign(e.deltaY) * 10)); paint(); }, { passive: false });
      const finish = v => { dlg.close(); resolve(v); };
      dlg.onclick = e => {
        const b = e.target.closest('[data-pe]'); if (!b) return;
        if (b.dataset.pe === 'reset') { f.z.value = 100; f.x.value = 50; f.y.value = round ? 35 : 50; paint(); return; }
        if (b.dataset.pe === 'cancel') return finish(null);
        const g = geo(), outH = Math.round(outW / aspect), r = outW / W;
        const c = document.createElement('canvas'); c.width = outW; c.height = outH; const x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, outW, outH); x.imageSmoothingQuality = 'high'; x.drawImage(im, g.left * r, g.top * r, g.dw * r, g.dh * r);
        const url = c.toDataURL('image/jpeg', 0.86); finish({ url, b64: url.split(',')[1] });
      };
      dlg.oncancel = e => { e.preventDefault(); finish(null); };
      dlg.showModal();
    });
  }
  const fileUrl = file => new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = () => bad(new Error('फ़ाइल पढ़ी नहीं जा सकी।')); fr.readAsDataURL(file); });
  function showCropPreview(input, url) {
    const kind = input.dataset.crop, key = input.name || input.id, scope = input.closest('form') || document;
    let pv = scope.querySelector(`img.cp-prev[data-for="${key}"]`);
    if (!pv) { pv = document.createElement('img'); pv.className = 'cp-prev preview' + (CROP[kind] && CROP[kind][1] ? ' round' : ' wide'); pv.dataset.for = key; (input.closest('.phrow') || input.parentElement).before(pv); }
    pv.src = url; pv.hidden = false;
  }
  // every <input type=file data-crop="kind"> opens the editor right after a photo is chosen
  document.addEventListener('change', async e => {
    const inp = e.target; if (!inp.matches || !inp.matches('input[type=file][data-crop]')) return;
    const files = [...inp.files].filter(f => /^image\//.test(f.type)); inp._crop = null; inp._crops = [];
    for (let i = 0; i < files.length; i++) {
      const r = await photoEditor(await fileUrl(files[i]), inp.dataset.crop, files.length > 1 ? `फ़ोटो ${i + 1} / ${files.length} सेट करें` : 'फ़ोटो सेट करें');
      if (!r) { if (files.length === 1) { inp.value = ''; } continue; }
      inp._crops.push(r); inp._crop = r;
    }
    if (inp._crop && !inp.multiple) showCropPreview(inp, inp._crop.url);
    if (inp.multiple && inp._crops.length) toast(inp._crops.length + ' फ़ोटो तैयार। अब "जोड़ें" दबाएँ।');
  });
  // <button data-recrop="inputName" data-src="url"> re-opens the editor on the current photo
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('[data-recrop]'); if (!b) return; e.preventDefault();
    const scope = b.closest('form') || document; const inp = scope.querySelector(`input[type=file][name="${b.dataset.recrop}"]`); if (!inp) return;
    const src = (inp._crop && inp._crop.url) || b.dataset.src; if (!src) return;
    const r = await photoEditor(src, inp.dataset.crop); if (r) { inp._crop = r; showCropPreview(inp, r.url); }
  });
  /** the photo for an <input data-crop>: what the editor made, or (if it was skipped) a centred crop */
  async function croppedFrom(inp) {
    if (!inp) return null; if (inp._crop) return inp._crop; const f = inp.files && inp.files[0]; if (!f) return null;
    const [aspect, , outW] = CROP[inp.dataset.crop] || CROP.gallery; const im = await loadImg(await fileUrl(f));
    const H = outW / aspect, sc = Math.max(outW / im.naturalWidth, H / im.naturalHeight), c = document.createElement('canvas'); c.width = outW; c.height = Math.round(H);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, (outW - im.naturalWidth * sc) / 2, (H - im.naturalHeight * sc) / 2, im.naturalWidth * sc, im.naturalHeight * sc);
    const url = c.toDataURL('image/jpeg', 0.86); return { url, b64: url.split(',')[1] };
  }

  /* ---------------- video: 60 seconds, 8 MB, auto-compress ---------------- */
  const VIDEO = { maxSec: 60, maxMB: 8 };
  function videoMeta(url) { return new Promise((ok, bad) => { const v = document.createElement('video'); v.preload = 'metadata'; v.muted = true; v.playsInline = true; v.onloadedmetadata = () => ok({ duration: v.duration, w: v.videoWidth, h: v.videoHeight, v }); v.onerror = () => bad(new Error('यह वीडियो खुल नहीं रहा। MP4 वीडियो चुनें।')); v.src = url; }); }
  function seek(v, t) { return new Promise(ok => { const done = () => { v.removeEventListener('seeked', done); ok(); }; v.addEventListener('seeked', done); v.currentTime = t; }); }
  async function posterOf(v, t) {
    await seek(v, Math.min(t, Math.max(0, v.duration - .1)));
    const c = document.createElement('canvas'); const sc = Math.min(1, 1280 / v.videoWidth); c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); const url = c.toDataURL('image/jpeg', .82); return { url, b64: url.split(',')[1] };
  }
  function recMime() { const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']; return (window.MediaRecorder && c.find(m => MediaRecorder.isTypeSupported(m))) || ''; }
  /** re-encode [start, start+len] of a video so it fits in maxBytes; plays it once in the background */
  async function reencode(url, start, len, maxBytes, onProgress) {
    const mime = recMime(); if (!mime) throw new Error('यह ब्राउज़र वीडियो छोटा नहीं कर सकता। Chrome में खोलें, या छोटा वीडियो चुनें।');
    const { v } = await videoMeta(url); v.muted = false; v.volume = 0;
    const total = maxBytes * 8 * 0.9 / len; const aud = 64000; const vbit = Math.max(250000, total - aud);
    const maxH = vbit > 2500000 ? 720 : vbit > 1200000 ? 540 : vbit > 600000 ? 480 : 360;
    const sc = Math.min(1, maxH / Math.min(v.videoWidth, v.videoHeight)); const cw = Math.round(v.videoWidth * sc / 2) * 2, ch = Math.round(v.videoHeight * sc / 2) * 2;
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d');
    const stream = c.captureStream(30);
    try { const ac = new (window.AudioContext || window.webkitAudioContext)(); const srcN = ac.createMediaElementSource(v); const dest = ac.createMediaStreamDestination(); srcN.connect(dest); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); v._ac = ac; } catch (e) { /* no audio track */ }
    v.volume = 1;
    await seek(v, start);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(vbit), audioBitsPerSecond: aud }); const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(ok => rec.onstop = ok);
    let raf; const draw = () => { g.drawImage(v, 0, 0, cw, ch); const t = v.currentTime - start; onProgress && onProgress(Math.min(1, t / len)); if (t >= len || v.ended) { rec.state !== 'inactive' && rec.stop(); v.pause(); return; } raf = requestAnimationFrame(draw); };
    rec.start(1000); try { await v.play(); } catch (e) { v.muted = true; await v.play(); } draw();
    await stopped; cancelAnimationFrame(raf); if (v._ac) v._ac.close();
    return new Blob(chunks, { type: mime.split(';')[0] });
  }
  const blobB64 = blob => new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = () => bad(new Error('वीडियो पढ़ा नहीं जा सका।')); fr.readAsDataURL(blob); });
  /** dialog: choose part (if long), compress (if big); resolves {blob, ext, b64, url, poster, duration} or null */
  function videoDialog(file) {
    return new Promise(async resolve => {
      let dlg = $('#ped'); if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'ped'; dlg.className = 'ed pe'; document.body.appendChild(dlg); }
      const url = URL.createObjectURL(file); let meta;
      try { meta = await videoMeta(url); } catch (e) { toast(e.message, 5000); URL.revokeObjectURL(url); return resolve(null); }
      const dur = meta.duration, long = dur > VIDEO.maxSec + .5, big = file.size > VIDEO.maxMB * 1048576, odd = !/^video\/(mp4|webm)$/.test(file.type);
      const mb = (file.size / 1048576).toFixed(1);
      dlg.innerHTML = `<form method="dialog" class="pe-form"><h2 style="margin:0">वीडियो जोड़ें</h2>
        <video src="${url}" controls playsinline muted style="width:100%;max-height:260px;border-radius:12px;background:#000"></video>
        <p style="margin:0">लंबाई: <b>${Math.round(dur)} सेकंड</b> · आकार: <b>${mb} MB</b> <span class="help">(सीमा: ${VIDEO.maxSec} सेकंड, ${VIDEO.maxMB} MB)</span></p>
        ${long ? `<label>वीडियो ${VIDEO.maxSec} सेकंड से लंबा है — कहाँ से शुरू हो? <b id="vsT">0:00</b> से ${VIDEO.maxSec} सेकंड रखे जाएँगे<input type="range" name="st" min="0" max="${Math.floor(dur - VIDEO.maxSec)}" value="0"></label>` : ''}
        <p class="${long || big || odd ? 'due' : 'paid'}" style="margin:0">${long || big || odd ? 'वीडियो अपने-आप छोटा किया जाएगा (अच्छी क्वालिटी रखते हुए)। इसमें वीडियो की लंबाई जितना समय लगेगा।' : 'वीडियो सीमा के अंदर है, जैसा है वैसा ही जुड़ेगा।'}</p>
        <label>कैप्शन<input name="cap" placeholder="जैसे: वार्षिक उत्सव 2026"></label>
        <div class="vprog" hidden><span></span></div><p class="help" id="vMsg" style="margin:0"></p>
        <div class="row"><button type="button" class="btn btn-line" data-pv="cancel">रद्द करें</button><button type="button" class="btn btn-blue" data-pv="ok">जोड़ें</button></div></form>`;
      const f = dlg.querySelector('form'), pv = dlg.querySelector('video'); let busy = false;
      if (long) f.st.addEventListener('input', () => { const t = +f.st.value; dlg.querySelector('#vsT').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); pv.currentTime = t; });
      const finish = v => { dlg.close(); if (!v) URL.revokeObjectURL(url); resolve(v); };
      dlg.oncancel = e => { e.preventDefault(); if (!busy) finish(null); };
      dlg.onclick = async e => {
        const b = e.target.closest('[data-pv]'); if (!b || busy) return;
        if (b.dataset.pv === 'cancel') return finish(null);
        busy = true; b.disabled = true; pv.pause();
        const start = long ? +f.st.value : 0, len = Math.min(VIDEO.maxSec, dur - start), cap = toHindiNow(f.cap.value.trim());
        const bar = dlg.querySelector('.vprog'), msg = dlg.querySelector('#vMsg'); bar.hidden = false;
        try {
          let blob = file, tries = 0;
          if (long || big || odd) {
            let target = VIDEO.maxMB * 1048576;
            do { msg.textContent = tries ? 'थोड़ा और छोटा कर रहे हैं…' : 'वीडियो छोटा हो रहा है… इस विंडो को खुला रखें।'; blob = await reencode(url, start, len, target, p => bar.firstChild.style.width = (p * 100).toFixed(0) + '%'); target *= .8; tries++; } while (blob.size > VIDEO.maxMB * 1048576 && tries < 3);
            if (blob.size > VIDEO.maxMB * 1048576) throw new Error('वीडियो इतना छोटा नहीं हो पाया। छोटा हिस्सा या दूसरा वीडियो चुनें।');
          }
          msg.textContent = 'पोस्टर फ़ोटो बन रही है…';
          const poster = await posterOf(meta.v, start + Math.min(1, len / 2));
          const out = { blob, ext: /webm/.test(blob.type) ? 'webm' : 'mp4', url: URL.createObjectURL(blob), b64: await blobB64(blob), poster, duration: Math.round(len), caption: cap, sizeMB: (blob.size / 1048576).toFixed(1) };
          URL.revokeObjectURL(url); dlg.close(); resolve(out);
        } catch (err) { busy = false; b.disabled = false; msg.textContent = err.message; msg.className = 'err'; }
      };
      dlg.showModal();
    });
  }
  /* demo videos live in IndexedDB (too big for localStorage) */
  function idb() { return new Promise((ok, bad) => { const r = indexedDB.open('msvm-demo', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); }
  async function idbPut(k, blob) { const d = await idb(); return new Promise((ok, bad) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').put(blob, k); t.oncomplete = ok; t.onerror = () => bad(t.error); }); }
  async function idbDel(k) { try { const d = await idb(); d.transaction('files', 'readwrite').objectStore('files').delete(k); } catch (e) {} }


  /* ---------------- type in English → save in हिंदी (or keep English) ---------------- */
  const HW_DICT = { kumar: 'कुमार', kumari: 'कुमारी', singh: 'सिंह', yadav: 'यादव', prasad: 'प्रसाद', sharma: 'शर्मा', verma: 'वर्मा', varma: 'वर्मा', gupta: 'गुप्ता', mishra: 'मिश्रा', pandey: 'पांडेय', tiwari: 'तिवारी', paswan: 'पासवान', mahto: 'महतो', ram: 'राम', raj: 'राज', lal: 'लाल', das: 'दास', devi: 'देवी', shri: 'श्री', sri: 'श्री', shrimati: 'श्रीमती', smt: 'श्रीमती', rahul: 'राहुल', rakesh: 'राकेश', rajesh: 'राजेश', ramesh: 'रमेश', mahesh: 'महेश', suresh: 'सुरेश', dinesh: 'दिनेश', ganesh: 'गणेश', mukesh: 'मुकेश', vikas: 'विकास', aarav: 'आरव', arav: 'आरव', sita: 'सीता', gita: 'गीता', geeta: 'गीता', rita: 'रीता', pooja: 'पूजा', puja: 'पूजा', priya: 'प्रिया', sunita: 'सुनीता', anita: 'अनीता', kavita: 'कविता', savita: 'सविता', neha: 'नेहा', amit: 'अमित', sanjay: 'संजय', ravi: 'रवि', sachin: 'सचिन', rohit: 'रोहित', mohit: 'मोहित', ankit: 'अंकित', anjali: 'अंजलि', khushi: 'ख़ुशी', radha: 'राधा', krishna: 'कृष्ण', shyam: 'श्याम', sundar: 'सुंदर', hari: 'हरि', shankar: 'शंकर', gaurav: 'गौरव', saurabh: 'सौरभ', deepak: 'दीपक', manoj: 'मनोज', anil: 'अनिल', sunil: 'सुनील', vinod: 'विनोद', santosh: 'संतोष', ashok: 'अशोक', prakash: 'प्रकाश', kamlesh: 'कमलेश', mohan: 'मोहन', sohan: 'सोहन', kaajal: 'काजल', kajal: 'काजल', riya: 'रिया', soni: 'सोनी', divya: 'दिव्या', aarti: 'आरती', jyoti: 'ज्योति', nisha: 'निशा', sapna: 'सपना', parsa: 'परसा', sarua: 'सरुआ', chowk: 'चौक', gram: 'ग्राम', vidyalaya: 'विद्यालय', mandir: 'मंदिर', saraswati: 'सरस्वती', sarswati: 'सरस्वती', maa: 'माँ', ma: 'माँ' };
  const HW_FIRST = { class: 'कक्षा', school: 'विद्यालय', exam: 'परीक्षा', result: 'परिणाम', holiday: 'छुट्टी', chhutti: 'छुट्टी', kaksha: 'कक्षा', principal: 'प्रधानाचार्य', teacher: 'शिक्षक', fees: 'फीस', fee: 'फीस' };
  const RV2 = [['aa', 'आ'], ['ai', 'ऐ'], ['au', 'औ'], ['ee', 'ई'], ['ii', 'ई'], ['oo', 'ऊ'], ['uu', 'ऊ'], ['a', 'अ'], ['i', 'इ'], ['u', 'उ'], ['e', 'ए'], ['o', 'ओ']];
  const RM2 = [['aa', 'ा'], ['ai', 'ै'], ['au', 'ौ'], ['ee', 'ी'], ['ii', 'ी'], ['oo', 'ू'], ['uu', 'ू'], ['a', ''], ['i', 'ि'], ['u', 'ु'], ['e', 'े'], ['o', 'ो']];
  const RC2 = [['ksh', 'क्ष'], ['chh', 'छ'], ['kh', 'ख'], ['gh', 'घ'], ['ch', 'च'], ['jh', 'झ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['sh', 'श'], ['gy', 'ज्ञ'], ['k', 'क'], ['g', 'ग'], ['c', 'क'], ['j', 'ज'], ['t', 'त'], ['d', 'द'], ['n', 'न'], ['p', 'प'], ['f', 'फ़'], ['b', 'ब'], ['m', 'म'], ['y', 'य'], ['r', 'र'], ['l', 'ल'], ['v', 'व'], ['w', 'व'], ['s', 'स'], ['h', 'ह'], ['z', 'ज़'], ['q', 'क'], ['x', 'क्स']];
  const at = (w, i, list) => list.find(([k]) => w.startsWith(k, i));
  /** "sunita devi" → "सुनिता देवी" (built-in rules; works without internet) */
  function romanWordToHindi(word) {
    const w = word.toLowerCase(); if (HW_FIRST[w]) return HW_FIRST[w]; if (HW_DICT[w]) return HW_DICT[w];
    let o = '', i = 0, prevCons = false, prevVowel = false;
    while (i < w.length) {
      const c = at(w, i, RC2);
      if (c) {
        const nx = at(w, i + c[0].length, RC2);
        if ((c[0] === 'n' && nx && /^(k|kh|g|gh|ch|chh|j|jh|t|th|d|dh|s|sh)$/.test(nx[0]) || c[0] === 'm' && nx && /^(p|ph|b|bh)$/.test(nx[0])) && prevVowel) { o += 'ं'; i += 1; prevCons = false; prevVowel = false; continue; }
        if (prevCons) o += '्';
        o += c[1]; i += c[0].length; prevCons = true; prevVowel = false;
        const v = at(w, i, RM2);
        if (v) { const end = i + v[0].length >= w.length; o += v[0] === 'a' && end && w.length > 2 ? 'ा' : v[0] === 'i' && end ? 'ी' : v[1]; i += v[0].length; prevCons = false; prevVowel = true; }
        continue;
      }
      const v = at(w, i, RV2);
      if (v) { o += v[1]; i += v[0].length; prevCons = false; prevVowel = true; continue; }
      o += w[i]; i++; prevCons = false; prevVowel = false;
    }
    return o;
  }
  const gCache = new Map();
  async function gSuggest(word) {
    const k = word.toLowerCase(); if (gCache.has(k)) return gCache.get(k);
    let out = [];
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 2500);
      const r = await fetch('https://inputtools.google.com/request?text=' + encodeURIComponent(k) + '&itc=hi-t-i0-und&num=4&cp=0&cs=1&ie=utf-8&oe=utf-8&app=msvm', { signal: ctl.signal });
      clearTimeout(tm); const j = await r.json(); if (j[0] === 'SUCCESS') out = (j[1][0][1] || []).filter(x => typeof x === 'string' && /[ऀ-ॿ]/.test(x));
    } catch (e) { out = []; }
    gCache.set(k, out); return out;
  }
  /* a word we convert: Roman letters only, not an abbreviation like PTM, UPI or a single capital letter */
  const isLatinWord = p => /^[a-zA-Z']+$/.test(p) && !/^[A-Z]+$/.test(p);
  /** convert now, without waiting: uses Google's answer if it already came, else the built-in rules */
  function toHindiNow(text) {
    return String(text).split(/(\s+|[,.;:!?()\/\-]+)/).map(p => { if (!isLatinWord(p)) return p; const k = p.toLowerCase(); if (HW_FIRST[k]) return HW_FIRST[k]; const g = gCache.get(k); return (g && g[0]) || romanWordToHindi(p); }).join('');
  }
  async function hindiOptions(text) {
    const parts = String(text).split(/(\s+|[,.;:!?()\/\-]+)/);
    const sugg = await Promise.all(parts.map(p => isLatinWord(p) && !HW_FIRST[p.toLowerCase()] ? gSuggest(p) : null));
    const pick = n => parts.map((p, i) => isLatinWord(p) ? (HW_FIRST[p.toLowerCase()] || (sugg[i] && (sugg[i][n] || sugg[i][0])) || romanWordToHindi(p)) : p).join('');
    const opts = [pick(0), pick(1), parts.map(p => isLatinWord(p) ? romanWordToHindi(p) : p).join('')];
    return opts.filter((x, i) => x && opts.indexOf(x) === i).slice(0, 3);
  }
  const EN_ONLY = /(En$|url|Url|^u$|^owner$|^repo$|^branch$|^data$|facebook|youtube|instagram|email|^mob$|phone|whatsapp|aadhar|^sr$|^roll$|^p[12]$|^r$|^tcPrefix$|^amt$|^qual$|^pct$|^year$|^t$|^bank$|^classes$|^established$)/;
  function hiEligible(el) {
    if (!el.matches || !el.matches('input:not([type]),input[type=text],input[type=search],textarea') || el.readOnly) return false;
    if (!el.closest('.admin-body') || el.closest('#ped') || el.dataset.noHi !== undefined) return false;
    if (['q', 'lu', 'lp', 'tok', 'pFind'].includes(el.id)) return false;
    if (EN_ONLY.test(el.name || '') || el.getAttribute('autocapitalize') === 'none') return false;
    return true;
  }
  let hiTimer = null;
  document.addEventListener('input', e => {
    const el = e.target; if (!hiEligible(el)) return;
    clearTimeout(hiTimer);
    const box = hiBox(el);
    if (!/[a-zA-Z]/.test(el.value)) { box.hidden = true; return; }
    if (el.dataset.keepEn && el.dataset.keepEn !== el.value) delete el.dataset.keepEn;
    if (el.dataset.keepEn) { box.innerHTML = `<span>English में सेव होगा</span><button type="button" class="hi-undo">हिंदी में करें</button>`; box.hidden = false; return; }
    hiTimer = setTimeout(async () => {
      const val = el.value; const opts = await hindiOptions(val); if (el.value !== val || el.dataset.keepEn) return;
      el._hiOpts = { v: val, pick: opts[0] };
      box.innerHTML = `<span>सेव होगा:</span>${opts.map((o, i) => `<button type="button" class="hi-chip ${i ? '' : 'on'}" data-hi="${esc(o)}">${esc(o)}</button>`).join('')}<button type="button" class="hi-keep">English ही रखें</button>`;
      box.hidden = false;
    }, 250);
  });
  function fillPair(el, typed) {
    const form = el.closest('form'); const pair = form && el.name && form.querySelector(`[name="${el.name}En"]`);
    if (pair && !pair.value.trim() && /^[a-zA-Z\s.']+$/.test(typed)) pair.value = typed.trim().replace(/\b\w/g, m => m.toUpperCase());
  }
  /* on every save: fields still in English letters are saved in Hindi, unless "English ही रखें" was pressed */
  document.addEventListener('submit', e => {
    const f = e.target; if (!f.querySelectorAll) return;
    f.querySelectorAll('input,textarea').forEach(el => {
      if (!hiEligible(el)) return; const v = el.value; if (!/[a-zA-Z]/.test(v) || el.dataset.keepEn === v) return;
      const hi = (el._hiOpts && el._hiOpts.v === v && el._hiOpts.pick) || toHindiNow(v);
      if (hi && hi !== v) { el.value = hi; fillPair(el, v); if (el._hiBox) el._hiBox.hidden = true; }
    });
  }, true);
  function hiBox(el) {
    let box = el._hiBox; if (box && box.isConnected) return box;
    box = document.createElement('div'); box.className = 'hi-box'; box.hidden = true; el._hiBox = box;
    (el.closest('label') || el).after(box);
    box.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return; ev.preventDefault();
      if (b.classList.contains('hi-keep')) { el.dataset.keepEn = el.value; box.innerHTML = `<span>English में सेव होगा</span><button type="button" class="hi-undo">हिंदी में करें</button>`; el.focus(); return; }
      if (b.classList.contains('hi-undo')) { delete el.dataset.keepEn; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus(); return; }
      const typed = el.value; el.value = b.dataset.hi; box.hidden = true;
      fillPair(el, typed);
      el.dispatchEvent(new Event('change', { bubbles: true })); el.focus();
    });
    return box;
  }


  /* ---------------- 👁 show / hide password ---------------- */
  const EYE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.2M6.2 6.2C3.6 8 2 12 2 12s3.5 7 10 7a9.6 9.6 0 004.7-1.2M9.9 9.9a3 3 0 004.2 4.2"/></svg>';
  function addEyes(root) {
    (root || document).querySelectorAll('input[type=password]:not([data-eye])').forEach(inp => {
      inp.dataset.eye = '1'; inp.dataset.noHi = '';
      const w = document.createElement('span'); w.className = 'pw-wrap'; inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.setAttribute('aria-label', 'पासवर्ड दिखाएँ'); b.innerHTML = EYE;
      b.addEventListener('click', () => { const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = show ? EYE_OFF : EYE; b.setAttribute('aria-label', show ? 'पासवर्ड छिपाएँ' : 'पासवर्ड दिखाएँ'); inp.focus(); });
      w.appendChild(b);
    });
  }
  document.addEventListener('DOMContentLoaded', () => { addEyes(); new MutationObserver(() => addEyes()).observe(document.body, { childList: true, subtree: true }); });

  /* ---------------- images ---------------- */
  function readImage(file, max, square) {
    return new Promise((ok, bad) => {
      const fr = new FileReader();
      fr.onerror = () => bad(new Error('फ़ोटो पढ़ी नहीं जा सकी।'));
      fr.onload = () => {
        const im = new Image();
        im.onerror = () => bad(new Error('यह फ़ोटो खुल नहीं रही। JPG या PNG फ़ोटो चुनें।'));
        im.onload = () => {
          let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
          if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 4; sw = sh = m; }
          const sc = Math.min(1, max / Math.max(sw, sh));
          const c = document.createElement('canvas'); c.width = Math.round(sw * sc); c.height = Math.round(sh * sc);
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
          const url = c.toDataURL('image/jpeg', 0.82); ok({ url, b64: url.split(',')[1] });
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function readRaw(file) { return new Promise((ok, bad) => { const fr = new FileReader(); fr.onerror = () => bad(new Error('फ़ाइल पढ़ी नहीं जा सकी।')); fr.onload = () => ok({ url: fr.result, b64: String(fr.result).split(',')[1] }); fr.readAsDataURL(file); }); }

  /* ---------------- dialog ---------------- */
  let edCb = null;
  function openEd(html, cb) { const ed = $('#ed'); $('#edForm').innerHTML = html; edCb = cb; if (!ed.open) ed.showModal(); const f = $('#edForm').querySelector('input:not([type=hidden]),select,textarea'); if (f && matchMedia('(min-width:700px)').matches) f.focus(); }
  const closeEd = () => { const ed = $('#ed'); if (ed.open) ed.close(); };
  document.addEventListener('DOMContentLoaded', () => {
    const ed = $('#ed'); if (!ed) return;
    ed.addEventListener('click', e => { const b = e.target.closest('[data-x]'); if (b && edCb) edCb(b.dataset.x, b); });
    $('#edForm').addEventListener('submit', e => { e.preventDefault(); if (edCb) edCb('save'); });
  });
  const fv = n => { const el = $('#edForm').querySelector(`[name="${n}"]`); if (!el) return ''; return el.type === 'checkbox' ? el.checked : el.value.trim(); };
  function confirmBox(msg, yes, label) { openEd(`<h2 style="margin:0">पक्का?</h2><p style="margin:0">${esc(msg)}</p><div class="row"><button type="button" class="btn btn-line" data-x="no">रहने दें</button><button type="button" class="btn btn-red" data-x="yes">${label || 'हाँ, हटाएँ'}</button></div>`, a => { closeEd(); if (a === 'yes') yes(); }); }


  /* ---------------- sidebar shell (admin.html + manage.html) ---------------- */
  const SB = [
    ['manage', 'sum', 'डैशबोर्ड', 'M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zm10-18v6h8V3z'],
    ['manage', 'stu', 'छात्र', 'M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6'],
    ['manage', 'staff', 'शिक्षक / स्टाफ़', 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11l2 2 4-4'],
    ['manage', 'att', 'हाज़िरी', 'M5 4h14v17H5zM9 2v4M15 2v4M9 13l2 2 4-4'],
    ['manage', 'fee', 'फीस', 'M6 4h12M6 9h12M9 4c4 0 6 2 6 5s-2 5-6 5H7l7 7'],
    ['manage', 'exam', 'परीक्षा और परिणाम', 'M6 3h9l4 4v14H6zM9 12h7M9 16h5'],
    ['manage', 'cert', 'प्रमाण-पत्र / रिपोर्ट कार्ड', 'M12 15a6 6 0 100-12 6 6 0 000 12zM8.5 14L7 22l5-3 5 3-1.5-8'],
    ['manage', 'acc', 'हिसाब-किताब', 'M4 20V10M10 20V4M16 20v-7M22 20H2'],
    ['manage', 'rep', 'रिपोर्ट', 'M7 3h7l5 5v13H7zM10 13h6M10 17h6M10 9h2'],
    ['h', '', 'वेबसाइट'],
    ['admin', 'notices', 'सूचना', 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0'],
    ['admin', 'homework', 'गृहकार्य', 'M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v13c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0z'],
    ['admin', 'gallery', 'गैलरी', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4'],
    ['admin', 'teachers', 'शिक्षक (वेबसाइट)', 'M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6'],
    ['admin', 'toppers', 'होनहार', 'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z'],
    ['admin', 'events', 'कार्यक्रम', 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4'],
    ['admin', 'timetable', 'समय-सारणी', 'M12 7v5l3 2M12 22a10 10 0 110-20 10 10 0 010 20z'],
    ['admin', 'downloads', 'डाउनलोड', 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14'],
    ['admin', 'theme', 'रंग और सेक्शन', 'M12 3a9 9 0 100 18c1 0 2-1 2-2s-1-2 0-3 3 0 4-1 1-3 1-4a9 9 0 00-7-8zM7.5 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm4-3a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm4 3a1.5 1.5 0 100-3 1.5 1.5 0 000 3z'],
    ['admin', 'school', 'विद्यालय की जानकारी', 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6'],
    ['h', '', 'सेटिंग'],
    ['manage', 'set', 'सत्र और कक्षाएँ', 'M12 15a3 3 0 100-6 3 3 0 000 6zm7-3l2-1-2-4-2 1-2-1V5h-4v2l-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z'],
    ['admin', 'admins', 'लॉग-इन और पासवर्ड', 'M6 11h12v10H6zM8 11V7a4 4 0 018 0v4'],
    ['admin', 'github', 'GitHub', 'M12 2a10 10 0 00-3 19.5c.5 0 .7-.2.7-.5v-2c-3 .6-3.5-1.3-3.5-1.3-.5-1.2-1.2-1.5-1.2-1.5-1-.7.1-.7.1-.7 1 .1 1.6 1 1.6 1 .9 1.6 2.5 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.2-4.6-1.1-4.6-5a3.9 3.9 0 011-2.7 3.6 3.6 0 01.1-2.7s.8-.3 2.7 1a9.4 9.4 0 015 0c1.9-1.3 2.7-1 2.7-1a3.6 3.6 0 01.1 2.7 3.9 3.9 0 011 2.7c0 3.9-2.4 4.8-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0012 2z']
  ];
  function shell(page, me, school) {
    const here = location.pathname.split('/').pop() || 'index.html';
    const link = (pg, tab) => (pg + '.html' === here ? '' : pg + '.html') + '#' + tab;
    return `<div class="app"><aside class="side" id="side" aria-label="एडमिन मेनू">
      <div class="sb-brand"><img src="${esc(school.logo || 'images/logo.png')}" alt=""><div><b>एडमिन पैनल</b><small>${esc(school.nameEn || school.name || '')}</small></div></div>
      <div class="sb-user"><span class="av">${esc((me.name || '?').trim().charAt(0))}</span><div><b>${esc(me.name)}</b><small>${esc(me.role || 'एडमिन')}</small></div></div>
      <nav class="sb-nav">${SB.map(([pg, tab, l, d]) => pg === 'h' ? `<p class="sb-h">${l}</p>` : `<a href="${link(pg, tab)}" data-pg="${pg}" data-tab="${tab}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${l}</a>`).join('')}
      <a href="#" data-do="logout" class="sb-out"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>लॉग-आउट</a></nav>
      </aside><div class="sb-shade" id="sbShade"></div>
      <div class="main"><header class="mtop"><button class="sb-toggle" id="sbToggle" type="button" aria-label="मेनू खोलें"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><h1 id="pageTitle"></h1><a class="btn btn-line btn-sm" href="index.html" target="_blank" rel="noopener">वेबसाइट देखें ↗</a></header>
      ${DEMO() ? '<div class="demo-note">डेमो मोड: GitHub टोकन नहीं जुड़ा, इसलिए बदलाव सिर्फ़ इसी ब्राउज़र में सेव हो रहे हैं। असली इस्तेमाल के लिए "GitHub" में टोकन जोड़ें।</div>' : ''}
      <div id="bar"></div><div class="wrap view" id="view"></div></div></div>`;
  }
  function bindShell(onTab, onLogout) {
    const side = $('#side'), shade = $('#sbShade');
    const close = () => { side.classList.remove('open'); shade.classList.remove('open'); };
    $('#sbToggle').onclick = () => { side.classList.add('open'); shade.classList.add('open'); };
    shade.onclick = close;
    side.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; if (a.dataset.do === 'logout') { e.preventDefault(); onLogout(); return; } close(); });
    const go = () => { const t = location.hash.slice(1); onTab(t); };
    addEventListener('hashchange', go);
    return go;
  }
  function markShell(page, tab) {
    document.querySelectorAll('.sb-nav a[data-tab]').forEach(a => a.classList.toggle('on', a.dataset.pg === page && a.dataset.tab === tab));
    const a = document.querySelector(`.sb-nav a[data-pg="${page}"][data-tab="${tab}"]`); if (a) { $('#pageTitle').textContent = a.textContent; document.title = a.textContent + ' | एडमिन पैनल'; }
  }

  /* ---------------- print ---------------- */
  let printSeq = 0;
  function printHTML(html, title) {
    let box = $('#printArea'); if (!box) { box = document.createElement('div'); box.id = 'printArea'; document.body.appendChild(box); }
    const id = String(++printSeq);
    box.innerHTML = html; box.dataset.id = id; document.body.classList.add('printing');
    const done = () => { removeEventListener('afterprint', done); if (box.dataset.id !== id) return; document.body.classList.remove('printing'); box.innerHTML = ''; };
    addEventListener('afterprint', done);
    const t = document.title; if (title) document.title = title;
    setTimeout(() => { window.print(); document.title = t; setTimeout(() => { if (box.dataset.id === id && !matchMedia('print').matches) done(); }, 1500); }, 250);
  }
  function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(text instanceof Blob ? text : new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  /* ---------------- जाँच (validation): मोबाइल, आधार, ज़रूरी खाने ---------------- */
  const digits = v => String(v == null ? '' : v).replace(/[^\d०-९]/g, '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
  function normMob(v) { let d = digits(v); if (d.length === 12 && d.startsWith('91')) d = d.slice(2); else if (d.length === 11 && d.startsWith('0')) d = d.slice(1); return d; }
  const mobOk = v => /^[6-9]\d{9}$/.test(normMob(v));
  const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  function aadhaarOk(v) { const d = digits(v); if (!/^[2-9]\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false; let c = 0; d.split('').reverse().forEach((x, i) => { c = VD[c][VP[i % 8][+x]]; }); return c === 0; }
  const fmtAadhaar = v => digits(v).slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ');
  const emailOk = v => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(v || '').trim());
  function vMsg(inp, text, ok) {
    const lab = inp.closest('label') || inp.parentNode; let m = lab.querySelector('.vmsg');
    if (!text) { if (m) m.remove(); return; }
    if (!m) { m = document.createElement('span'); m.className = 'vmsg'; lab.appendChild(m); }
    m.textContent = text; m.className = 'vmsg ' + (ok ? 'ok' : 'bad');
  }
  function liveCheck(inp) {
    const t = inp.dataset.v, raw = inp.value; if (!t) return;
    inp.closest('label') && inp.closest('label').classList.remove('f-err');
    if (t === 'mob') {
      if (/^\s*\+91[\s-]?/.test(raw)) inp.value = digits(raw.replace(/^\s*\+91[\s-]?/, '')).slice(0, 10);
      else if (/[+\s-]/.test(raw) || raw.length > 10) { const n = normMob(raw); if (n.length <= 10) inp.value = n; } else if (/\D/.test(raw)) inp.value = digits(raw).slice(0, 10);
      const d = inp.value;
      if (!d) return vMsg(inp, '');
      if (!/^[6-9]/.test(d)) return vMsg(inp, 'मोबाइल नंबर 6, 7, 8 या 9 से शुरू होता है');
      if (d.length < 10) return vMsg(inp, `${d.length}/10 अंक — ${10 - d.length} और लिखें`);
      return vMsg(inp, '✓ सही नंबर', true);
    }
    if (t === 'aadhaar') {
      const pos = inp.selectionStart, before = raw.slice(0, pos).replace(/\D/g, '').length;
      inp.value = fmtAadhaar(raw); const d = digits(inp.value);
      try { let p = 0, n = 0; while (p < inp.value.length && n < before) { if (/\d/.test(inp.value[p])) n++; p++; } inp.setSelectionRange(p, p); } catch (e) {}
      if (!d) return vMsg(inp, '');
      if (d.length < 12) return vMsg(inp, `${d.length}/12 अंक`);
      return aadhaarOk(d) ? vMsg(inp, '✓ आधार नंबर सही लगता है', true) : vMsg(inp, '✗ यह आधार नंबर ग़लत है — एक-एक अंक दोबारा जाँचें');
    }
  }
  document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.v) liveCheck(e.target); else { const l = e.target.closest && e.target.closest('label.f-err'); if (l) { l.classList.remove('f-err'); const m = l.querySelector('.vmsg.bad'); if (m && !e.target.dataset.v) m.remove(); } } }, true);
  document.addEventListener('change', e => { const l = e.target.closest && e.target.closest('label.f-err'); if (l && !e.target.dataset.v) { l.classList.remove('f-err'); const m = l.querySelector('.vmsg.bad'); if (m) m.remove(); } }, true);
  /* checks = [[name, message-or-false], ...]; पहली ग़लती पर फ़ोकस, सारी ग़लतियाँ लाल दिखती हैं */
  function showErrs(form, checks, errEl) {
    form.querySelectorAll('label.f-err').forEach(l => l.classList.remove('f-err'));
    const bad = checks.filter(c => c[1]);
    bad.forEach(([n, msg]) => { const el = form.querySelector(`[name="${n}"]`); if (!el) return; const l = el.closest('label'); if (l) l.classList.add('f-err'); vMsg(el, msg); });
    if (errEl) errEl.textContent = bad.length ? (bad.length === 1 ? bad[0][1] : `${bad.length} खानों में सुधार चाहिए (लाल रंग में दिखाए गए हैं)।`) : '';
    if (bad.length) { const el = bad.map(b => form.querySelector(`[name="${b[0]}"]`)).filter(Boolean).sort((x, y) => x.compareDocumentPosition(y) & 4 ? -1 : 1)[0]; if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => el.focus({ preventScroll: true }), 300); } }
    return !bad.length;
  }
  const V = { digits, normMob, mobOk, aadhaarOk, fmtAadhaar, emailOk, showErrs, liveCheck };

  const csv = rows => '﻿' + rows.map(r => r.map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const wa = (mob, text) => { const d = String(mob || '').replace(/\D/g, ''); return 'https://wa.me/' + (d.length === 10 ? '91' + d : d.length >= 11 ? d : '') + '?text=' + encodeURIComponent(text); };

  return { sessGet, sessSet, sessDel, loadAdminList, V, isLiveDemo, clearDemoStore, toHindiNow, romanWordToHindi, hindiOptions, CROP, photoEditor, croppedFrom, VIDEO, videoDialog, DEMO, romanize, skel, nameMatch, shell, bindShell, markShell, $, esc, p2, ymd, td, MON, DAYS, fd, rs, uid, clone, K, ls, toast, sha256, hashFor, b64enc, b64dec, siteRepo, dataRepo, token, gh, commit, readSiteJSON, PS, pLoad, pChanged, pSave, pRetry, pReadRaw, pPutRaw, pDelRaw, readImage, readRaw, openEd, closeEd, fv, confirmBox, printHTML, download, csv, wa };
})();
