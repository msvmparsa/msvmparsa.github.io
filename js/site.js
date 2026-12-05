/* site.js — वेबसाइट का सारा कंटेंट data/*.json से बनता है (एडमिन पैनल से बदलता है)।
   डेमो: जिस ब्राउज़र में GitHub टोकन नहीं जुड़ा, वहाँ एडमिन पैनल के बदलाव
   उसी ब्राउज़र में रखे जाते हैं और यहाँ दिखते हैं — असली वेबसाइट पर नहीं। */
'use strict';
(function () {
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MON = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  const MS = ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सितं', 'अक्टू', 'नवं', 'दिसं'];
  const fd = s => { if (!s) return ''; const [y, m, d] = String(s).split('-'); return (+d) + ' ' + MON[m - 1] + ' ' + y; };
  const p2 = n => String(n).padStart(2, '0');
  const today = (() => { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); })();
  const safeUrl = u => /^https:\/\//.test(u || '') ? u : '';
  const digits = v => String(v || '').replace(/\D/g, '');
  const intl = v => { const d = digits(v); return d.length === 10 ? '91' + d : d; };
  const color = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : null;
  const FONTS = { poppins: 'Poppins,Mukta,sans-serif', baloo: '"Baloo 2",Mukta,sans-serif', tiro: '"Tiro Devanagari Hindi",Mukta,serif', mukta: 'Mukta,sans-serif' };

  // demo overrides (only in a browser with no GitHub token)
  let noToken = true; try { noToken = !localStorage.getItem('msvm.ghToken'); } catch (e) {}
  const demoGet = p => { if (!noToken) return null; try { return localStorage.getItem('msvm.demo.site:' + p); } catch (e) { return null; } };
  const b64dec = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
  const localPath = u => /^(images|files)\/[\w\-./]+$/.test(u || '') && !/\.\./.test(u) ? u : '';
  const src = u => { const p = localPath(u); if (!p) return ''; const o = demoGet(p); return o ? (/\.pdf$/i.test(p) ? 'data:application/pdf;base64,' : 'data:image/jpeg;base64,') + o : p; };
  const vsrc = async u => { const p = /^videos\/[\w\-.]+$/.test(u || '') ? u : ''; if (!p) return ''; if (noToken) { try { const blob = await new Promise((ok, bad) => { const r = indexedDB.open('msvm-demo', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onerror = bad; r.onsuccess = () => { const q = r.result.transaction('files').objectStore('files').get('msvm.demo.site:' + p); q.onsuccess = () => ok(q.result); q.onerror = bad; }; }); if (blob) return URL.createObjectURL(blob); } catch (e) {} } return p; };
  const getJSON = p => { const o = demoGet(p); if (o) return Promise.resolve(JSON.parse(b64dec(o))); return fetch(p + '?v=' + Date.now(), { cache: 'no-store' }).then(r => { if (!r.ok) throw 0; return r.json(); }); };

  const I = {
    home: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6', cap: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5', bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0', img: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', star: 'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z', book: 'M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v13c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0zM12 5v13', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z', form: 'M6 3h9l4 4v14H6zM9 12h7M9 16h5M9 8h3', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', clock: 'M12 7v5l3 2M12 22a10 10 0 110-20 10 10 0 010 20z', down: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14', mail: 'M3 6h18v12H3zM3 7l9 6 9-6', pin: 'M12 22s7-6.5 7-12a7 7 0 10-14 0c0 5.5 7 12 7 12zm0-9a3 3 0 100-6 3 3 0 000 6z'
  };
  const ico = (k, cls) => `<svg class="${cls || 'ico'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[k]}"/></svg>`;
  const HL = [['#1b74d1', 'book'], ['#1f9a4a', 'star'], ['#ef8a12', 'user'], ['#8e3cc4', 'cap'], ['#d23b6b', 'bell'], ['#0f8b8d', 'home']];
  const SOC = { facebook: ['fb', 'M14 8h3V4h-3a4 4 0 00-4 4v2H8v4h2v8h4v-8h3l1-4h-4V8z'], youtube: ['yt', 'M21.6 7.2a2.5 2.5 0 00-1.8-1.8C18.3 5 12 5 12 5s-6.3 0-7.8.4A2.5 2.5 0 002.4 7.2 26 26 0 002 12a26 26 0 00.4 4.8 2.5 2.5 0 001.8 1.8C5.7 19 12 19 12 19s6.3 0 7.8-.4a2.5 2.5 0 001.8-1.8A26 26 0 0022 12a26 26 0 00-.4-4.8zM10 15V9l5.2 3z'], instagram: ['ig', 'M8 3h8a5 5 0 015 5v8a5 5 0 01-5 5H8a5 5 0 01-5-5V8a5 5 0 015-5zm4 5a4 4 0 100 8 4 4 0 000-8zm5-1.5a1 1 0 100 2 1 1 0 000-2z'], whatsapp: ['wa', 'M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm4.5 12.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 01-3.3-2.9c-.3-.4.3-.4.8-1.4a.5.5 0 000-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 00-.7.3 3 3 0 00-.9 2.2 5.2 5.2 0 001.1 2.7 11.8 11.8 0 004.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 001.8-1.3c.2-.6.2-1.1.1-1.3 0-.1-.2-.2-.4-.3z'] };

  const menu = $('.menu'), nav = $('#nav');
  menu.addEventListener('click', () => { const o = nav.classList.toggle('open'); menu.setAttribute('aria-expanded', o); });
  nav.addEventListener('click', e => { if (e.target.closest('a')) { nav.classList.remove('open'); menu.setAttribute('aria-expanded', false); } });
  $('#yr').textContent = new Date().getFullYear();
  const lb = $('#lb');
  lb.querySelector('button').addEventListener('click', () => lb.close());
  lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
  const openLb = async (s, cap, video) => {
    const old = lb.querySelector('video'); if (old) old.remove(); const im = lb.querySelector('img');
    if (video) { im.hidden = true; const v = document.createElement('video'); v.controls = true; v.playsInline = true; v.autoplay = true; v.poster = s; v.src = await vsrc(video); im.before(v); } else { im.hidden = false; im.src = s; }
    lb.querySelector('p').textContent = cap || ''; lb.showModal();
  };
  lb.addEventListener('close', () => { const v = lb.querySelector('video'); if (v) { v.pause(); v.remove(); } });
  const head = (s, dflt) => `${s.kicker ? `<span class="kicker">${esc(s.kicker)}</span>` : ''}<h2>${esc(s.title || dflt)}</h2>${s.intro ? `<p class="intro">${esc(s.intro)}</p>` : ''}`;
  const addDays = (s, n) => { const d = new Date(s); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };

  function render(D, HW, RES) {
    const S = D.school || {};
    const T = D.theme || {}, root = document.documentElement.style;
    if (color(T.primary)) { root.setProperty('--p', T.primary); document.querySelector('meta[name=theme-color]').content = T.primary; }
    if (color(T.accent)) root.setProperty('--a', T.accent);
    if (color(T.accent2)) root.setProperty('--a2', T.accent2);
    if (FONTS[T.font]) root.setProperty('--hf', FONTS[T.font]);
    if (D.demo && noToken) $('#demoBar').hidden = false;

    const nameEn = S.nameEn || S.name || '', placeEn = S.placeEn || S.place || '';
    document.title = (S.nameEn ? S.nameEn + ' | ' : '') + (S.name || '') + (S.place ? ', ' + S.place : '');
    $('#nmEn').textContent = nameEn; $('#plEn').textContent = placeEn; $('#nmHi').textContent = [S.name, S.place].filter(Boolean).join(', ');
    $('#tagline').textContent = S.taglineEn || S.tagline || ''; $('#tagline').hidden = !(S.taglineEn || S.tagline);
    $('#hName').textContent = nameEn; $('#hPlace').textContent = placeEn; $('#hTag').textContent = S.tagline ? '“' + S.tagline + '”' : '';
    $('#hOpen').hidden = !S.admissionOpen;
    if (src(S.logo)) $('#logo').src = src(S.logo);
    if (src(S.hero)) $('#heroImg').src = src(S.hero);
    if (src(S.aboutImg)) $('#aboutImg').src = src(S.aboutImg);
    $('#ftName').textContent = [nameEn, placeEn].filter(Boolean).join(', ');
    const wa = intl(S.whatsapp || S.phone);
    const admForm = (D.downloads || []).find(x => localPath(x.file) && /प्रवेश|admission|दाख़िला|दाखिला/i.test(x.title || ''));
    if (admForm) { const a = document.createElement('a'); a.className = 'btn btn-yel'; a.href = src(admForm.file); a.setAttribute('download', ''); a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'प्रवेश फ़ॉर्म डाउनलोड करें'; document.querySelector('.hero .acts').appendChild(a); }
    const hwCut = (D.demo || (HW && HW.demo)) ? '0000' : addDays(today, -7);
    if (S.phone) { const c = $('#hCall'); c.href = 'tel:+' + intl(S.phone); c.hidden = false; }
    if (wa.length >= 11) { const f = $('#waFloat'); f.href = 'https://wa.me/' + wa; f.hidden = false; }

    // top bar + socials
    const socLinks = Object.keys(SOC).map(k => { const u = k === 'whatsapp' ? (wa.length >= 11 ? 'https://wa.me/' + wa : '') : safeUrl(S[k]); return u ? `<a class="${SOC[k][0]}" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${k}"><svg viewBox="0 0 24 24"><path d="${SOC[k][1]}"/></svg></a>` : ''; }).join('');
    $('#topbar').innerHTML = `${S.phone ? `<a class="it" href="tel:+${intl(S.phone)}">${ico('phone')}+91 ${esc(digits(S.phone).slice(-10))}</a>` : ''}${S.email ? `<a class="it" href="mailto:${esc(S.email)}">${ico('mail')}${esc(S.email)}</a>` : ''}${S.address ? `<span>${ico('pin')}${esc(S.address)}</span>` : ''}${socLinks ? `<span class="soc"><span>हमसे जुड़ें:</span>${socLinks}</span>` : ''}`;
    $('#ftSoc').innerHTML = socLinks;

    // notices card
    const ns = (D.notices || []).slice().sort((a, b) => (!!b.important - !!a.important) || String(b.date).localeCompare(String(a.date)));
    const recent = d => d && (new Date(today) - new Date(d)) / 864e5 < 8;
    const dbox = d => { const [, m, dd] = String(d || '').split('-'); return `<span class="dbox"><b>${+dd || ''}</b><small>${MS[m - 1] || ''}</small></span>`; };
    $('#nl').innerHTML = ns.length ? ns.slice(0, 4).map(n => `<li>${dbox(n.date)}<span class="t">${esc(n.title)}</span>${n.important ? '<span class="new imp">ज़रूरी</span>' : recent(n.date) ? '<span class="new">नया</span>' : '<span></span>'}</li>`).join('') : '<li class="empty">अभी कोई सूचना नहीं है।</li>';
    // highlights card
    $('#hl').innerHTML = (D.facilities || []).slice(0, 4).map((f, i) => `<div><span class="ic" style="background:${HL[i][0]}">${ico(HL[i][1])}</span><b>${esc(f.title)}</b></div>`).join('');
    // gallery card
    const gs = D.gallery || [];
    $('#gth').innerHTML = gs.length ? gs.slice(0, 4).map((g, i) => `<button type="button" data-i="${i}" aria-label="${esc(g.caption || (g.video ? 'वीडियो' : 'फ़ोटो'))}"><img src="${esc(src(g.src))}" alt="${esc(g.caption)}" loading="lazy">${g.video ? '<span class="play"></span>' : ''}</button>`).join('') : '<p class="empty" style="grid-column:1/-1">जल्द ही फ़ोटो आएँगी।</p>';
    $('#gth').onclick = e => { const b = e.target.closest('button'); if (b) { const g = gs[+b.dataset.i]; openLb(src(g.src), g.caption, g.video); } };
    $('#aboutShort').textContent = S.about || '';

    // sections
    const secs = (D.sections || []).filter(s => s.show !== false);
    const present = new Set(); let band = 0;
    const out = secs.map(s => {
      if (s.id === 'ticker') { $('#tickerSlot').innerHTML = build(s); return ''; }
      const html = build(s); if (!html) return '';
      present.add(s.id);
      if (s.id === 'stats') return html;
      return `<section class="band ${band++ % 2 ? '' : 'alt'}" id="${esc(s.id)}"><div class="wrap reveal">${html}</div></section>`;
    }).join('');
    $('#sections').innerHTML = out;
    // menu + quick links
    const NAV = [['top', 'होम', 'home'], ['about', 'परिचय', 'user'], ['admission', 'प्रवेश', 'cap'], ['notices', 'सूचना', 'bell'], ['gallery', 'गैलरी', 'img'], ['results', 'परिणाम', 'chart'], ['homework', 'गृहकार्य', 'book'], ['contact', 'संपर्क', 'phone']];
    nav.innerHTML = NAV.filter(([id]) => id === 'top' || present.has(id)).map(([id, l, i], k) => `<a href="#${id}" class="${k ? '' : 'on'}">${ico(i)}${l}</a>`).join('');
    const QL = [['admission', 'प्रवेश फ़ॉर्म', 'form', '#e8364f'], ['results', 'परीक्षा परिणाम', 'chart', '#1f9a4a'], ['homework', 'गृहकार्य', 'book', '#ef8a12'], ['timetable', 'समय-सारणी', 'clock', '#1b74d1'], ['downloads', 'डाउनलोड', 'down', '#0f8b8d'], ['contact', 'संपर्क करें', 'phone', '#8e3cc4']];
    $('#ql').innerHTML = QL.filter(([id]) => present.has(id)).map(([id, l, i, c]) => `<a href="#${id}"><span class="ic" style="background:${c}">${ico(i)}</span>${l}</a>`).join('');
    bind();

    function build(s) {
      switch (s.id) {
        case 'ticker': { const it = ns.slice(0, 6); if (!it.length) return ''; return `<div class="ticker"><div class="wrap"><b>${esc(s.title || 'ताज़ा सूचना')}</b><div class="run"><span>${it.map(n => `<i>${esc(n.title)}${n.text ? ' — ' + esc(n.text) : ''}</i>`).join('')}</span></div></div></div>`; }
        case 'stats': { const st = (D.stats || []).filter(x => x.n); if (!st.length) return ''; return `<div class="stats-band"><div class="wrap stats-row">${st.map(x => `<div><b>${esc(x.n)}</b><span>${esc(x.l)}</span></div>`).join('')}</div></div>`; }
        case 'about': {
          const facts = [['कक्षाएँ', S.classes], ['स्थापना', S.established], ['समय', S.timing]].filter(f => f[1]);
          return `<div class="about-grid"><div>${head(s, 'विद्यालय का परिचय')}<p style="white-space:pre-line">${esc(S.about)}</p>${facts.length ? `<div class="facts">${facts.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>` : ''}</div>${S.principalMsg || S.principal ? `<div class="msg"><h3>प्रधानाचार्य का संदेश</h3><p style="margin:0;white-space:pre-line">${esc(S.principalMsg)}</p><div class="who">${src(S.principalPhoto) ? `<img src="${esc(src(S.principalPhoto))}" alt="${esc(S.principal)}">` : ''}<div><b>${esc(S.principal)}</b><br><span style="color:var(--soft)">प्रधानाचार्य</span></div></div></div>` : ''}</div>`;
        }
        case 'notices': { if (!ns.length) return ''; return head(s, 'सूचना पट्ट') + `<div class="allnotes">${ns.map(n => `<div class="note">${dbox(n.date)}<div><b>${esc(n.title)}</b> ${n.important ? '<span class="new imp">ज़रूरी</span>' : recent(n.date) ? '<span class="new">नया</span>' : ''}<p>${esc(n.text)}</p>${src(n.file) ? `<a href="${esc(src(n.file))}" target="_blank" rel="noopener">संलग्न फ़ाइल देखें</a>` : ''}</div></div>`).join('')}</div>`; }
        case 'facilities': { const f = D.facilities || []; if (!f.length) return ''; return head(s, 'हमारी विशेषताएँ') + `<div class="fac">${f.map((x, i) => `<div><span class="ic" style="background:${HL[i % 6][0]}">${ico(HL[i % 6][1])}</span><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></div>`).join('')}</div>`; }
        case 'toppers': { const t = D.toppers || []; if (!t.length) return ''; return head(s, 'हमारे होनहार') + `<div class="tops">${t.map((x, i) => `<div class="top-card">${i < 3 ? `<span class="medal">${i + 1}</span>` : ''}<img src="${esc(src(x.photo) || 'images/icons/avatar.svg')}" alt="${esc(x.name)}" loading="lazy" width="104" height="104">${x.pct ? `<span class="pct">${esc(x.pct)}</span>` : ''}<b>${esc(x.name)}</b><span>${esc([x.cls, x.year].filter(Boolean).join(' · '))}</span>${x.note ? `<br><span>${esc(x.note)}</span>` : ''}</div>`).join('')}</div>`; }
        case 'teachers': { const t = D.teachers || []; if (!t.length) return ''; return head(s, 'हमारे शिक्षक') + `<div class="people">${t.map(x => `<div class="person"><img src="${esc(src(x.photo) || 'images/icons/avatar.svg')}" alt="${esc(x.name)}" loading="lazy" width="120" height="120"><b>${esc(x.name)}</b><span>${esc([x.subject, x.qual].filter(Boolean).join(' · '))}</span></div>`).join('')}</div>`; }
        case 'events': {
          const e = (D.events || []).slice(); if (!e.length) return '';
          const up = e.filter(x => (x.date || '') >= today).sort((a, b) => a.date.localeCompare(b.date)); const past = e.filter(x => (x.date || '') < today).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
          return head(s, 'कार्यक्रम') + `<div class="events">${up.concat(past).map(x => { const [y, m, d] = String(x.date).split('-'); return `<div class="ev ${x.date < today ? 'past' : ''}"><div class="dt"><b>${+d || ''}</b><small>${MON[m - 1] || ''} ${y || ''}</small></div><div><h3>${esc(x.title)}</h3><p>${esc(x.text)}${x.date < today ? ' · <i>हो चुका</i>' : ''}</p></div></div>`; }).join('')}</div>`;
        }
        case 'homework': { const it = (HW && HW.items || []).filter(x => x.date >= hwCut); if (!it.length) return ''; const cls = [...new Set(it.map(x => x.cls))]; return head(s, 'गृहकार्य') + `<div class="tabs-row" id="hwTabs">${cls.map((c, i) => `<button type="button" data-c="${esc(c)}" aria-pressed="${i === 0}">${esc(c)}</button>`).join('')}</div><div class="hw" id="hwList"></div>`; }
        case 'timetable': { const t = (D.timetable || []).filter(x => x.rows && x.rows.length); if (!t.length) return ''; return head(s, 'समय-सारणी') + `<div class="tabs-row" id="ttTabs">${t.map((x, i) => `<button type="button" data-i="${i}" aria-pressed="${i === 0}">${esc(x.cls)}</button>`).join('')}</div><div class="scroll" id="ttBox"></div>`; }
        case 'results': { const ex = (RES && RES.exams || []); if (!ex.length) return ''; return head(s, 'परीक्षा परिणाम') + `<form class="res-form" id="resForm"><label>परीक्षा<select id="rEx">${ex.map(x => `<option value="${esc(x.id)}">${esc(x.name)} — ${esc(x.cls)}</option>`).join('')}</select></label><label>रोल नंबर<input id="rRoll" inputmode="numeric" required></label><button class="btn btn-red">परिणाम देखें</button></form><div id="resOut"></div>`; }
        case 'gallery': { if (!gs.length) return ''; return head(s, 'गैलरी') + `<div class="gal" id="galList">${gs.map((x, i) => `<button type="button" data-i="${i}" aria-label="${esc(x.caption || (x.video ? 'वीडियो' : 'फ़ोटो'))} — ${x.video ? 'चलाएँ' : 'बड़ा देखें'}"><img src="${esc(src(x.src))}" alt="${esc(x.caption)}" loading="lazy">${x.video ? '<span class="play"></span>' : ''}${x.caption ? `<span>${esc(x.caption)}${x.dur ? ' · ' + esc(x.dur) + ' सेकंड' : ''}</span>` : ''}</button>`).join('')}</div>`; }
        case 'downloads': { const d = (D.downloads || []).filter(x => localPath(x.file)); if (!d.length) return ''; return head(s, 'डाउनलोड') + `<div class="dl">${d.map(x => `<a href="${esc(src(x.file))}" target="_blank" rel="noopener" download class="${/\.pdf$/i.test(x.file) ? '' : 'img'}">${esc(x.title)}</a>`).join('')}</div>`; }
        case 'admission': return `<div class="adm"><div>${head(s, 'प्रवेश')}${S.admissionOpen ? '<span class="open-tag">प्रवेश चालू है</span>' : ''}<p style="white-space:pre-line">${esc(S.admissionText)}</p>${admForm ? `<p><a class="btn btn-blue" href="${esc(src(admForm.file))}" download target="_blank" rel="noopener">⬇ ${esc(admForm.title)} डाउनलोड करें (${/\.pdf$/i.test(admForm.file) ? 'PDF' : 'फ़ोटो'})</a></p>` : ''}<p class="empty">फ़ॉर्म भरकर भेजें दबाएँ। आपका संदेश WhatsApp पर विद्यालय तक पहुँच जाएगा।</p></div><form class="form" id="admForm"><label>बच्चे का नाम<input name="child" required></label><label>किस कक्षा में प्रवेश<input name="cls" placeholder="जैसे: कक्षा 1"></label><label>माता/पिता का नाम<input name="parent" required></label><label>मोबाइल नंबर<input name="mob" inputmode="tel" required></label><label>गाँव<input name="village"></label><button class="btn btn-red">WhatsApp पर भेजें</button>${wa.length >= 11 ? '' : '<p class="empty" style="margin:0">विद्यालय का WhatsApp नंबर अभी जोड़ा नहीं गया है।</p>'}</form></div>`;
        case 'contact': {
          const c = [];
          if (S.phone) c.push(`<a href="tel:+${intl(S.phone)}"><small>फ़ोन</small><b>${esc(S.phone)}</b></a>`);
          if (wa.length >= 11) c.push(`<a href="https://wa.me/${wa}" target="_blank" rel="noopener"><small>WhatsApp</small><b>${esc(S.whatsapp || S.phone)}</b></a>`);
          if (S.email) c.push(`<a href="mailto:${esc(S.email)}"><small>ईमेल</small><b>${esc(S.email)}</b></a>`);
          if (S.address) { const m = safeUrl(S.mapUrl) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((S.name || '') + ' ' + S.address); c.push(`<a href="${esc(m)}" target="_blank" rel="noopener"><small>पता — नक्शे में देखें</small><b>${esc(S.address)}</b></a>`); }
          if (S.timing) c.push(`<div><small>विद्यालय का समय</small><b>${esc(S.timing)}</b></div>`);
          return c.length ? head(s, 'संपर्क करें') + `<div class="contact">${c.join('')}</div>` : '';
        }
        default: {
          const c = (D.custom || []).find(x => x.id === s.id); if (!c) return '';
          const im = src(c.img); const h = head(Object.assign({}, s, { title: c.title || s.title }), '');
          return im ? `<div class="custom"><div>${h}<p>${esc(c.text)}</p></div><img src="${esc(im)}" alt="" loading="lazy"></div>` : `${h}<p style="white-space:pre-line;max-width:75ch">${esc(c.text)}</p>`;
        }
      }
    }
    function bind() {
      const hwTabs = $('#hwTabs');
      if (hwTabs) { const it = HW.items.filter(x => x.date >= hwCut).sort((a, b) => b.date.localeCompare(a.date)); const show = c => { hwTabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === c)); $('#hwList').innerHTML = it.filter(x => x.cls === c).map(x => `<div><small>${fd(x.date)}${x.date === today ? ' · आज' : ''}</small><b>${esc(x.subject)}</b><p>${esc(x.text)}</p></div>`).join(''); }; hwTabs.onclick = e => { const b = e.target.closest('button'); if (b) show(b.dataset.c); }; show(hwTabs.querySelector('button').dataset.c); }
      const ttTabs = $('#ttTabs');
      if (ttTabs) { const t = D.timetable.filter(x => x.rows && x.rows.length); const show = i => { ttTabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i)); $('#ttBox').innerHTML = `<table class="tt"><thead><tr><th>घंटी</th><th>समय</th><th>विषय</th><th>शिक्षक</th></tr></thead><tbody>${t[i].rows.map((r, k) => `<tr><td>${k + 1}</td><td style="white-space:nowrap">${esc(r.t)}</td><td><b>${esc(r.s)}</b></td><td>${esc(r.tc)}</td></tr>`).join('')}</tbody></table>`; }; ttTabs.onclick = e => { const b = e.target.closest('button'); if (b) show(+b.dataset.i); }; show(0); }
      const rf = $('#resForm');
      if (rf) rf.onsubmit = async e => {
        e.preventDefault(); const id = $('#rEx').value, roll = $('#rRoll').value.trim(); const out = $('#resOut'); if (!/^[\w-]+$/.test(id)) return;
        out.innerHTML = '<p class="empty">खोज रहे हैं…</p>';
        try {
          const R = await getJSON('data/results/' + id + '.json'); const r = (R.rows || []).find(x => String(x.roll).trim() === roll);
          if (!r) { out.innerHTML = '<p class="fail" style="margin-top:14px">इस रोल नंबर का परिणाम नहीं मिला। रोल नंबर जाँचें।</p>'; return; }
          out.innerHTML = `<div class="sheet"><h3>${esc(S.name || '')}</h3><p style="text-align:center;margin:0">${esc(R.name)} — ${esc(R.cls)}${R.session ? ' · सत्र ' + esc(R.session) : ''}</p><div class="meta"><div>नाम: <b>${esc(r.name)}</b>${r.nameEn ? ` <small>(${esc(r.nameEn)})</small>` : ''}</div><div>रोल नंबर: <b>${esc(r.roll)}</b></div>${r.father ? `<div>पिता: <b>${esc(r.father)}</b></div>` : ''}</div><div class="scroll"><table class="tt"><thead><tr><th>विषय</th><th class="n">पूर्णांक</th><th class="n">प्राप्तांक</th></tr></thead><tbody>${R.subs.map((sb, i) => `<tr><td>${esc(sb.n)}</td><td class="n">${esc(sb.max)}</td><td class="n">${esc(r.m[i] ?? '—')}</td></tr>`).join('')}</tbody></table></div><div class="big"><div><b>${esc(r.total)}/${esc(R.total)}</b>कुल</div><div><b>${esc(r.pct)}%</b>प्रतिशत</div><div><b>${esc(r.grade)}</b>ग्रेड</div>${r.rank ? `<div><b>${esc(r.rank)}</b>स्थान</div>` : ''}<div><b class="${r.pass ? 'pass' : 'fail'}">${r.pass ? 'उत्तीर्ण' : 'अनुत्तीर्ण'}</b>परिणाम</div></div></div>`;
        } catch (err) { out.innerHTML = '<p class="fail">परिणाम लोड नहीं हुआ। इंटरनेट जाँचें।</p>'; }
      };
      const gl = $('#galList'); if (gl) gl.onclick = e => { const b = e.target.closest('button'); if (!b) return; const g = gs[+b.dataset.i]; openLb(src(g.src), g.caption, g.video); };
      const af = $('#admForm'); if (af) af.onsubmit = e => { e.preventDefault(); if (wa.length < 11) return; const f = new FormData(af); window.open('https://wa.me/' + wa + '?text=' + encodeURIComponent(`प्रवेश हेतु जानकारी\nबच्चे का नाम: ${f.get('child')}\nकक्षा: ${f.get('cls') || '-'}\nमाता/पिता: ${f.get('parent')}\nमोबाइल: ${f.get('mob')}\nगाँव: ${f.get('village') || '-'}`), '_blank', 'noopener'); };
      // highlight menu item of the section in view
      if ('IntersectionObserver' in window) { const links = [...nav.querySelectorAll('a')]; const io2 = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + x.target.id)); }), { rootMargin: '-45% 0px -50% 0px' }); document.querySelectorAll('#sections section[id]').forEach(s => io2.observe(s)); }
    }
    // footer
    $('#ftrCols').innerHTML = `<div class="fb"><img src="${esc(src(S.logo) || 'images/logo.png')}" alt=""><div><b class="t">${esc(nameEn)}</b><span>${esc(S.name || '')}, ${esc(S.place || '')}</span><br><span>${esc(S.footerText || S.tagline || '')}</span></div></div>
      <div><b class="t">लिंक</b><ul>${[...present].filter(id => id !== 'stats').slice(0, 8).map(id => { const s = D.sections.find(x => x.id === id); return `<li><a href="#${esc(id)}">${esc(s.navTitle || s.title || id)}</a></li>`; }).join('')}</ul></div>
      <div><b class="t">संपर्क</b><ul>${S.phone ? `<li><a href="tel:+${intl(S.phone)}">${esc(S.phone)}</a></li>` : ''}${S.email ? `<li><a href="mailto:${esc(S.email)}">${esc(S.email)}</a></li>` : ''}${S.address ? `<li>${esc(S.address)}</li>` : ''}${S.timing ? `<li>समय: ${esc(S.timing)}</li>` : ''}</ul></div>`;
    if (D.updated) $('#upd').textContent = 'अपडेट: ' + fd(D.updated);
  }

  fetch('data/site.json?v=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(live => {
    if (live && !live.demo) { noToken = false; try { Object.keys(localStorage).filter(k => k.startsWith('msvm.demo.')).forEach(k => localStorage.removeItem(k)); indexedDB.deleteDatabase('msvm-demo'); } catch (e) {} }
  }).catch(() => {}).then(() =>
  Promise.all([getJSON('data/site.json'), getJSON('data/homework.json').catch(() => null), getJSON('data/results/index.json').catch(() => null)])
    .then(([D, HW, RES]) => render(D, HW, RES))
    .catch(() => { $('#nl').innerHTML = '<li class="empty">जानकारी लोड नहीं हो पाई। इंटरनेट जाँचकर पेज दोबारा खोलें।</li>'; }));
  if ('serviceWorker' in navigator && location.protocol === 'https:' && /github\.io$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
