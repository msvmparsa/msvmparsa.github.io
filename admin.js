/* ==========================================================================
   admin.js — वेबसाइट का एडमिन पैनल
   वेबसाइट की हर चीज़ यहीं से बदलती है: रंग, लिखावट, सेक्शन का क्रम,
   सूचना, गृहकार्य, समय-सारणी, शिक्षक, होनहार, कार्यक्रम, डाउनलोड, गैलरी,
   नए सेक्शन, विद्यालय की जानकारी, एडमिन और GitHub।
   "प्रकाशित करें" दबाने पर सब एक साथ GitHub पर सेव होता है।

   सुरक्षा: पासवर्ड data/admins.json में छिपे (SHA-256) रूप में रहते हैं।
   असली सुरक्षा GitHub टोकन से है — टोकन सिर्फ़ एडमिन के अपने फ़ोन में रहता है।
   ========================================================================== */
'use strict';
(function () {
  const { V, $, esc, td, fd, uid, clone, K, ls, toast, hashFor, siteRepo, token, gh, commit, readSiteJSON, readImage, readRaw, openEd, closeEd, fv, confirmBox, DEMO } = M;
  const DEF_CLASSES = ['नर्सरी', 'एलकेजी', 'यूकेजी', 'कक्षा 1', 'कक्षा 2', 'कक्षा 3', 'कक्षा 4', 'कक्षा 5', 'कक्षा 6', 'कक्षा 7', 'कक्षा 8'];
  const SECTION_NAMES = { ticker: 'चलती सूचना पट्टी', stats: 'आँकड़े (छात्र, शिक्षक…)', about: 'परिचय + प्रधानाचार्य संदेश', facilities: 'विशेषताएँ', toppers: 'होनहार विद्यार्थी', teachers: 'शिक्षक', events: 'कार्यक्रम', homework: 'गृहकार्य', timetable: 'समय-सारणी', results: 'परीक्षा परिणाम', gallery: 'गैलरी', downloads: 'डाउनलोड', admission: 'प्रवेश फ़ॉर्म', contact: 'संपर्क' };
  const PRESETS = [['शाही नीला', '#1640a8', '#d32a1f', '#f7c21a'], ['केसरिया', '#b3261e', '#1f5f8b', '#f5c518'], ['हरा-भरा', '#1f6f43', '#c2410c', '#f2b632'], ['बैंगनी', '#4b2c83', '#d63a4a', '#f7c21a'], ['समुद्री', '#0f5e75', '#c2410c', '#ffd23f'], ['मैरून', '#7a1f2b', '#b45309', '#f2d16b']];
  const FONTS = [['poppins', 'Poppins (आधुनिक, फ़ोटो जैसी)'], ['baloo', 'Baloo 2 (गोल, बच्चों जैसी)'], ['tiro', 'Tiro (पारंपरिक)'], ['mukta', 'Mukta (सादी)']];

  let D = null, A = null, HW = null, RES = null, me = null, tab = 'notices', base = '', dropResults = [], extraFiles = [], afterPub = null;
  const pend = {}, removeSet = new Set();
  const snapshot = () => JSON.stringify({ D, A, HW });
  const dirty = () => snapshot() !== base || Object.keys(pend).length > 0 || removeSet.size > 0 || dropResults.length > 0 || extraFiles.length > 0;
  const saveDraft = () => { ls.set(K.draft, snapshot()); drawBar(); };
  const imgUrl = p => { if (pend[p] && pend[p].url) return pend[p].url; if (DEMO() && p) { const o = ls.get('msvm.demo.site:' + p); if (o) return (/\.pdf$/i.test(p) ? 'data:application/pdf;base64,' : 'data:image/jpeg;base64,') + o; } return p; };
  const classList = () => (D.school.classList && D.school.classList.length) ? D.school.classList : DEF_CLASSES;
  function dropFile(path) { if (!path) return; if (pend[path]) { delete pend[path]; return; } if (/^(images\/(gallery|teachers|notices|principal|toppers|downloads|custom|site)|files|videos)\//.test(path)) removeSet.add(path); }

  /* ---------------- login ---------------- */
  async function loadAdmins() { const r = await M.loadAdminList(); return r.list || { users: [] }; }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault(); $('#lerr').textContent = '';
    const u = $('#lu').value.trim().toLowerCase(), p = $('#lp').value;
    try {
      const adm = await loadAdmins(); const h = await hashFor(u, p);
      const user = (adm.users || []).find(x => x.u === u && x.h === h);
      if (!user) { $('#lerr').textContent = 'यूज़र नाम या पासवर्ड ग़लत है।'; return; }
      M.sessSet(u); location.href = 'manage.html#sum';
    } catch (err) { $('#lerr').textContent = 'लॉग-इन नहीं हो पाया। यह पेज https वाले लिंक से खोलें और इंटरनेट जाँचें।'; }
  });
  (async () => {
    const u = M.sessGet();
    if (!u) { try { const d = await readSiteJSON('data/site.json'); if (d && d.demo && DEMO()) $('#demoHint').innerHTML = 'डेमो देखने के लिए: यूज़र नाम <b>principal</b>, पासवर्ड <b>Saraswati@2026</b>'; } catch (e) {} return; }
    $('#app').classList.add('booting');
    const r = await M.loadAdminList(); const adm = r.list;
    const user = adm && (adm.users || []).find(x => x.u === u);
    if (user) return start(adm, user);
    if (adm && r.fresh) { M.sessDel(); $('#app').classList.remove('booting'); return; } // यह एडमिन हटा दिया गया
    $('#app').classList.remove('booting'); $('#app').innerHTML = `<section class="login"><h2 style="margin:0">इंटरनेट नहीं मिला</h2><p style="margin:0">आप लॉग-इन हैं, बस जानकारी लोड नहीं हो पाई। इंटरनेट चालू करके दोबारा कोशिश करें।</p><button class="btn btn-red" onclick="location.reload()">फिर से कोशिश करें</button></section>`;
  })();

  function normalize() {
    D.school = D.school || {}; D.theme = D.theme || {};
    ['notices', 'teachers', 'toppers', 'events', 'downloads', 'gallery', 'timetable', 'custom', 'facilities', 'stats', 'sections'].forEach(k => { if (!Array.isArray(D[k])) D[k] = []; });
    Object.keys(SECTION_NAMES).forEach(id => { if (!D.sections.some(s => s.id === id)) D.sections.push({ id, show: true, title: '' }); });
    if (!D.school.classList || !D.school.classList.length) D.school.classList = DEF_CLASSES.slice();
    HW = HW || { items: [] }; if (!Array.isArray(HW.items)) HW.items = [];
  }
  async function start(adm, user) {
    me = user; A = adm;
    try { D = await readSiteJSON('data/site.json'); } catch (e) { toast('site.json लोड नहीं हुई।'); }
    D = D || {};
    try { HW = await readSiteJSON('data/homework.json'); } catch (e) { HW = null; }
    try { RES = await readSiteJSON('data/results/index.json'); } catch (e) { RES = null; }
    normalize(); base = snapshot();
    const draft = ls.get(K.draft);
    drawShell();
    if (draft && draft !== base) offerDraft(draft);
  }
  function stripMissing(d) {
    const ok = p => !p || base.includes('"' + p + '"');
    d.gallery = (d.gallery || []).filter(g => ok(g.src) && (!g.video || ok(g.video)));
    ['teachers', 'toppers'].forEach(k => (d[k] || []).forEach(t => { if (!ok(t.photo)) delete t.photo; }));
    (d.notices || []).forEach(n => { if (!ok(n.file)) delete n.file; });
    d.downloads = (d.downloads || []).filter(x => ok(x.file));
    (d.custom || []).forEach(c => { if (!ok(c.img)) delete c.img; });
    ['principalPhoto', 'hero', 'aboutImg', 'logo'].forEach(k => { if (d.school && !ok(d.school[k])) d.school[k] = ''; });
    return d;
  }
  function offerDraft(draft) {
    openEd(`<h2 style="margin:0">अधूरे बदलाव मिले</h2><p style="margin:0">पिछली बार के कुछ बदलाव प्रकाशित नहीं हुए थे। क्या उन्हें वापस लाएँ? (नई फ़ोटो दोबारा जोड़नी होंगी।)</p><div class="row"><button type="button" class="btn btn-line" data-x="no">हटाएँ</button><button type="button" class="btn btn-blue" data-x="yes">वापस लाएँ</button></div>`,
      a => { if (a === 'yes') { try { const j = JSON.parse(draft); D = stripMissing(j.D); A = j.A; HW = j.HW || HW; normalize(); } catch (e) {} } else ls.del(K.draft); closeEd(); draw(); });
  }

  /* ---------------- shell ---------------- */
  const TABS = ['notices', 'homework', 'school', 'theme', 'timetable', 'teachers', 'toppers', 'events', 'gallery', 'downloads', 'admins', 'github'];
  function drawShell() {
    $('#app').className = ''; $('#app').innerHTML = M.shell('admin', me, D.school);
    $('#bar').innerHTML = `<div class="pub"><div class="wrap"><p id="barTx"></p><button class="btn btn-yel" id="pubBtn">${DEMO() ? 'सेव करें (डेमो)' : 'वेबसाइट पर प्रकाशित करें'}</button></div></div>`;
    $('#pubBtn').onclick = publish;
    const go = M.bindShell(t => { if (!TABS.includes(t)) t = 'notices'; tab = t; draw(); scrollTo(0, 0); }, () => { const out = () => { M.sessDel(); location.href = 'admin.html'; }; if (dirty()) confirmBox('कुछ बदलाव प्रकाशित नहीं हुए। नई फ़ोटो हट जाएँगी, बाकी बदलाव इसी फ़ोन में रहेंगे।', out, 'फिर भी लॉग-आउट'); else out(); });
    go();
  }
  function drawBar() {
    const d = dirty();
    $('#barTx').innerHTML = `<span class="dot ${d ? 'warn' : ''}"></span>${d ? 'कुछ बदलाव अभी वेबसाइट पर नहीं गए — पीला बटन दबाएँ' : 'सब बदलाव वेबसाइट पर हैं'}`;
    $('#pubBtn').disabled = !d; $('#pubBtn').style.opacity = d ? 1 : .55;
  }
  function draw() {
    M.markShell('admin', tab);
    const v = LISTS[tab] ? vList(tab) : ({ school: vSchool, theme: vTheme, timetable: vTimetable, gallery: vGallery, admins: vAdmins, github: vGithub })[tab]();
    $('#view').innerHTML = v; drawBar();
  }
  addEventListener('beforeunload', e => { if (D && (Object.keys(pend).length || removeSet.size)) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------------- generic list editor ---------------- */
  const LISTS = {
    notices: { title: 'सूचना पट्ट', add: 'नई सूचना', help: 'छुट्टी, परीक्षा, प्रवेश या रिज़ल्ट की सूचना। ज़रूरी सूचना सबसे ऊपर दिखती है, और नई सूचनाएँ ऊपर की चलती पट्टी में भी दिखती हैं।', arr: () => D.notices, sort: (a, b) => String(b.date).localeCompare(String(a.date)),
      fields: [['title', 'शीर्षक *', 'text', 'जैसे: शीतकालीन अवकाश'], ['text', 'विवरण', 'textarea'], ['date', 'तारीख', 'date'], ['important', 'ज़रूरी सूचना (सबसे ऊपर)', 'check'], ['file', 'फ़ोटो या PDF (रिज़ल्ट, सर्कुलर)', 'file', 'notices']],
      line: n => `<small>${fd(n.date)} ${n.important ? '<span class="tag red">ज़रूरी</span>' : ''} ${n.file ? '<span class="tag">संलग्न</span>' : ''}</small><b>${esc(n.title)}</b><small>${esc(n.text)}</small>` },
    homework: { title: 'गृहकार्य', add: 'नया गृहकार्य', help: 'वेबसाइट पर अभिभावक अपनी कक्षा चुनकर पिछले 7 दिन का गृहकार्य देख सकते हैं। 30 दिन से पुराना गृहकार्य प्रकाशित करते समय अपने-आप हट जाता है।', arr: () => HW.items, sort: (a, b) => String(b.date).localeCompare(String(a.date)) || String(a.cls).localeCompare(String(b.cls)),
      fields: [['cls', 'कक्षा *', 'class'], ['subject', 'विषय *', 'text', 'जैसे: गणित'], ['text', 'गृहकार्य *', 'textarea', 'जैसे: पाठ 4 के प्रश्न 1 से 5 लिखें'], ['date', 'तारीख', 'date']],
      line: h => `<small>${fd(h.date)} · <span class="tag">${esc(h.cls)}</span></small><b>${esc(h.subject)}</b><small>${esc(h.text)}</small>` },
    teachers: { title: 'शिक्षक', add: 'नया शिक्षक', help: 'फ़ोटो चौकोर कटकर गोल दिखेगी। चेहरा बीच में हो तो अच्छा लगेगा।', arr: () => D.teachers, order: true,
      fields: [['name', 'नाम *', 'text'], ['subject', 'विषय / पद', 'text', 'जैसे: गणित, कक्षा अध्यापक'], ['qual', 'योग्यता', 'text', 'जैसे: B.Sc., B.Ed.'], ['photo', 'फ़ोटो', 'photo', 'teachers']],
      line: t => `<b>${esc(t.name)}</b><small>${esc([t.subject, t.qual].filter(Boolean).join(' · '))}</small>`, thumb: t => t.photo || 'images/icons/avatar.svg' },
    toppers: { title: 'होनहार विद्यार्थी', add: 'नया होनहार', help: 'बोर्ड या वार्षिक परीक्षा के टॉपर, खेल या प्रतियोगिता में इनाम पाने वाले बच्चे। पहले तीन पर पदक का निशान दिखता है।', arr: () => D.toppers, order: true,
      fields: [['name', 'नाम *', 'text'], ['cls', 'कक्षा', 'text', 'जैसे: कक्षा 8'], ['pct', 'अंक / उपलब्धि', 'text', 'जैसे: 96% या प्रथम स्थान'], ['year', 'वर्ष', 'text', 'जैसे: 2026'], ['note', 'विवरण', 'text', 'जैसे: ज़िला स्तर दौड़ में प्रथम'], ['photo', 'फ़ोटो', 'photo', 'toppers']],
      line: t => `<b>${esc(t.name)}</b><small>${esc([t.cls, t.pct, t.year].filter(Boolean).join(' · '))}</small>`, thumb: t => t.photo || 'images/icons/avatar.svg' },
    events: { title: 'कार्यक्रम', add: 'नया कार्यक्रम', help: 'वार्षिक उत्सव, खेल दिवस, अभिभावक बैठक, 15 अगस्त आदि। आने वाले कार्यक्रम पहले दिखते हैं।', arr: () => D.events, sort: (a, b) => String(b.date).localeCompare(String(a.date)),
      fields: [['title', 'कार्यक्रम का नाम *', 'text'], ['date', 'तारीख *', 'date'], ['text', 'विवरण', 'textarea']],
      line: e => `<small>${fd(e.date)}${e.date < td() ? ' · हो चुका' : ''}</small><b>${esc(e.title)}</b><small>${esc(e.text)}</small>` },
    downloads: { title: 'डाउनलोड', add: 'नई फ़ाइल', help: 'प्रवेश फ़ॉर्म, फीस का विवरण, छुट्टियों की सूची, सिलेबस आदि (PDF या फ़ोटो)।', arr: () => D.downloads, order: true,
      fields: [['title', 'नाम *', 'text', 'जैसे: प्रवेश फ़ॉर्म 2027'], ['file', 'फ़ाइल (PDF या फ़ोटो) *', 'file', 'downloads']],
      line: d => `<b>${esc(d.title)}</b><small>${esc((d.file || '').split('/').pop())}</small>` }
  };
  const lq = {};
  function vList(key) {
    const L = LISTS[key]; const arr = L.arr(); const q = lq[key] || '';
    let view = L.sort ? arr.map((x, i) => [x, i]).sort((a, b) => L.sort(a[0], b[0])) : arr.map((x, i) => [x, i]);
    if (q) view = view.filter(([x]) => M.nameMatch(q, Object.values(x).filter(v => typeof v === 'string' && !/^(images|files|videos)\//.test(v))));
    return `<section class="card"><div class="cardhead"><h2 style="margin:0">${L.title}</h2><button class="btn btn-red" data-do="ladd" data-l="${key}">+ ${L.add}</button></div><p class="help">${L.help}</p>
      ${arr.length > 3 ? `<label class="lsearch">खोजें (हिंदी या English)<input type="search" id="lq" data-l="${key}" data-no-hi value="${esc(q)}" placeholder="जैसे: छुट्टी / chhutti"></label>` : ''}
      <div class="list">${view.length ? view.map(([x, i]) => `<div class="item">${L.thumb ? `<img src="${esc(imgUrl(L.thumb(x)))}" alt="">` : ''}<div class="tx">${L.line(x)}</div><div class="act">${L.order ? `<button class="btn btn-line btn-sm" data-do="lmove" data-l="${key}" data-i="${i}" data-d="-1" aria-label="ऊपर">↑</button><button class="btn btn-line btn-sm" data-do="lmove" data-l="${key}" data-i="${i}" data-d="1" aria-label="नीचे">↓</button>` : ''}<button class="btn btn-line btn-sm" data-do="ledit" data-l="${key}" data-i="${i}">बदलें</button><button class="btn btn-x btn-sm" data-do="ldel" data-l="${key}" data-i="${i}">हटाएँ</button></div></div>`).join('') : (q ? '<p class="empty">खोज से कुछ नहीं मिला।</p>' : '<p class="empty">अभी कुछ नहीं जोड़ा गया। जब तक कुछ नहीं जुड़ता, वेबसाइट पर यह भाग नहीं दिखेगा।</p>')}</div></section>`;
  }
  function listForm(key, i) {
    const L = LISTS[key]; const isNew = i == null; const arr = L.arr();
    const x = isNew ? { date: td() } : arr[i];
    if (isNew && key === 'homework' && listForm.lastCls) x.cls = listForm.lastCls;
    const field = ([k, l, type, ph]) => {
      if (type === 'textarea') return `<label>${l}<textarea name="${k}" rows="4" ${ph ? `placeholder="${esc(ph)}"` : ''}>${esc(x[k])}</textarea></label>`;
      if (type === 'check') return `<label class="chk"><input type="checkbox" name="${k}" ${x[k] ? 'checked' : ''}> ${l}</label>`;
      if (type === 'date') return `<label>${l}<input type="date" name="${k}" value="${esc(x[k] || td())}"></label>`;
      if (type === 'class') return `<label>${l}<select name="${k}">${classList().map(c => `<option ${c === x[k] ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`;
      if (type === 'photo') return `${x[k] ? `<img class="preview round cp-prev" data-for="${k}" src="${esc(imgUrl(x[k]))}" alt="">` : ''}<div class="phrow"><label>${l}<input type="file" name="${k}" accept="image/*" data-crop="round"></label>${x[k] ? `<button type="button" class="btn btn-line btn-sm" data-recrop="${k}" data-src="${esc(imgUrl(x[k]))}">फ़ोटो सेट करें</button>` : ''}</div>${x[k] ? `<label class="chk"><input type="checkbox" name="rm_${k}"> पुरानी फ़ोटो हटाएँ</label>` : ''}`;
      if (type === 'file') return `<label>${l}${x[k] ? ' — अभी: ' + esc(x[k].split('/').pop()) : ''}<input type="file" name="${k}" accept="image/*,application/pdf"></label>${x[k] && !/\*/.test(l) ? `<label class="chk"><input type="checkbox" name="rm_${k}"> पुरानी ${type === 'photo' ? 'फ़ोटो' : 'फ़ाइल'} हटाएँ</label>` : ''}`;
      return `<label>${l}<input name="${k}" value="${esc(x[k])}" ${ph ? `placeholder="${esc(ph)}"` : ''}></label>`;
    };
    openEd(`<h2 style="margin:0">${isNew ? L.add : L.title + ' — बदलें'}</h2>${L.fields.map(field).join('')}<p class="err" id="edErr"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      async a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const out = Object.assign({}, x, { id: x.id || uid() });
        for (const [k, l, type, dir] of L.fields) {
          if (type === 'photo' || type === 'file') {
            const inp = $('#edForm').querySelector(`[name="${k}"]`); const f = inp.files[0]; const cr = inp._crop;
            if (fv('rm_' + k) || f || cr) { dropFile(x[k]); delete out[k]; }
            if (f || cr) {
              try {
                if (f && f.type === 'application/pdf') { if (f.size > 8e6) throw new Error('PDF 8 MB से छोटी होनी चाहिए।'); const r = await readRaw(f); const p = 'files/' + dir + '-' + uid() + '.pdf'; pend[p] = r; out[k] = p; }
                else { const r = type === 'photo' ? await M.croppedFrom(inp) : await readImage(f, 1600); const p = 'images/' + dir + '/' + uid() + '.jpg'; pend[p] = r; out[k] = p; }
              } catch (err) { $('#edErr').textContent = err.message; return; }
            }
            if (/\*/.test(l) && !out[k]) { $('#edErr').textContent = l.replace(' *', '') + ' चुनें।'; return; }
          } else if (type === 'check') out[k] = !!fv(k);
          else { out[k] = fv(k); if (/\*/.test(l) && !out[k]) { $('#edErr').textContent = l.replace(' *', '') + ' भरें।'; return; } }
        }
        if (key === 'homework') listForm.lastCls = out.cls;
        if (isNew) arr.push(out); else arr[i] = out;
        closeEd(); saveDraft(); draw(); toast('सेव हुआ। वेबसाइट पर लाने के लिए "प्रकाशित करें" दबाएँ।');
      });
  }

  /* ---------------- school ---------------- */
  function vSchool() {
    const S = D.school; const f = (k, l, ph, type) => `<label>${l}<input name="${k}" value="${esc(S[k])}" ${ph ? `placeholder="${esc(ph)}"` : ''} ${type === 'tel' ? 'inputmode="tel" data-v="mob" maxlength="14"' : type ? `type="${type}"` : ''}></label>`;
    const img = (k, l, kind) => `<div>${S[k] ? `<img class="preview cp-prev ${M.CROP[kind][1] ? 'round' : 'wide'}" data-for="${k}" src="${esc(imgUrl(S[k]))}" alt="">` : ''}<div class="phrow"><label>${l}<input type="file" name="${k}" accept="image/*" data-crop="${kind}"></label>${S[k] ? `<button type="button" class="btn btn-line btn-sm" data-recrop="${k}" data-src="${esc(imgUrl(S[k]))}">फ़ोटो सेट करें</button>` : ''}</div></div>`;
    return `<form class="card" id="schoolForm"><h2>विद्यालय की जानकारी</h2>
      <div class="grid2">${f('name', 'विद्यालय का नाम (हिंदी)')}${f('nameEn', 'School name (English)', 'Ma Sarswati Vidya Mandir')}${f('place', 'स्थान (हिंदी)')}${f('placeEn', 'Place (English)', 'Parsa Sarua Chowk')}${f('tagline', 'टैगलाइन (हिंदी)', 'बेहतर कल के लिए शिक्षा')}${f('taglineEn', 'Tagline (English)', 'Education for a Better Tomorrow')}${f('classes', 'कक्षाएँ (वेबसाइट पर)', 'जैसे: नर्सरी से कक्षा 8 तक')}${f('established', 'स्थापना वर्ष', 'जैसे: 2010')}${f('timing', 'विद्यालय का समय', 'जैसे: सुबह 8 से दोपहर 2 बजे')}</div>
      <label style="margin-top:12px">विद्यालय का परिचय<textarea name="about" rows="5">${esc(S.about)}</textarea></label>
      <h3 style="margin-top:22px">लोगो और फ़ोटो</h3>
      <div class="grid2">${img('logo', 'लोगो (गोल दिखेगा)', 'logo')}${img('hero', 'मुख्य फ़ोटो (विद्यालय भवन / बच्चे — चौड़ी फ़ोटो)', 'hero')}${img('aboutImg', '"विद्यालय के बारे में" की फ़ोटो', 'about')}</div>
      <h3 style="margin-top:22px">संपर्क</h3>
      <div class="grid2">${f('phone', 'फ़ोन नंबर', '10 अंकों का नंबर', 'tel')}${f('whatsapp', 'WhatsApp नंबर', 'खाली छोड़ें तो फ़ोन नंबर ही लगेगा', 'tel')}${f('email', 'ईमेल', '', 'email')}${f('address', 'पता')}${f('facebook', 'Facebook पेज लिंक', 'https://facebook.com/...')}${f('youtube', 'YouTube चैनल लिंक', 'https://youtube.com/...')}${f('instagram', 'Instagram लिंक', 'https://instagram.com/...')}</div>
      <label style="margin-top:12px">Google Maps लिंक (चाहें तो)<input name="mapUrl" value="${esc(S.mapUrl)}" placeholder="https://maps.app.goo.gl/..."></label>
      <h3 style="margin-top:22px">प्रधानाचार्य</h3>
      <div class="grid2">${f('principal', 'प्रधानाचार्य का नाम')}${img('principalPhoto', 'फ़ोटो', 'round')}</div>
      <label style="margin-top:12px">प्रधानाचार्य का संदेश<textarea name="principalMsg" rows="4">${esc(S.principalMsg)}</textarea></label>
      <h3 style="margin-top:22px">प्रवेश</h3>
      <label class="chk"><input type="checkbox" name="admissionOpen" ${S.admissionOpen ? 'checked' : ''}> "प्रवेश चालू है" दिखाएँ</label>
      <label style="margin-top:8px">प्रवेश की जानकारी<textarea name="admissionText" rows="3">${esc(S.admissionText)}</textarea></label>
      <h3 style="margin-top:22px">कक्षाओं की सूची (गृहकार्य और समय-सारणी के लिए)</h3>
      <label>कॉमा से अलग करें<textarea name="classList" rows="2">${esc(classList().join(', '))}</textarea></label>
      <label style="margin-top:12px">फ़ुटर में लिखा वाक्य<input name="footerText" value="${esc(S.footerText)}"></label>
      <p class="err" id="sErr"></p>
      <button class="btn btn-blue" style="margin-top:14px">सेव करें</button></form>`;
  }

  /* ---------------- theme + sections ---------------- */
  function vTheme() {
    const T = D.theme;
    return `<form class="card" id="themeForm"><h2>रंग और लिखावट</h2><p class="help">एक रंग-योजना चुनें या अपने रंग लगाएँ। एडमिन पैनल में तुरंत दिखेगा; वेबसाइट पर "प्रकाशित करें" के बाद।</p>
      <div class="presets">${PRESETS.map(([n, p, a, a2], i) => `<button type="button" class="preset" data-do="preset" data-i="${i}"><span style="background:${p}"></span><span style="background:${a}"></span><span style="background:${a2}"></span>${n}</button>`).join('')}</div>
      <div class="grid2" style="margin-top:14px"><label>मुख्य रंग<input type="color" name="primary" value="${esc(T.primary || '#1b3a93')}"></label><label>दूसरा रंग (बटन)<input type="color" name="accent" value="${esc(T.accent || '#d32a1f')}"></label><label>चमकीला रंग<input type="color" name="accent2" value="${esc(T.accent2 || '#f7c21a')}"></label>
      <label>शीर्षक की लिखावट<select name="font">${FONTS.map(([k, l]) => `<option value="${k}" ${T.font === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <button class="btn btn-blue" style="margin-top:14px">रंग सेव करें</button></form>
      <section class="card"><div class="cardhead"><h2 style="margin:0">वेबसाइट के सेक्शन</h2><button class="btn btn-red" data-do="addCustom">+ नया सेक्शन</button></div>
      <p class="help">↑ ↓ से क्रम बदलें, "छिपाएँ / दिखाएँ" से सेक्शन हटाएँ या वापस लाएँ, "बदलें" से शीर्षक और लिखावट बदलें। जिस सेक्शन में कुछ नहीं भरा, वह अपने-आप छिप जाता है।</p>
      <div class="list">${D.sections.map((s, i) => { const c = D.custom.find(x => x.id === s.id); const name = SECTION_NAMES[s.id] || (c ? 'नया सेक्शन' : s.id); return `<div class="item ${s.show === false ? 'off' : ''}"><div class="tx"><b>${esc(s.title || c && c.title || name)}</b><small>${esc(name)}${s.show === false ? ' · छिपा हुआ' : ''}</small></div><div class="act"><button class="btn btn-line btn-sm" data-do="smove" data-i="${i}" data-d="-1" aria-label="ऊपर">↑</button><button class="btn btn-line btn-sm" data-do="smove" data-i="${i}" data-d="1" aria-label="नीचे">↓</button><button class="btn btn-line btn-sm" data-do="sshow" data-i="${i}">${s.show === false ? 'दिखाएँ' : 'छिपाएँ'}</button><button class="btn btn-line btn-sm" data-do="sedit" data-i="${i}">बदलें</button>${c ? `<button class="btn btn-x btn-sm" data-do="sdel" data-i="${i}">हटाएँ</button>` : ''}</div></div>`; }).join('')}</div></section>
      <form class="card" id="statsForm"><h2>आँकड़े</h2><p class="help">बैनर के नीचे बड़े अंकों में दिखते हैं, जैसे "350+ छात्र", "15 शिक्षक", "12 वर्ष"। खाली छोड़ें तो यह पट्टी नहीं दिखेगी।</p>
      <div class="grid2">${[0, 1, 2, 3].map(i => `<div><label>अंक ${i + 1}<input name="sn${i}" value="${esc((D.stats[i] || {}).n)}" placeholder="जैसे: 350+"></label><label>किसका<input name="sl${i}" value="${esc((D.stats[i] || {}).l)}" placeholder="जैसे: छात्र"></label></div>`).join('')}</div>
      <h2 style="margin-top:22px">विशेषताएँ</h2><p class="help">"हमारी विशेषताएँ" के बॉक्स (6 तक)।</p>
      <div class="grid2">${[0, 1, 2, 3, 4, 5].map(i => `<div><label>शीर्षक ${i + 1}<input name="ft${i}" value="${esc((D.facilities[i] || {}).title)}"></label><label>विवरण<input name="fx${i}" value="${esc((D.facilities[i] || {}).text)}"></label></div>`).join('')}</div>
      <button class="btn btn-blue" style="margin-top:14px">सेव करें</button></form>`;
  }
  function sectionForm(i) {
    const s = D.sections[i]; const c = D.custom.find(x => x.id === s.id);
    openEd(`<h2 style="margin:0">${esc(SECTION_NAMES[s.id] || 'नया सेक्शन')}</h2>
      <label>शीर्षक<input name="title" value="${esc(c ? c.title : s.title)}"></label>
      <label>ऊपर का छोटा शब्द<input name="kicker" value="${esc(s.kicker)}" placeholder="जैसे: हमारे बारे में"></label>
      <label>मेनू में नाम (छोटा)<input name="navTitle" value="${esc(s.navTitle)}" placeholder="खाली = शीर्षक"></label>
      ${s.id === 'ticker' || s.id === 'stats' ? '' : `<label>परिचय पंक्ति<textarea name="intro" rows="2">${esc(s.intro)}</textarea></label>`}
      ${c ? `<label>लिखावट<textarea name="text" rows="6">${esc(c.text)}</textarea></label>${c.img ? `<img class="preview wide cp-prev" data-for="img" src="${esc(imgUrl(c.img))}" alt="">` : ''}<div class="phrow"><label>फ़ोटो (चाहें तो)<input type="file" name="img" accept="image/*" data-crop="custom"></label>${c.img ? `<button type="button" class="btn btn-line btn-sm" data-recrop="img" data-src="${esc(imgUrl(c.img))}">फ़ोटो सेट करें</button>` : ''}</div>${c.img ? '<label class="chk"><input type="checkbox" name="rmimg"> फ़ोटो हटाएँ</label>' : ''}` : ''}
      <p class="err" id="edErr"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      async a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        s.kicker = fv('kicker'); s.navTitle = fv('navTitle'); if (s.id !== 'ticker' && s.id !== 'stats') s.intro = fv('intro');
        if (c) {
          c.title = fv('title'); c.text = fv('text'); s.title = c.title;
          const inp = $('#edForm [name=img]'); const f = inp.files[0];
          if (fv('rmimg') || f || inp._crop) { dropFile(c.img); delete c.img; }
          if (f || inp._crop) { try { const r = await M.croppedFrom(inp); const p = 'images/custom/' + uid() + '.jpg'; pend[p] = r; c.img = p; } catch (err) { $('#edErr').textContent = err.message; return; } }
        } else s.title = fv('title');
        closeEd(); saveDraft(); draw();
      });
  }

  /* ---------------- timetable ---------------- */
  let ttCls = null;
  function vTimetable() {
    if (!ttCls || !classList().includes(ttCls)) ttCls = classList()[0];
    let t = D.timetable.find(x => x.cls === ttCls);
    const rows = t ? t.rows : [];
    return `<form class="card" id="ttForm"><h2>समय-सारणी</h2><p class="help">कक्षा चुनें और हर घंटी का समय, विषय और शिक्षक भरें। जिस कक्षा की सारणी खाली है, वह वेबसाइट पर नहीं दिखेगी।</p>
      <label style="max-width:300px">कक्षा<select id="ttCls">${classList().map(c => `<option ${c === ttCls ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      <div class="scroll" style="margin-top:12px"><table class="tbl"><thead><tr><th>घंटी</th><th>समय</th><th>विषय</th><th>शिक्षक</th><th></th></tr></thead><tbody id="ttRows">${(rows.length ? rows : [{}, {}, {}, {}, {}, {}]).map((r, k) => ttRow(r, k)).join('')}</tbody></table></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px"><button type="button" class="btn btn-line" data-do="ttAdd">+ घंटी जोड़ें</button><button type="button" class="btn btn-line" data-do="ttCopy">दूसरी कक्षा से कॉपी</button><button class="btn btn-blue">सेव करें</button></div></form>`;
  }
  const ttRow = (r, k) => `<tr><td>${k + 1}</td><td><input name="t" value="${esc(r.t)}" placeholder="8:00–8:40" style="min-width:110px"></td><td><input name="s" value="${esc(r.s)}" placeholder="जैसे: हिंदी" style="min-width:120px"></td><td><input name="tc" value="${esc(r.tc)}" style="min-width:120px"></td><td><button type="button" class="btn btn-x btn-sm" data-do="ttDel" aria-label="घंटी हटाएँ">×</button></td></tr>`;
  function ttRead() { return [...document.querySelectorAll('#ttRows tr')].map(tr => ({ t: tr.querySelector('[name=t]').value.trim(), s: tr.querySelector('[name=s]').value.trim(), tc: tr.querySelector('[name=tc]').value.trim() })).filter(r => r.t || r.s || r.tc); }
  function ttRenumber() { document.querySelectorAll('#ttRows tr').forEach((tr, k) => tr.cells[0].textContent = k + 1); }

  /* ---------------- gallery ---------------- */
  function vGallery() {
    return `<section class="card"><h2>गैलरी</h2><p class="help">एक साथ कई फ़ोटो चुन सकते हैं; हर फ़ोटो को ज़ूम और खिसकाकर सेट करें। वीडियो भी जोड़ सकते हैं (${M.VIDEO.maxSec} सेकंड, ${M.VIDEO.maxMB} MB तक — बड़ा वीडियो अपने-आप छोटा हो जाता है)।</p>
      <form id="galForm" class="grid2" style="align-items:end"><label>फ़ोटो चुनें<input type="file" id="galFiles" name="galFiles" accept="image/*" multiple required data-crop="gallery"></label><label>कैप्शन (सभी चुनी फ़ोटो पर)<input id="galCap" placeholder="जैसे: वार्षिक उत्सव 2026"></label><button class="btn btn-red">फ़ोटो जोड़ें</button></form>
      <div class="btnrow"><label class="btn btn-blue" style="cursor:pointer">वीडियो जोड़ें<input type="file" id="vidFile" accept="video/*" hidden></label><span class="help">फ़ोन से बना वीडियो सीधे चुनें।</span></div>
      <p class="help" id="galSt"></p>
      <div class="thumbs">${D.gallery.length ? D.gallery.map((g, i) => `<figure>${g.video ? `<span class="vbadge">▶ वीडियो${g.dur ? ' · ' + g.dur + ' सेकंड' : ''}</span>` : ''}<img src="${esc(imgUrl(g.src))}" alt="" loading="lazy"><figcaption>${esc(g.caption) || '<span class="empty">बिना कैप्शन</span>'}</figcaption><div class="act"><button class="btn btn-line btn-sm" data-do="gmove" data-i="${i}" data-d="-1" aria-label="पहले">←</button><button class="btn btn-line btn-sm" data-do="gmove" data-i="${i}" data-d="1" aria-label="बाद में">→</button>${g.video ? '' : `<button class="btn btn-line btn-sm" data-do="gset" data-i="${i}">सेट करें</button>`}<button class="btn btn-line btn-sm" data-do="gcap" data-i="${i}">कैप्शन</button><button class="btn btn-x btn-sm" data-do="gdel" data-i="${i}">हटाएँ</button></div></figure>`).join('') : '<p class="empty">अभी गैलरी में कोई फ़ोटो नहीं है।</p>'}</div></section>`;
  }

  /* ---------------- admins ---------------- */
  function vAdmins() {
    return `<section class="card"><h2>एडमिन</h2><p class="help">सिर्फ़ ये शिक्षक / स्टाफ़ लॉग-इन कर सकते हैं (छात्रों का कोई लॉग-इन नहीं है)। बदलाव के बाद "प्रकाशित करें" दबाएँ। हर एडमिन को अपने फ़ोन में GitHub टोकन भी डालना होगा।</p>
      <div class="list">${A.users.map((u, i) => `<div class="item"><div class="tx"><b>${esc(u.name)}</b><small>${esc(u.role || 'एडमिन')} · यूज़र नाम: ${esc(u.u)}${u.u === me.u ? ' (आप)' : ''}</small></div><div class="act"><button class="btn btn-line btn-sm" data-do="pwAdmin" data-i="${i}">पासवर्ड बदलें</button>${A.users.length > 1 && u.u !== me.u ? `<button class="btn btn-x btn-sm" data-do="delAdmin" data-i="${i}">हटाएँ</button>` : ''}</div></div>`).join('')}</div>
      <button class="btn btn-red" data-do="addAdmin" style="margin-top:14px">+ नया एडमिन</button></section>`;
  }
  function adminForm(i) {
    const isNew = i == null; const u = isNew ? { u: '', name: '' } : A.users[i];
    openEd(`<h2 style="margin:0">${isNew ? 'नया एडमिन' : 'पासवर्ड बदलें — ' + esc(u.name)}</h2>
      ${isNew ? `<label>पूरा नाम *<input name="name" required></label><label>पद<select name="role"><option>शिक्षक</option><option>प्रधानाचार्य</option><option>क्लर्क / कार्यालय</option></select></label><label>यूज़र नाम * (अंग्रेज़ी छोटे अक्षर, जैसे ramesh)<input name="u" required autocapitalize="none"></label>` : ''}
      <label>नया पासवर्ड * (कम से कम 8 अक्षर)<input name="p1" type="password" required minlength="8" autocomplete="new-password"></label>
      <label>पासवर्ड दोबारा<input name="p2" type="password" required autocomplete="new-password"></label>
      <p class="err" id="edErr"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      async a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const p1 = $('#edForm [name=p1]').value, p2 = $('#edForm [name=p2]').value;
        if (p1.length < 8) { $('#edErr').textContent = 'पासवर्ड कम से कम 8 अक्षर का हो।'; return; }
        if (p1 !== p2) { $('#edErr').textContent = 'दोनों पासवर्ड एक जैसे नहीं हैं।'; return; }
        if (isNew) {
          const name = fv('name'), un = fv('u').toLowerCase();
          if (!name || !/^[a-z0-9._-]{3,20}$/.test(un)) { $('#edErr').textContent = 'नाम और सही यूज़र नाम (3–20 अंग्रेज़ी अक्षर) लिखें।'; return; }
          if (A.users.some(x => x.u === un)) { $('#edErr').textContent = 'यह यूज़र नाम पहले से है।'; return; }
          A.users.push({ u: un, name, role: fv('role'), h: await hashFor(un, p1) });
        } else A.users[i] = Object.assign({}, u, { h: await hashFor(u.u, p1) });
        closeEd(); saveDraft(); draw(); toast('सेव हुआ। लागू करने के लिए "प्रकाशित करें" दबाएँ।');
      });
  }

  /* ---------------- github ---------------- */
  function vGithub() {
    const R = siteRepo(); const t = token();
    const demoLeft = D.demo || D.gallery.some(g => /\/demo-/.test(g.src || '')) || (RES && (RES.exams || []).some(x => /^demo-/.test(x.id)));
    return `${demoLeft ? `<section class="card" style="border:2px solid var(--a2)"><h2>वेबसाइट में अभी डेमो (नमूना) जानकारी है</h2><p style="margin-top:0">असली इस्तेमाल से पहले नमूना सूचनाएँ, शिक्षक, होनहार, कार्यक्रम, गृहकार्य, <b>गैलरी की नमूना फ़ोटो/वीडियो</b> और <b>नमूना परीक्षा परिणाम</b> हटा दें। विद्यालय का नाम, लोगो, मुख्य फ़ोटो और रंग बने रहेंगे।</p><button class="btn btn-red" data-do="clearDemo">डेमो जानकारी हटाएँ</button></section>` : ''}${DEMO() ? '<section class="card"><h2>अभी डेमो मोड है</h2><p style="margin:0">टोकन जुड़ते ही पैनल असली GitHub से जुड़ जाएगा। डेमो में किए गए बदलाव सिर्फ़ इसी ब्राउज़र में थे।</p></section>' : ''}<section class="card" style="border:2px dashed var(--p)"><h2>जाँच (टेस्ट) के लिए डेटा</h2><p style="margin-top:0">एक बटन से पूरी वेबसाइट और छात्र प्रबंधन में नमूना डेटा भरकर देखें, फिर एक बटन से सब हटा दें।</p>
      <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
       <div class="card" style="margin:0;background:#eef6ff"><h3 style="margin-top:0">➕ सारा टेस्ट डेटा जोड़ें</h3><p class="help" style="margin:0 0 10px">सूचनाएँ, शिक्षक, होनहार, कार्यक्रम, गृहकार्य, समय-सारणी, आँकड़े, परीक्षा परिणाम + लगभग 40 छात्र, फीस, हाज़िरी, स्टाफ़-वेतन और हिसाब।</p><button class="btn btn-blue" data-do="testAdd">सारा टेस्ट डेटा जोड़ें</button></div>
       <div class="card" style="margin:0;background:#fff1f0"><h3 style="margin-top:0">🗑️ सारा डेटा हटाएँ</h3><p class="help" style="margin:0 0 10px">ऊपर की सारी चीज़ें और <b>सारे छात्र, फीस, हाज़िरी, परीक्षा, स्टाफ़, हिसाब</b> हटेंगे।<br><b>बचेंगे:</b> गैलरी की फ़ोटो-वीडियो, सभी फ़ोटो, डाउनलोड वाली फ़ाइलें, विद्यालय का नाम, लोगो, रंग, एडमिन। हटाने से पहले बैकअप फ़ाइल अपने-आप डाउनलोड होगी।</p><button class="btn btn-red" data-do="wipeAll">सारा डेटा हटाएँ</button></div>
      </div></section><section class="card"><h2>GitHub से जोड़ें</h2><p class="help">"प्रकाशित करें" दबाने पर बदलाव सीधे GitHub पर सेव होते हैं और 1–3 मिनट में वेबसाइट पर दिख जाते हैं। टोकन सिर्फ़ इसी फ़ोन/कंप्यूटर में रहता है।</p>
      <form id="repoForm" class="grid2" style="align-items:end"><label>GitHub यूज़र नाम<input name="owner" value="${esc(R.owner)}" autocapitalize="none"></label><label>वेबसाइट की रिपॉज़िटरी<input name="repo" value="${esc(R.repo)}" autocapitalize="none"></label><label>ब्रांच<input name="branch" value="${esc(R.branch || 'main')}" autocapitalize="none"></label><label>प्राइवेट डेटा रिपॉज़िटरी<input name="data" value="${esc(M.dataRepo().repo)}" autocapitalize="none"></label><button class="btn btn-line">सेव करें</button></form>
      <h3 style="margin-top:22px">टोकन</h3>
      ${t ? `<p class="ok">टोकन जुड़ा हुआ है (…${esc(t.slice(-4))})</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-line btn-sm" data-do="testGh">कनेक्शन जाँचें</button><button class="btn btn-x btn-sm" data-do="rmToken">टोकन हटाएँ</button></div>`
        : `<form id="tokForm" style="display:flex;gap:8px;flex-wrap:wrap;align-items:end"><label style="flex:1 1 260px">GitHub टोकन<input id="tok" autocomplete="off" spellcheck="false" placeholder="github_pat_..."></label><button class="btn btn-blue">जोड़ें</button></form>`}
      <p class="help" id="ghSt"></p>
      <details class="help"><summary>टोकन कैसे बनाएँ?</summary><ol>
        <li>GitHub में <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens</b> खोलें।</li>
        <li><b>Generate new token</b> दबाएँ, नाम लिखें, Expiration में 1 साल चुनें।</li>
        <li>Repository access में <b>Only select repositories</b> चुनकर <b>दोनों</b> रिपॉज़िटरी चुनें: वेबसाइट वाली और प्राइवेट <b>${esc(M.dataRepo().repo)}</b>।</li>
        <li>Permissions → Repository permissions → <b>Contents: Read and write</b> चुनें।</li>
        <li><b>Generate token</b> दबाएँ और टोकन कॉपी करके ऊपर डालें।</li></ol></details></section>`;
  }

  /* ---------------- events ---------------- */
  function applyTheme() { const T = D.theme, r = document.documentElement.style; if (T.primary) r.setProperty('--p', T.primary); if (T.accent) r.setProperty('--a', T.accent); if (T.accent2) r.setProperty('--a2', T.accent2); }
  $('#app').addEventListener('click', e => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const i = b.dataset.i != null ? +b.dataset.i : null, d = +b.dataset.d || 0, L = b.dataset.l;
    const mv = (arr, k, dd) => { const j = k + dd; if (j < 0 || j >= arr.length) return; [arr[k], arr[j]] = [arr[j], arr[k]]; saveDraft(); draw(); };
    switch (b.dataset.do) {
      case 'ladd': return listForm(L);
      case 'ledit': return listForm(L, i);
      case 'lmove': return mv(LISTS[L].arr(), i, d);
      case 'ldel': { const arr = LISTS[L].arr(), x = arr[i]; return confirmBox(`"${x.title || x.name || x.subject}" हटाया जाएगा।`, () => { LISTS[L].fields.forEach(([k, , t]) => { if (t === 'photo' || t === 'file') dropFile(x[k]); }); arr.splice(i, 1); saveDraft(); draw(); }); }
      case 'preset': { const [, p, a, a2] = PRESETS[i]; const f = $('#themeForm'); f.primary.value = p; f.accent.value = a; f.accent2.value = a2; Object.assign(D.theme, { primary: p, accent: a, accent2: a2 }); applyTheme(); saveDraft(); return; }
      case 'smove': return mv(D.sections, i, d);
      case 'sshow': D.sections[i].show = D.sections[i].show === false; saveDraft(); draw(); return;
      case 'sedit': return sectionForm(i);
      case 'sdel': { const s = D.sections[i]; return confirmBox('यह सेक्शन हटाया जाएगा।', () => { const c = D.custom.find(x => x.id === s.id); if (c) dropFile(c.img); D.custom = D.custom.filter(x => x.id !== s.id); D.sections.splice(i, 1); saveDraft(); draw(); }); }
      case 'addCustom': { const id = 'c-' + uid(); D.custom.push({ id, title: 'नया सेक्शन', text: '' }); D.sections.splice(D.sections.length - 2, 0, { id, show: true, title: 'नया सेक्शन' }); saveDraft(); draw(); return sectionForm(D.sections.findIndex(s => s.id === id)); }
      case 'ttAdd': { const tb = $('#ttRows'); tb.insertAdjacentHTML('beforeend', ttRow({}, tb.rows.length)); return; }
      case 'ttDel': b.closest('tr').remove(); ttRenumber(); return;
      case 'ttCopy': { const opts = D.timetable.filter(x => x.cls !== ttCls && x.rows.length); if (!opts.length) { toast('किसी और कक्षा की सारणी अभी नहीं बनी है।'); return; } return openEd(`<h2 style="margin:0">किस कक्षा से कॉपी करें?</h2><label>कक्षा<select name="from">${opts.map(x => `<option>${esc(x.cls)}</option>`).join('')}</select></label><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">कॉपी करें</button></div>`, a => { if (a === 'save') { const src = D.timetable.find(x => x.cls === fv('from')); $('#ttRows').innerHTML = src.rows.map((r, k) => ttRow(r, k)).join(''); toast('कॉपी हुआ। ज़रूरत हो तो बदलकर "सेव करें" दबाएँ।'); } closeEd(); }); }
      case 'gmove': return mv(D.gallery, i, d);
      case 'gdel': { const g = D.gallery[i]; return confirmBox(g.video ? 'यह वीडियो गैलरी से हटाया जाएगा।' : 'यह फ़ोटो गैलरी से हटाई जाएगी।', () => { dropFile(g.src); dropFile(g.video); D.gallery.splice(i, 1); saveDraft(); draw(); }); }
      case 'gset': { const g = D.gallery[i]; return M.photoEditor(imgUrl(g.src), 'gallery').then(r => { if (!r) return; const p = 'images/gallery/g-' + uid() + '.jpg'; pend[p] = r; dropFile(g.src); g.src = p; saveDraft(); draw(); }); }
      case 'gcap': { const g = D.gallery[i]; return openEd(`<h2 style="margin:0">कैप्शन</h2><img src="${esc(imgUrl(g.src))}" alt="" style="border-radius:10px;max-height:240px;object-fit:contain"><label>कैप्शन<input name="cap" value="${esc(g.caption)}"></label><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`, a => { if (a === 'save') { g.caption = fv('cap'); saveDraft(); draw(); } if (a === 'save' || a === 'cancel') closeEd(); }); }
      case 'addAdmin': return adminForm();
      case 'pwAdmin': return adminForm(i);
      case 'delAdmin': { const u = A.users[i]; return confirmBox(`${u.name} अब लॉग-इन नहीं कर पाएँगे।`, () => { A.users.splice(i, 1); saveDraft(); draw(); }); }
      case 'rmToken': ls.del(K.token); draw(); return;
      case 'testAdd': return confirmBox('पूरी वेबसाइट और छात्र प्रबंधन में नमूना (टेस्ट) डेटा जुड़ेगा और तुरंत प्रकाशित होगा। बाद में "सारा डेटा हटाएँ" से एक बार में हट जाएगा।', testAdd, 'हाँ, जोड़ें');
      case 'wipeAll': return wipeAsk();
      case 'clearDemo': return confirmBox('सारी नमूना सूचनाएँ, शिक्षक, होनहार, कार्यक्रम, गृहकार्य, समय-सारणी, डाउनलोड और आँकड़े हटेंगे। फिर "प्रकाशित करें" दबाएँ।', () => { ['notices', 'teachers', 'toppers', 'events', 'downloads', 'timetable', 'stats'].forEach(k => D[k] = []); HW.items = []; D.custom = []; D.sections = D.sections.filter(x => !/^c-/.test(x.id)); ['principal', 'principalMsg', 'phone', 'whatsapp', 'email', 'facebook', 'youtube', 'established'].forEach(k => D.school[k] = ''); D.gallery.filter(g => /\/demo-/.test(g.src || '')).forEach(g => { dropFile(g.src); dropFile(g.video); }); D.gallery = D.gallery.filter(g => !/\/demo-/.test(g.src || '')); if (RES) { dropResults = (RES.exams || []).filter(x => /^demo-/.test(x.id)).map(x => x.id); RES.exams = (RES.exams || []).filter(x => !/^demo-/.test(x.id)); } removeSet.add('files/pravesh-form.pdf'); delete D.demo; delete HW.demo; saveDraft(); draw(); toast('हटा दिया। अब "प्रकाशित करें" दबाएँ।'); }, 'हाँ, हटाएँ');
      case 'testGh': $('#ghSt').textContent = 'जाँच रहे हैं…'; Promise.all([gh(''), gh('', {}, true).then(r => r, e => ({ err: e.message }))]).then(([s, p]) => { $('#ghSt').textContent = 'वेबसाइट रिपॉज़िटरी: ठीक। ' + (p.err ? 'प्राइवेट रिपॉज़िटरी: ' + p.err : p.private === false ? 'चेतावनी: डेटा रिपॉज़िटरी Private नहीं है!' : 'प्राइवेट रिपॉज़िटरी: ठीक।'); }).catch(err => $('#ghSt').textContent = err.message); return;
    }
  });
  $('#app').addEventListener('input', e => { if (e.target.id !== 'lq') return; lq[e.target.dataset.l] = e.target.value; const pos = e.target.selectionStart; draw(); const q = $('#lq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (_) {} } });
  $('#app').addEventListener('change', async e => {
    if (e.target.id !== 'vidFile') return; const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const v = await M.videoDialog(file); if (!v) return;
    const id = uid(), vp = 'videos/v-' + id + '.' + v.ext, pp = 'images/gallery/v-' + id + '.jpg';
    pend[vp] = { b64: v.b64, url: v.url, blob: v.blob }; pend[pp] = v.poster;
    D.gallery.unshift({ id, src: pp, video: vp, caption: v.caption, dur: v.duration }); saveDraft(); draw();
    toast(`वीडियो जुड़ा (${v.duration} सेकंड, ${v.sizeMB} MB)। "प्रकाशित करें" दबाएँ।`, 5000);
  });
  $('#app').addEventListener('change', e => { if (e.target.id === 'ttCls') { ttCls = e.target.value; draw(); } if (e.target.closest('#themeForm') && e.target.type === 'color') { D.theme[e.target.name] = e.target.value; applyTheme(); } });
  $('#app').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target; const g = n => f.elements[n];
    if (f.id === 'schoolForm') {
      const S = D.school;
      if (!V.showErrs(f, [['name', !g('name').value.trim() ? 'विद्यालय का नाम ज़रूरी है' : false], ['phone', g('phone').value.trim() && !V.mobOk(g('phone').value) ? 'सही 10 अंकों का मोबाइल नंबर लिखें' : false], ['whatsapp', g('whatsapp').value.trim() && !V.mobOk(g('whatsapp').value) ? 'सही 10 अंकों का WhatsApp नंबर लिखें' : false], ['email', g('email').value.trim() && !V.emailOk(g('email').value) ? 'ईमेल सही नहीं है (जैसे name@gmail.com)' : false]], $('#sErr'))) return;
      ['name', 'nameEn', 'place', 'placeEn', 'tagline', 'taglineEn', 'classes', 'established', 'timing', 'about', 'phone', 'whatsapp', 'email', 'address', 'principal', 'principalMsg', 'admissionText', 'footerText'].forEach(k => S[k] = g(k).value.trim());
      ['phone', 'whatsapp'].forEach(k => { if (S[k]) S[k] = V.normMob(S[k]); });
      for (const k of ['facebook', 'youtube', 'instagram']) { const v = g(k).value.trim(); if (v && !/^https:\/\//.test(v)) { $('#sErr').textContent = 'सोशल मीडिया लिंक https:// से शुरू होना चाहिए।'; return; } S[k] = v; }
      const mu = g('mapUrl').value.trim(); if (mu && !/^https:\/\//.test(mu)) { $('#sErr').textContent = 'नक्शे का लिंक https:// से शुरू होना चाहिए।'; return; } S.mapUrl = mu;
      S.admissionOpen = g('admissionOpen').checked;
      const cl = g('classList').value.split(/[,،]/).map(x => x.trim()).filter(Boolean); S.classList = cl.length ? cl : DEF_CLASSES.slice();
      for (const [k, dir] of [['hero', 'site'], ['aboutImg', 'site'], ['logo', 'site'], ['principalPhoto', 'principal']]) {
        const inp = g(k); if (!inp._crop && !inp.files[0]) continue;
        try { const r = await M.croppedFrom(inp); const p = 'images/' + dir + '/' + k + '-' + uid() + '.jpg'; pend[p] = r; dropFile(S[k]); S[k] = p; } catch (err) { $('#sErr').textContent = err.message; return; }
      }
      saveDraft(); draw(); toast('जानकारी सेव हुई। वेबसाइट पर लाने के लिए "प्रकाशित करें" दबाएँ।'); return;
    }
    if (f.id === 'themeForm') { Object.assign(D.theme, { primary: g('primary').value, accent: g('accent').value, accent2: g('accent2').value, font: g('font').value }); applyTheme(); saveDraft(); toast('रंग सेव हुए।'); return; }
    if (f.id === 'statsForm') {
      D.stats = [0, 1, 2, 3].map(i => ({ n: g('sn' + i).value.trim(), l: g('sl' + i).value.trim() })).filter(x => x.n);
      D.facilities = [0, 1, 2, 3, 4, 5].map(i => ({ title: g('ft' + i).value.trim(), text: g('fx' + i).value.trim() })).filter(x => x.title);
      saveDraft(); draw(); toast('सेव हुआ।'); return;
    }
    if (f.id === 'ttForm') {
      const rows = ttRead(); D.timetable = D.timetable.filter(x => x.cls !== ttCls); if (rows.length) D.timetable.push({ cls: ttCls, rows });
      D.timetable.sort((a, b) => classList().indexOf(a.cls) - classList().indexOf(b.cls)); saveDraft(); draw(); toast(ttCls + ' की समय-सारणी सेव हुई।'); return;
    }
    if (f.id === 'galForm') {
      const inp = $('#galFiles'); const files = [...inp.files]; const cap = $('#galCap').value.trim(); if (!files.length) return; let n = 0;
      const ready = inp._crops && inp._crops.length ? inp._crops : null;
      if (ready) ready.forEach(r => { const p = 'images/gallery/g-' + uid() + '.jpg'; pend[p] = r; D.gallery.unshift({ id: uid(), src: p, caption: cap }); n++; });
      else for (const file of files) { $('#galSt').textContent = `फ़ोटो तैयार हो रही हैं… ${n + 1}/${files.length}`; try { const r = await readImage(file, 1400); const p = 'images/gallery/g-' + uid() + '.jpg'; pend[p] = r; D.gallery.unshift({ id: uid(), src: p, caption: cap }); n++; } catch (err) { toast(file.name + ': ' + err.message); } }
      saveDraft(); draw(); toast(n + ' फ़ोटो जुड़ीं। "प्रकाशित करें" दबाएँ।'); return;
    }
    if (f.id === 'repoForm') { ls.set(K.repo, JSON.stringify({ owner: g('owner').value.trim(), repo: g('repo').value.trim(), branch: g('branch').value.trim() || 'main' })); ls.set(K.dataRepo, g('data').value.trim() || 'msvm-data'); draw(); toast('सेव हुआ।'); return; }
    if (f.id === 'tokForm') { const t = $('#tok').value.trim(); if (!t) return; ls.set(K.token, t); draw(); $('#ghSt').textContent = 'जाँच रहे हैं…'; gh('').then(() => $('#ghSt').textContent = 'टोकन जुड़ गया। अब "प्रकाशित करें" काम करेगा।').catch(err => { $('#ghSt').textContent = err.message; }); }
  });

  /* ---------------- test data: add all / remove all ---------------- */
  async function testAdd() {
    let T; try { const r = await fetch('data/test-data.json?v=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw 0; T = await r.json(); } catch (e) { toast('टेस्ट डेटा फ़ाइल (data/test-data.json) नहीं मिली। पहले नई फ़ाइलें GitHub पर अपलोड करें।', 6000); return; }
    const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return M.ymd(d); };
    const fresh = (arr, k) => arr.map((x, i) => Object.assign({}, x, { id: 'test-' + (x.id || i) }, k ? { [k]: day(i < 2 ? 0 : i - 1) } : {}));
    const has = (arr, x) => arr.some(y => y.id === x.id);
    ['notices', 'teachers', 'toppers', 'events'].forEach(k => fresh(T[k] || [], k === 'notices' ? 'date' : '').reverse().forEach(x => { if (!has(D[k], x)) D[k].unshift(x); }));
    D[ 'events' ].forEach(x => { if (/^test-/.test(x.id) && x.date && x.date < td()) { const d = new Date(); d.setDate(d.getDate() + 10 + D.events.indexOf(x) * 7); x.date = M.ymd(d); } });
    (T.timetable || []).forEach(t => { if (!D.timetable.some(x => x.cls === t.cls)) D.timetable.push(t); });
    if (!D.stats.length) D.stats = T.stats || [];
    if (!D.facilities.length) D.facilities = T.facilities || [];
    (T.custom || []).forEach(c => { if (!D.custom.some(x => x.id === c.id)) { D.custom.push(c); D.sections.splice(Math.max(0, D.sections.length - 2), 0, { id: c.id, show: true, title: c.title }); } });
    fresh(T.homework || [], '').forEach((h, i) => { h.date = day(i < 3 ? 0 : 1); if (!has(HW.items, h)) HW.items.push(h); });
    if (T.result) { RES = RES || { exams: [] }; RES.exams = (RES.exams || []).filter(x => x.id !== T.result.id); RES.exams.unshift({ id: T.result.id, name: T.result.name, cls: T.result.cls, date: T.result.date }); extraFiles = [{ path: 'data/results/index.json', content: JSON.stringify(RES, null, 1) + '\n' }, { path: 'data/results/' + T.result.id + '.json', content: JSON.stringify(T.result) + '\n' }]; }
    D.test = true; saveDraft(); draw();
    afterPub = () => { ls.set('msvm.job', 'seed'); openEd(`<h2 style="margin:0">वेबसाइट का टेस्ट डेटा जुड़ गया ✓</h2><p style="margin:0">अब छात्र, फीस, हाज़िरी, स्टाफ़ और हिसाब का टेस्ट डेटा जोड़ने के लिए छात्र प्रबंधन खुल रहा है…</p>`, () => {}); setTimeout(() => location.href = 'manage.html#sum', 1500); };
    publish();
  }
  function wipeAsk() {
    openEd(`<h2 style="margin:0;color:var(--a)">सारा डेटा हटाएँ?</h2><p style="margin:0">वेबसाइट की सूचनाएँ, शिक्षक, होनहार, कार्यक्रम, गृहकार्य, समय-सारणी, आँकड़े, नए सेक्शन, सारे परीक्षा परिणाम, और छात्र प्रबंधन के <b>सारे छात्र, फीस, हाज़िरी, परीक्षा, स्टाफ़-वेतन, हिसाब</b> हमेशा के लिए हट जाएँगे।</p><p class="ok" style="margin:0">बचेगा: गैलरी फ़ोटो-वीडियो, सभी फ़ोटो, डाउनलोड फ़ाइलें, नाम-लोगो-रंग, एडमिन। पहले बैकअप फ़ाइल डाउनलोड होगी।</p><label>पक्का करने के लिए नीचे <b>हटाएँ</b> लिखें<input name="ok" autocomplete="off" data-no-hi></label><p class="err" id="wErr" style="margin:0"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रहने दें</button><button class="btn btn-red">सब हटाएँ</button></div>`,
      a => { if (a === 'cancel') return closeEd(); if (a !== 'save') return; if (!/^(हटाएँ|हटाएं|हटाये|hata\w*|delete)$/i.test(fv('ok').trim())) { $('#wErr').textContent = '"हटाएँ" लिखें।'; return; } closeEd(); wipeAll(); });
  }
  function wipeAll() {
    ls.set('msvm.siteBak', JSON.stringify({ site: D, homework: HW, results: RES }));
    ['notices', 'teachers', 'toppers', 'events', 'timetable', 'stats', 'facilities'].forEach(k => D[k] = []);
    D.custom.forEach(c => { /* फ़ोटो रखनी है: फ़ाइल नहीं हटाते */ });
    D.custom = []; D.sections = D.sections.filter(x => !/^c-/.test(x.id));
    HW.items = []; delete HW.demo; delete D.test; delete D.demo;
    if (RES && (RES.exams || []).length) { dropResults = RES.exams.map(x => x.id); RES.exams = []; }
    extraFiles = [{ path: 'data/verify.json', content: '{"v":1,"items":{}}\n' }];
    saveDraft(); draw();
    afterPub = () => { ls.set('msvm.job', 'wipe'); openEd(`<h2 style="margin:0">वेबसाइट का डेटा हट गया ✓</h2><p style="margin:0">अब छात्र प्रबंधन का डेटा हटाने के लिए वह पेज खुल रहा है…</p>`, () => {}); setTimeout(() => location.href = 'manage.html#sum', 1500); };
    publish();
  }

  /* ---------------- publish ---------------- */
  let busy = false;
  async function publish() {
    if (busy) return;
    if (!dirty()) { if (afterPub) { const f = afterPub; afterPub = null; f(); } return; }
    busy = true; const btn = $('#pubBtn'); btn.textContent = 'प्रकाशित हो रहा है…'; btn.disabled = true;
    try {
      const old = JSON.parse(base);
      const cutoff = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return M.ymd(d); })();
      HW.items = HW.items.filter(x => (x.date || '') >= cutoff);
      D.updated = td();
      const files = [{ path: 'data/site.json', content: JSON.stringify(D, null, 1) + '\n' }];
      if (JSON.stringify(HW) !== JSON.stringify(old.HW)) files.push({ path: 'data/homework.json', content: JSON.stringify(HW, null, 1) + '\n' });
      if (JSON.stringify(A) !== JSON.stringify(old.A)) files.push({ path: 'data/admins.json', content: JSON.stringify(A, null, 2) + '\n' });
      if (dropResults.length) { files.push({ path: 'data/results/index.json', content: JSON.stringify(RES, null, 1) + '\n' }); dropResults.forEach(id => files.push({ path: 'data/results/' + id + '.json', remove: true })); }
      extraFiles.forEach(f => files.push(f));
      const used = JSON.stringify(D);
      for (const p in pend) if (used.includes(p)) files.push({ path: p, content: pend[p].b64, encoding: 'base64', blob: pend[p].blob });
      removeSet.forEach(p => { if (!used.includes(p)) files.push({ path: p, remove: true }); });
      await commit(files, 'एडमिन पैनल से अपडेट — ' + me.name);
      for (const p in pend) delete pend[p]; removeSet.clear(); dropResults = []; extraFiles = [];
      base = snapshot(); ls.del(K.draft);
      draw(); toast(DEMO() ? 'डेमो: बदलाव इसी ब्राउज़र में सेव हुए। ऊपर "वेबसाइट देखें" से देखें।' : 'प्रकाशित हो गया! 1–3 मिनट में वेबसाइट पर दिखेगा।', 5000);
      if (afterPub) { const f = afterPub; afterPub = null; f(); }
    } catch (err) { afterPub = null; extraFiles = []; toast(err.message, 6000); }
    finally { busy = false; btn.textContent = DEMO() ? 'सेव करें (डेमो)' : 'वेबसाइट पर प्रकाशित करें'; drawBar(); }
  }
})();
