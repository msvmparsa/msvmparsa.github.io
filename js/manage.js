/* ==========================================================================
   manage.js — छात्र प्रबंधन (manage.html)
   छात्र/प्रवेश · फीस · हाज़िरी · परीक्षा और परिणाम · स्टाफ़ और वेतन ·
   हिसाब-किताब · TC / प्रमाण-पत्र / ID कार्ड / अंकपत्र प्रिंट।

   सारा डेटा एक अलग PRIVATE GitHub रिपॉज़िटरी (डिफ़ॉल्ट: msvm-data) में:
     students.json, staff.json, accounts.json, exams.json,
     attendance/YYYY-MM.json, photos/<छात्र>.jpg
   हर बदलाव तुरंत सेव होता है; इंटरनेट न हो तो फ़ोन में रुककर बाद में।
   सिर्फ़ "परिणाम प्रकाशित करें" दबाने पर उस परीक्षा का परिणाम वेबसाइट पर जाता है।
   ========================================================================== */
'use strict';
(function () {
  const { V, $, esc, p2, ymd, td, MON, fd, rs, uid, K, ls, toast, gh, commit, readSiteJSON, PS, pLoad, pChanged, pRetry, pReadRaw, pPutRaw, pDelRaw, readImage, openEd, closeEd, fv, confirmBox, printHTML, download, csv, wa, DEMO, romanize, nameMatch } = M;
  const DEF_CLASSES = ['नर्सरी', 'एलकेजी', 'यूकेजी', 'कक्षा 1', 'कक्षा 2', 'कक्षा 3', 'कक्षा 4', 'कक्षा 5', 'कक्षा 6', 'कक्षा 7', 'कक्षा 8'];
  const EXP_CATS = ['बिजली', 'किताबें / स्टेशनरी', 'मरम्मत / निर्माण', 'कार्यक्रम', 'किराया', 'वाहन', 'अन्य खर्च'];
  const INC_CATS = ['दान / अनुदान', 'किताब / ड्रेस बिक्री', 'अन्य आय'];
  let me = null, SCHOOL = { name: 'माँ सरस्वती विद्या मंदिर', place: 'परसा सरुआ चौक', phone: '', logo: '' };
  let DB, STAFF, ACC, EX; const ATT = {}; const PHOTO = {};
  let tab = 'sum';
  const ui = { rcCls: '', q: '', fq: '', sq: '', cls: '', st: 'active', feeCls: '', attDate: td(), attCls: '', draft: null, repMonth: td().slice(0, 7), repCls: '', exam: null, accMonth: td().slice(0, 7) };

  /* ---------------- helpers ---------------- */
  const classes = () => DB.classes && DB.classes.length ? DB.classes : DEF_CLASSES;
  const clsOpts = (sel, all) => (all ? `<option value="">सभी कक्षाएँ</option>` : '') + classes().map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
  function sessionStart() { const d = new Date(), m = +DB.start || 4; let y = d.getFullYear(); if (d.getMonth() + 1 < m) y--; return y + '-' + p2(m) + '-01'; }
  function sessionLabel() { const y = +sessionStart().slice(0, 4); return +DB.start === 1 ? String(y) : y + '-' + String(y + 1).slice(2); }
  function sessionMonths() { const [sy, sm] = sessionStart().split('-').map(Number); const d = new Date(); const o = []; let y = sy, m = sm; while (y < d.getFullYear() || (y === d.getFullYear() && m <= d.getMonth() + 1)) { o.push(y + '-' + p2(m)); if (++m > 12) { m = 1; y++; } } return o; }
  const monthName = k => MON[+k.slice(5) - 1] + ' ' + k.slice(0, 4);
  const stuList = (cls, st) => Object.values(DB.students).filter(s => (!cls || s.cls === cls) && (!st || (st === 'active' ? s.status !== 'left' : s.status === 'left'))).sort((a, b) => classes().indexOf(a.cls) - classes().indexOf(b.cls) || (+a.roll || 999) - (+b.roll || 999) || a.name.localeCompare(b.name));
  function fee(s) {
    const st = sessionStart(); let from = st; if (s.adm && s.adm > st) from = s.adm.slice(0, 8) + '01';
    let end = new Date(); if (s.status === 'left' && s.left) { const l = new Date(s.left); if (l < end) end = l; }
    const [fy, fm] = from.split('-').map(Number);
    const months = Math.max(0, (end.getFullYear() - fy) * 12 + (end.getMonth() + 1 - fm) + 1);
    const admFee = s.adm && s.adm >= st ? (+s.admFee || 0) : 0;
    const extra = (s.extra || []).filter(x => x.d >= st).reduce((a, x) => a + (+x.amt || 0), 0);
    const disc = +s.disc || 0;
    const monthly = months * Math.max(0, (+s.fee || 0) - disc);
    const payable = monthly + (+s.prev || 0) + admFee + extra;
    const paid = (s.pay || []).filter(p => p.d >= st).reduce((a, p) => a + (+p.amt || 0), 0);
    return { months, admFee, extra, monthly, disc, prev: +s.prev || 0, payable, paid, due: payable - paid };
  }
  const allPays = () => { const o = []; Object.values(DB.students).forEach(s => (s.pay || []).forEach(p => o.push([s, p]))); return o.sort((a, b) => b[1].d.localeCompare(a[1].d) || String(b[1].rc).localeCompare(String(a[1].rc))); };
  const grade = p => p >= 90 ? 'A+' : p >= 75 ? 'A' : p >= 60 ? 'B' : p >= 45 ? 'C' : p >= 33 ? 'D' : 'E';
  const save = file => pChanged(file);
  async function photoUrl(sid) {
    if (PHOTO[sid] !== undefined) return PHOTO[sid];
    const s = DB.students[sid]; if (!s || !s.photo) return PHOTO[sid] = '';
    const b = await pReadRaw('photos/' + sid + '.jpg'); return PHOTO[sid] = b ? 'data:image/jpeg;base64,' + b : '';
  }
  async function att(month) { if (!ATT[month]) { try { ATT[month] = await pLoad('attendance/' + month + '.json', { days: {} }); } catch (e) { ATT[month] = { days: {} }; toast(e.message); } } return ATT[month]; }

  /* ---------------- status ---------------- */
  PS.onStatus = s => {
    const el = $('#saveSt'); if (!el) return;
    el.innerHTML = { ok: '● सब सेव है', saving: '● सेव हो रहा है…', offline: '● इंटरनेट नहीं — फ़ोन में रखा है, इंटरनेट आते ही सेव होगा', conflict: '● दूसरे फ़ोन से भी बदलाव हुआ — <button class="btn btn-yel btn-sm" data-do="reload">ताज़ा करें</button>', error: '● सेव नहीं हुआ — <button class="btn btn-yel btn-sm" data-do="retry">फिर कोशिश करें</button>' }[s] || '';
    el.style.color = s === 'ok' ? '#9ee6b8' : '#ffd666';
  };

  /* ---------------- start ---------------- */
  const stop = html => { $('#app').innerHTML = `<section class="login">${html}</section>`; };
  (async () => {
    const u = M.sessGet();
    if (!u) { setTimeout(() => location.replace('admin.html'), 1200); return stop(`<h2 style="margin:0">पहले लॉग-इन करें</h2><p style="margin:0">छात्र प्रबंधन के लिए एडमिन पैनल में लॉग-इन करें।</p><a class="btn btn-red" href="admin.html">लॉग-इन पेज पर जाएँ</a>`); }
    try { const r = await M.loadAdminList(); me = r.list && (r.list.users || []).find(x => x.u === u); if (!me && r.list && r.fresh) { M.sessDel(); return stop(`<h2 style="margin:0">लॉग-इन फिर से करें</h2><p style="margin:0">यह यूज़र अब एडमिन सूची में नहीं है।</p><a class="btn btn-red" href="admin.html">लॉग-इन पेज पर जाएँ</a>`); } } catch (e) {}
    if (!me) me = { u, name: u };
    const liveDemo = await M.isLiveDemo();
    if (DEMO() && !liveDemo) return stop(`<h2 style="margin:0">GitHub टोकन नहीं जुड़ा</h2><p style="margin:0">इस फ़ोन/कंप्यूटर में अभी टोकन नहीं जुड़ा है। बाईं ओर के मेनू वाले एडमिन पैनल में <b>GitHub</b> खोलकर टोकन डालें, फिर यह पेज खोलें।</p><a class="btn btn-red" href="admin.html#github">GitHub में टोकन डालें</a>`);
    try { const s = await readSiteJSON('data/site.json'); SCHOOL = Object.assign(SCHOOL, s.school || {}); const T = s.theme || {}, r = document.documentElement.style; if (T.primary) r.setProperty('--p', T.primary); if (T.accent) r.setProperty('--a', T.accent); if (T.accent2) r.setProperty('--a2', T.accent2); } catch (e) {}
    try {
      let info = null; try { info = await gh('', {}, true); } catch (e) { if (!e.offline) throw e; }
      if (info && info.private === false) return stop(`<h2 style="margin:0">रिपॉज़िटरी प्राइवेट नहीं है</h2><p style="margin:0">"${esc(M.dataRepo().repo)}" Public है, इसलिए बच्चों की जानकारी सबको दिख सकती है। GitHub में उसकी <b>Settings → Change visibility → Private</b> करें, फिर यह पेज दोबारा खोलें।</p>`);
      [DB, STAFF, ACC, EX] = await Promise.all([pLoad('students.json', { v: 1, start: 4, classes: DEF_CLASSES.slice(), rc: 0, students: {} }), pLoad('staff.json', { staff: {} }), pLoad('accounts.json', { items: [] }), pLoad('exams.json', { exams: {} })]);
      DB.students = DB.students || {}; STAFF.staff = STAFF.staff || {}; ACC.items = ACC.items || []; EX.exams = EX.exams || {};
      if (DEMO() && liveDemo && !Object.keys(DB.students).length && !ls.get('msvm.demoWiped')) await seedDemo();
      const job = ls.get('msvm.job'); if (job) { ls.del('msvm.job'); await runJob(job); }
      await att(td().slice(0, 7));
      loadSigs().then(() => { if (tab === 'set') draw(); }).catch(() => {});
      draw(); PS.onStatus('ok'); pRetry();
    } catch (e) {
      stop(`<h2 style="margin:0">डेटा नहीं खुला</h2><p class="err" style="margin:0">${esc(e.message)}</p><p class="help" style="margin:0">GitHub में "${esc(M.dataRepo().repo)}" नाम की <b>Private</b> रिपॉज़िटरी बनाएँ (Add a README के साथ) और टोकन में उसे भी चुनें। नाम अलग रखा है तो नीचे लिखें।</p><form id="repoFix" style="display:grid;gap:10px"><label>प्राइवेट रिपॉज़िटरी का नाम<input name="r" value="${esc(M.dataRepo().repo)}" autocapitalize="none"></label><button class="btn btn-blue">सेव करके फिर कोशिश करें</button></form>`);
      $('#repoFix').onsubmit = ev => { ev.preventDefault(); ls.set(K.dataRepo, ev.target.r.value.trim() || 'msvm-data'); location.reload(); };
    }
  })();

  /* ---------------- shell ---------------- */
  const TABS = ['sum', 'stu', 'fee', 'att', 'exam', 'cert', 'staff', 'acc', 'rep', 'set'];
  let shellOn = false;
  function draw() {
    if (!shellOn) {
      shellOn = true; $('#app').className = '';
      $('#app').innerHTML = M.shell('manage', me, SCHOOL);
      $('#bar').innerHTML = `<div class="pub"><div class="wrap"><p>सत्र <b>${esc(sessionLabel())}</b> · <span class="save" id="saveSt"></span></p><button class="btn btn-yel" data-do="admit">+ नया प्रवेश</button><button class="btn btn-sm btn-ghost" data-do="pay">फीस जमा</button></div></div>`;
      PS.onStatus('ok');
      const go = M.bindShell(t => { if (!TABS.includes(t)) t = 'sum'; if (t !== tab) ui.exam = null; tab = t; draw(); scrollTo(0, 0); }, () => { M.sessDel(); location.href = 'admin.html'; });
      const t = location.hash.slice(1); tab = TABS.includes(t) ? t : 'sum';
    }
    M.markShell('manage', tab);
    $('#view').innerHTML = ({ sum: vSum, stu: vStu, fee: vFee, att: vAtt, exam: vExam, cert: vCert, staff: vStaff, acc: vAcc, rep: vRep, set: vSet })[tab]();
  }

  /* ======= GitHub टैब के "सारा टेस्ट डेटा जोड़ें / सारा डेटा हटाएँ" का दूसरा हिस्सा ======= */
  async function runJob(job) {
    if (job === 'seed') {
      if (Object.values(DB.students).some(s => s.demo)) { setTimeout(() => toast('टेस्ट डेटा पहले से जुड़ा है।', 5000), 300); return; }
      ls.del('msvm.demoWiped'); await seedDemo();
      setTimeout(() => toast('सारा टेस्ट डेटा जुड़ गया ✓ — छात्र, फीस, हाज़िरी, स्टाफ़, हिसाब सब देखें।', 6000), 300); return;
    }
    if (job !== 'wipe') return;
    // 1) बैकअप
    const attFiles = await listAttendance(); const attData = {};
    for (const f of attFiles) { try { attData[f] = (await att(f.slice(11, 18))).days; } catch (e) {} }
    let site = null; try { site = JSON.parse(ls.get('msvm.siteBak') || 'null'); } catch (e) {}
    download('msvm-backup-' + td() + '.json', JSON.stringify({ website: site, students: DB, staff: STAFF, accounts: ACC, exams: EX, attendance: attData }, null, 1), 'application/json');
    ls.del('msvm.siteBak');
    // 2) हटाना (छात्रों की फ़ोटो नहीं हटतीं)
    DB.students = {}; DB.rc = 0; DB.certs = []; DB.certNo = 0; STAFF.staff = {}; ACC.items = []; EX.exams = {};
    ['students.json', 'staff.json', 'accounts.json', 'exams.json'].forEach(save);
    for (const f of attFiles) { await pDelRaw(f); delete PS.files[f]; ls.del('msvm.p.' + f); }
    Object.keys(ATT).forEach(k => delete ATT[k]); await att(td().slice(0, 7));
    ls.set('msvm.demoWiped', '1');
    setTimeout(() => toast('सारा डेटा हट गया ✓ (फ़ोटो-वीडियो बचे हैं)। बैकअप फ़ाइल डाउनलोड हो गई है।', 7000), 300);
  }
  async function listAttendance() {
    if (DEMO()) return Object.keys(localStorage).filter(k => k.startsWith('msvm.demo.data:attendance/')).map(k => k.slice(15));
    try { const r = await gh('/contents/attendance', { allow404: true }, true); return (r || []).filter(x => x.type === 'file' && /\.json$/.test(x.name)).map(x => 'attendance/' + x.name); } catch (e) { return Object.keys(ATT).map(m => 'attendance/' + m + '.json'); }
  }

  /* ================= DEMO DATA ================= */
  async function seedDemo() {
    let r = 7; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const boys = ['आरव', 'विवेक', 'राहुल', 'मोहित', 'अंकित', 'रोहित', 'सचिन', 'अमन', 'करण', 'विकास', 'सूरज', 'गौरव', 'आदित्य', 'हर्ष', 'नितिन', 'अभिषेक', 'दीपक', 'सौरभ', 'प्रिंस', 'शिवम'];
    const girls = ['सिया', 'पूजा', 'अनन्या', 'नेहा', 'प्रिया', 'अंजलि', 'काजल', 'रिया', 'सोनी', 'खुशी', 'मुस्कान', 'राधा', 'सपना', 'निशा', 'ज्योति', 'आरती', 'दिव्या', 'साक्षी', 'तनु', 'पायल'];
    const sur = ['कुमार', 'सिंह', 'यादव', 'प्रसाद', 'गुप्ता', 'मिश्रा', 'शर्मा', 'राम', 'पासवान', 'महतो'];
    const fathers = ['रमेश', 'सुरेश', 'महेश', 'दिनेश', 'राजेश', 'मुकेश', 'गणेश', 'प्रकाश', 'विनोद', 'संतोष', 'अशोक', 'कमलेश', 'मनोज', 'अनिल', 'सुनील', 'राकेश'];
    const villages = ['परसा', 'सरुआ', 'रामपुर', 'बेलसंड', 'मधुबन', 'चकिया', 'शिवपुर'];
    const cl = classes(); const feeOf = c => /नर्सरी|एलकेजी|यूकेजी/.test(c) ? 300 : /कक्षा [12]$/.test(c) ? 350 : /कक्षा [345]$/.test(c) ? 400 : 500;
    const st0 = sessionStart(); const months = sessionMonths(); const now = td();
    DB.students = DB.students || {}; let sr = Object.values(DB.students).reduce((m, x) => Math.max(m, +x.sr || 0), 0); DB.rc = +DB.rc || 0;
    cl.forEach((c, ci) => {
      const n = ci < 3 ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const girl = rnd() < .48; const first = girl ? pick(girls) : pick(boys); const s2 = pick(sur); const fa = pick(fathers);
        const name = first + ' ' + (girl && s2 === 'कुमार' ? 'कुमारी' : s2); const father = fa + ' ' + (s2 === 'कुमार' || s2 === 'कुमारी' ? pick(['सिंह', 'यादव', 'प्रसाद']) : s2);
        const id = uid() + ci + k; const midJoin = rnd() < .15 && months.length > 3;
        const adm = midJoin ? months[Math.floor(months.length / 2)] + '-10' : st0;
        const age = 3 + ci; const by = +now.slice(0, 4) - age - 1;
        const fee = feeOf(c);
        const s = { id, sr: String(++sr), name, nameEn: romanize(name), father, fatherEn: romanize(father), mother: pick(['सुनीता', 'रीना', 'गीता', 'सरिता', 'कविता', 'मंजू', 'पूनम']) + ' देवी', cls: c, roll: String(k + 1), sex: girl ? 'लड़की' : 'लड़का', dob: by + '-' + p2(1 + Math.floor(rnd() * 12)) + '-' + p2(1 + Math.floor(rnd() * 27)), mob: '9' + String(Math.floor(100000000 + rnd() * 899999999)), aadhar: '', cat: pick(['सामान्य', 'पिछड़ा वर्ग (OBC)', 'पिछड़ा वर्ग (OBC)', 'अनुसूचित जाति (SC)']), rel: 'हिंदू', adm, prevSchool: '', admFee: adm >= st0 && (midJoin || ci < 3 || rnd() < .2) ? 500 : 0, fee, disc: rnd() < .1 ? 50 : 0, prev: rnd() < .15 ? 300 + Math.floor(rnd() * 4) * 100 : 0, addr: 'ग्राम ' + pick(villages), status: 'active', pay: [], demo: true };
        if (s.admFee) s.pay.push({ id: uid(), rc: 'R-' + String(++DB.rc).padStart(4, '0'), d: adm, amt: s.admFee, type: 'प्रवेश शुल्क', mode: 'नकद', note: '', by: 'डेमो' });
        const skip = rnd() < .35 ? 1 + Math.floor(rnd() * 3) : 0;
        months.filter(m => m >= adm.slice(0, 7)).slice(0, Math.max(0, months.filter(m => m >= adm.slice(0, 7)).length - skip)).forEach(m => { const d = m + '-' + p2(5 + Math.floor(rnd() * 10)); s.pay.push({ id: uid(), rc: 'R-' + String(++DB.rc).padStart(4, '0'), d: d > now ? now : d, amt: fee - s.disc, type: 'मासिक फीस', mode: rnd() < .3 ? 'UPI' : 'नकद', note: MON[+m.slice(5) - 1] + ' की फीस', by: 'डेमो' }); });
        DB.students[id] = s;
      }
    });
    // staff
    const tchr = [['राम प्रसाद सिंह', 'प्रधानाचार्य', 'प्रशासन', 15000], ['सुनीता देवी', 'सहायक शिक्षिका', 'हिंदी', 9000], ['अमित कुमार', 'सहायक शिक्षक', 'गणित', 9000], ['पूजा गुप्ता', 'सहायक शिक्षिका', 'अंग्रेज़ी', 8500], ['संजय मिश्रा', 'सहायक शिक्षक', 'सामाजिक विज्ञान', 8000], ['नेहा सिंह', 'सहायक शिक्षिका', 'विज्ञान', 8000], ['मोहन राम', 'चपरासी', '', 5000]];
    tchr.forEach(([n, post, sub, sal], i) => { const id = 'st' + uid() + i; const pay = months.filter(m => m < now.slice(0, 7) && !(i === 4 && m === months[months.length - 2])).map(m => ({ id: uid(), month: m, amt: sal, d: (() => { const [y, mm] = m.split('-').map(Number); return (mm === 12 ? y + 1 : y) + '-' + p2(mm === 12 ? 1 : mm + 1) + '-0' + (2 + i % 5); })(), mode: i % 2 ? 'बैंक' : 'नकद', note: '', by: 'डेमो' })); STAFF.staff[id] = { id, name: n, post, subject: sub, qual: '', mob: '98' + String(10000000 + i * 1234567).slice(0, 8), salary: sal, join: '2020-04-01', status: 'active', pay, demo: true }; });
    // accounts
    months.forEach((m, i) => { ACC.items.push({ id: uid(), type: 'out', cat: 'बिजली', amt: 1200 + (i % 3) * 200, d: m + '-12', note: MON[+m.slice(5) - 1] + ' का बिजली बिल', by: 'डेमो' }); if (i % 2 === 0) ACC.items.push({ id: uid(), type: 'out', cat: 'किताबें / स्टेशनरी', amt: 1500 + i * 150, d: m + '-18', note: 'चॉक, रजिस्टर, कॉपियाँ', by: 'डेमो' }); if (i % 3 === 1) ACC.items.push({ id: uid(), type: 'out', cat: 'मरम्मत / निर्माण', amt: 2500, d: m + '-22', note: 'बेंच और खिड़की की मरम्मत', by: 'डेमो' }); });
    ACC.items.push({ id: uid(), type: 'in', cat: 'दान / अनुदान', amt: 11000, d: months[Math.max(0, months.length - 3)] + '-15', note: 'ग्राम पंचायत से सहयोग', by: 'डेमो' });
    // attendance: this month and last month, Mon–Sat
    for (const m of months.slice(-2)) {
      const A = await att(m); const [y, mm] = m.split('-').map(Number); const days = new Date(y, mm, 0).getDate();
      for (let d = 1; d <= days; d++) { const ds = m + '-' + p2(d); if (ds > now || new Date(y, mm - 1, d).getDay() === 0) continue; A.days[ds] = {}; cl.forEach(c => { const r0 = {}; stuList(c, 'active').forEach(s => { if (s.adm <= ds) r0[s.id] = rnd() < .08 ? 'A' : rnd() < .03 ? 'L' : 'P'; }); A.days[ds][c] = r0; }); }
      save('attendance/' + m + '.json');
    }
    // exams
    ['कक्षा 1', 'कक्षा 5'].filter(c => cl.includes(c)).forEach(c => { const id = 'ex' + uid(); const subs = c === 'कक्षा 1' ? [{ n: 'हिंदी', max: 100 }, { n: 'गणित', max: 100 }, { n: 'अंग्रेज़ी', max: 50 }, { n: 'पर्यावरण', max: 100 }] : [{ n: 'हिंदी', max: 100 }, { n: 'अंग्रेज़ी', max: 100 }, { n: 'गणित', max: 100 }, { n: 'विज्ञान', max: 100 }, { n: 'सामाजिक विज्ञान', max: 100 }]; const marks = {}; stuList(c, 'active').forEach(s => { const lvl = .45 + rnd() * .5; marks[s.id] = subs.map(sb => String(Math.min(sb.max, Math.round(sb.max * (lvl + (rnd() - .5) * .2))))); }); EX.exams[id] = { id, name: 'अर्धवार्षिक परीक्षा', cls: c, date: months[Math.min(months.length - 1, 6)] + '-15', subs, marks, demo: true }; });
    ACC.items = ACC.items.filter(x => x.d <= now);
    Object.values(STAFF.staff).forEach(x => (x.pay || []).forEach(p => { if (p.d > now) p.d = now; }));
    ['students.json', 'staff.json', 'accounts.json', 'exams.json'].forEach(save);
    ls.del('msvm.demoWiped');
  }

  /* ================= SUMMARY ================= */
  function monthMoney(k) {
    const feeIn = allPays().filter(([, p]) => p.d.startsWith(k)).reduce((a, [, p]) => a + (+p.amt), 0);
    const otherIn = ACC.items.filter(x => x.type === 'in' && x.d.startsWith(k)).reduce((a, x) => a + (+x.amt), 0);
    const sal = Object.values(STAFF.staff).flatMap(s => s.pay || []).filter(p => (p.d || '').startsWith(k)).reduce((a, p) => a + (+p.amt), 0);
    const exp = ACC.items.filter(x => x.type === 'out' && x.d.startsWith(k)).reduce((a, x) => a + (+x.amt), 0);
    return { feeIn, otherIn, sal, exp, inc: feeIn + otherIn, out: sal + exp };
  }
  function vSum() {
    const act = stuList('', 'active'); const t = td(), mo = t.slice(0, 7);
    let today = 0, due = 0, boys = 0, girls = 0, sess = 0; const st0 = sessionStart();
    const pays = allPays(); pays.forEach(([, p]) => { if (p.d === t) today += +p.amt; if (p.d >= st0) sess += +p.amt; });
    const byCls = {}; classes().forEach(c => byCls[c] = { n: 0, b: 0, g: 0, paid: 0, due: 0 });
    Object.values(DB.students).forEach(s => {
      const f = fee(s); const c = byCls[s.cls] || (byCls[s.cls] = { n: 0, b: 0, g: 0, paid: 0, due: 0 });
      c.paid += f.paid; c.due += Math.max(0, f.due); due += Math.max(0, f.due);
      if (s.status !== 'left') { c.n++; if (s.sex === 'लड़का') { c.b++; boys++; } else if (s.sex === 'लड़की') { c.g++; girls++; } }
    });
    const day = (ATT[mo] && ATT[mo].days[t]) || {}; let P = 0, T = 0; Object.values(day).forEach(r => Object.values(r).forEach(v => { T++; if (v !== 'A') P++; }));
    const staffN = Object.values(STAFF.staff).filter(s => s.status !== 'left').length;
    const mm = monthMoney(mo);
    const rows = Object.entries(byCls).filter(([, c]) => c.n || c.paid || c.due);
    const tot = rows.reduce((a, [, c]) => { ['n', 'b', 'g', 'paid', 'due'].forEach(k => a[k] += c[k]); return a; }, { n: 0, b: 0, g: 0, paid: 0, due: 0 });
    const months = sessionMonths().slice(-8); const fv8 = months.map(k => pays.filter(([, p]) => p.d.startsWith(k)).reduce((a, [, p]) => a + (+p.amt), 0)); const mx = Math.max(1, ...fv8);
    // recent activity
    const actv = [];
    Object.values(DB.students).forEach(s => { if (s.adm) actv.push([s.adm, '#2f7bf5', `नया प्रवेश — ${s.name} (${s.cls})`]); });
    pays.slice(0, 12).forEach(([s, p]) => actv.push([p.d, '#16924a', `फीस जमा — ${s.name} ${rs(p.amt)}`]));
    Object.values(STAFF.staff).forEach(x => (x.pay || []).forEach(p => actv.push([p.d, '#f07b10', `वेतन — ${x.name} ${rs(p.amt)}`])));
    ACC.items.forEach(x => actv.push([x.d, x.type === 'in' ? '#16924a' : '#d32a1f', `${x.type === 'in' ? 'आय' : 'खर्च'} — ${x.cat} ${rs(x.amt)}`]));
    Object.values(EX.exams).forEach(e => actv.push([e.date, '#7a35c9', `परीक्षा — ${e.name} (${e.cls})${e.published ? ' · परिणाम वेबसाइट पर' : ''}`]));
    actv.sort((a, b) => String(b[0]).localeCompare(String(a[0])));
    const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
    return `<div class="kpis"><div class="kpi k1">${ic('M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6')}<span>कुल छात्र</span><b>${act.length}</b><small>लड़के ${boys} · लड़कियाँ ${girls}</small></div><div class="kpi k2">${ic('M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11l2 2 4-4')}<span>शिक्षक / स्टाफ़</span><b>${staffN}</b></div><div class="kpi k3">${ic('M5 4h14v17H5zM9 2v4M15 2v4M9 13l2 2 4-4')}<span>आज की हाज़िरी</span><b>${T ? Math.round(P * 100 / T) + '%' : '—'}</b><small>${T ? `${P} / ${T} उपस्थित` : 'आज अभी नहीं लगी'}</small></div><div class="kpi k4">${ic('M6 4h12M6 9h12M9 4c4 0 6 2 6 5s-2 5-6 5H7l7 7')}<span>इस सत्र में फीस जमा</span><b>${rs(sess)}</b></div></div>
    <div class="minis"><div><b class="paid">${rs(today)}</b><span>आज फीस जमा</span></div><div style="border-color:var(--a)"><b class="due">${rs(due)}</b><span>कुल बकाया फीस</span></div><div style="border-color:#16924a"><b>${rs(mm.inc)}</b><span>${MON[new Date().getMonth()]} की आय</span></div><div style="border-color:#f07b10"><b>${rs(mm.out)}</b><span>${MON[new Date().getMonth()]} का खर्च</span></div></div>
    ${act.length ? '' : `<section class="card"><h2>शुरुआत करें</h2><p style="margin-top:0">अभी कोई छात्र नहीं है। ऊपर <b>"+ नया प्रवेश"</b> से बच्चे जोड़ें। सिर्फ़ देखने के लिए नमूना डेटा चाहिए तो <b>GitHub</b> टैब में "सारा टेस्ट डेटा जोड़ें" दबाएँ।</p><button class="btn btn-red" data-do="admit">+ नया प्रवेश</button></section>`}
    <div class="dash2"><section class="card"><div class="cardhead"><h2 style="margin:0">महीनेवार फीस जमा</h2><span class="help">${rs(fv8.reduce((a, b) => a + b, 0))}</span></div><div class="vbars">${months.map((k, i) => `<div><small>${fv8[i] ? (fv8[i] >= 1000 ? (fv8[i] / 1000).toFixed(1) + 'k' : fv8[i]) : ''}</small><i style="height:${(fv8[i] / mx * 100).toFixed(1)}%"></i></div>`).join('')}</div><div class="vlabels">${months.map(k => `<span>${MON[+k.slice(5) - 1].slice(0, 3)}</span>`).join('')}</div></section>
    <section class="card"><h2>हाल की गतिविधियाँ</h2><ul class="acts">${actv.slice(0, 8).map(([d, c, tx]) => `<li><i style="background:${c}"></i><span>${esc(tx)}</span><small>${fd(d)}</small></li>`).join('') || '<li class="empty">अभी कुछ नहीं।</li>'}</ul></section></div>
    <section class="card"><h2>जल्दी करें</h2><div class="qact"><button class="btn btn-blue" data-do="admit">+ नया प्रवेश</button><button class="btn btn-red" data-do="pay">फीस जमा</button><a class="btn btn-line" href="#att">हाज़िरी लगाएँ</a><a class="btn btn-line" href="admin.html#notices">सूचना डालें</a><a class="btn btn-line" href="admin.html#homework">गृहकार्य डालें</a><a class="btn btn-line" href="#exam">अंक भरें</a></div></section>
    <section class="card"><h2>कक्षावार जानकारी</h2><div class="scroll"><table class="tbl stack"><thead><tr><th>कक्षा</th><th class="n">छात्र</th><th class="n">लड़के</th><th class="n">लड़कियाँ</th><th class="n">सत्र में जमा</th><th class="n">बकाया</th></tr></thead><tbody>${rows.map(([k, c]) => `<tr class="click" data-cls="${esc(k)}"><td><b>${esc(k)}</b></td><td class="n">${c.n}</td><td class="n">${c.b}</td><td class="n">${c.g}</td><td class="n paid">${rs(c.paid)}</td><td class="n ${c.due ? 'due' : ''}">${rs(c.due)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">कोई डेटा नहीं</td></tr>'}</tbody>${rows.length ? `<tfoot><tr><td>कुल</td><td class="n">${tot.n}</td><td class="n">${tot.b}</td><td class="n">${tot.g}</td><td class="n">${rs(tot.paid)}</td><td class="n due">${rs(tot.due)}</td></tr></tfoot>` : ''}</table></div><p class="help">किसी कक्षा पर दबाएँ तो उसके छात्र दिखेंगे।</p></section>`;
  }

  /* ================= REPORTS ================= */
  function vRep() {
    const ex = Object.values(EX.exams).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `<section class="card"><h2>रिपोर्ट डाउनलोड करें</h2><p class="help" style="margin-top:0">रिपोर्ट Excel (CSV) फ़ाइल में डाउनलोड होती है, जिसे Excel या Google Sheets में खोल सकते हैं।</p>
      <div class="filters" style="margin-bottom:14px"><label>कक्षा<select id="repC">${clsOpts('', 1)}</select></label><label>महीना<input type="month" id="repM" value="${td().slice(0, 7)}"></label><label>परीक्षा<select id="repE">${ex.map(e => `<option value="${esc(e.id)}">${esc(e.name)} — ${esc(e.cls)}</option>`).join('') || '<option value="">कोई परीक्षा नहीं</option>'}</select></label></div>
      <div class="tiles"><button class="tile k1" data-do="r1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zm-8 9c0-4 4-6 8-6s8 2 8 6"/></svg>छात्र सूची<small>नाम, माता-पिता, मोबाइल, बकाया</small></button><button class="tile k2" data-do="r2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h14v17H5zM9 2v4M15 2v4M9 13l2 2 4-4"/></svg>हाज़िरी रिपोर्ट<small>चुने महीने की, कक्षावार</small></button><button class="tile k3" data-do="r3"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 4h12M6 9h12M9 4c4 0 6 2 6 5s-2 5-6 5H7l7 7"/></svg>फीस रिपोर्ट<small>देय, जमा, बकाया</small></button><button class="tile k4" data-do="r4"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 4h10v5a5 5 0 01-10 0zM12 14v4M8 21h8"/></svg>परीक्षा परिणाम<small>अंक, प्रतिशत, ग्रेड, स्थान</small></button></div></section>`;
  }

  /* ================= STUDENTS ================= */
  function vStu() {
    const q = ui.q.toLowerCase();
    const list = stuList(ui.cls, ui.st).filter(s => nameMatch(q, [s.name, s.nameEn, s.father, s.fatherEn, s.mob, s.sr && 'sr' + s.sr, s.sr]));
    return `<section class="card"><div class="filters"><label>खोजें<input id="q" type="search" placeholder="नाम हिंदी या English में (जैसे आरव / Aarav), पिता, मोबाइल" value="${esc(ui.q)}"></label><label>कक्षा<select id="fCls">${clsOpts(ui.cls, 1)}</select></label><label>स्थिति<select id="fSt"><option value="active" ${ui.st === 'active' ? 'selected' : ''}>पढ़ रहे हैं</option><option value="left" ${ui.st === 'left' ? 'selected' : ''}>विद्यालय छोड़ चुके</option><option value="" ${ui.st === '' ? 'selected' : ''}>सभी</option></select></label></div>
    <div class="btnrow"><button class="btn btn-line btn-sm" data-do="csvStu">सूची डाउनलोड (Excel)</button>${ui.cls ? `<button class="btn btn-line btn-sm" data-do="idBulk">${esc(ui.cls)} के सभी ID कार्ड प्रिंट</button><button class="btn btn-line btn-sm" data-do="promote">अगली कक्षा में भेजें</button>` : '<span class="help">कक्षा चुनें तो ID कार्ड और "अगली कक्षा में भेजें" के बटन दिखेंगे।</span>'}</div>
    <p class="help">${list.length} छात्र</p>
    ${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>प्र.सं.</th><th>नाम</th><th>पिता</th><th>कक्षा</th><th>रोल</th><th>मोबाइल</th><th class="n">बकाया</th></tr></thead><tbody>${list.map(s => { const f = fee(s); return `<tr class="click" data-stu="${esc(s.id)}"><td>${esc(s.sr)}</td><td><b>${esc(s.name || s.nameEn)}</b>${s.status === 'left' ? ' <span class="badge">छोड़ा</span>' : ''}${s.nameEn && s.name ? `<span class="nm-en">${esc(s.nameEn)}</span>` : ''}</td><td>${esc(s.father || s.fatherEn)}</td><td>${esc(s.cls)}</td><td>${esc(s.roll)}</td><td>${esc(s.mob)}</td><td class="n ${f.due > 0 ? 'due' : 'paid'}">${f.due > 0 ? rs(f.due) : 'पूरा जमा'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">कोई छात्र नहीं मिला।</p>'}</section>`;
  }
  function checkStudent(s) {
    const f = $('#edForm'), today = td(), others = Object.values(DB.students).filter(x => x.id !== (s && s.id));
    const name = fv('name') || fv('nameEn'), father = fv('father') || fv('fatherEn');
    const dob = fv('dob'), adm = fv('adm'), mob = fv('mob'), ad = V.digits(fv('aadhar')), sr = fv('sr'), roll = fv('roll');
    const age = dob ? (new Date(adm || today) - new Date(dob)) / 31557600000 : 0;
    const num = k => { const v = fv(k); return v !== '' && (isNaN(+v) || +v < 0) ? 'सही रक़म लिखें (0 या उससे ज़्यादा)' : false; };
    const nameBad = v => /\d/.test(v) ? 'नाम में अंक (0-9) नहीं होने चाहिए' : v.replace(/\s/g, '').length < 2 ? 'पूरा नाम लिखें' : false;
    const dupAd = ad && others.find(x => V.digits(x.aadhar) === ad), dupSr = sr && others.find(x => String(x.sr) === sr), dupRoll = roll && others.find(x => x.status !== 'left' && x.cls === fv('cls') && String(x.roll) === roll);
    return V.showErrs(f, [
      ['name', !name ? 'छात्र का नाम लिखना ज़रूरी है' : nameBad(name)],
      ['father', !father ? 'पिता का नाम लिखना ज़रूरी है' : nameBad(father)],
      ['mother', fv('mother') && /\d/.test(fv('mother')) ? 'नाम में अंक नहीं होने चाहिए' : false],
      ['cls', !fv('cls') ? 'कक्षा चुनें' : false],
      ['sex', !fv('sex') ? 'लड़का या लड़की चुनें' : false],
      ['sr', !sr ? 'प्रवेश संख्या लिखें' : dupSr ? `यह प्रवेश संख्या पहले से ${dupSr.name} की है` : false],
      ['roll', roll && !/^\d{1,4}$/.test(roll) ? 'रोल नंबर सिर्फ़ अंकों में' : dupRoll ? `${fv('cls')} में रोल ${roll} पहले से ${dupRoll.name} का है` : false],
      ['dob', !dob ? 'जन्म तिथि चुनें' : dob > today ? 'जन्म तिथि आज के बाद की नहीं हो सकती' : age < 2 ? 'बच्चे की उम्र 2 साल से कम आ रही है — तिथि जाँचें' : age > 20 ? 'बच्चे की उम्र 20 साल से ज़्यादा आ रही है — तिथि जाँचें' : false],
      ['adm', !adm ? 'प्रवेश तिथि चुनें' : adm > today ? 'प्रवेश तिथि आज के बाद की नहीं हो सकती' : false],
      ['mob', !mob ? 'मोबाइल नंबर ज़रूरी है (फीस, हाज़िरी की सूचना के लिए)' : !V.mobOk(mob) ? 'सही 10 अंकों का मोबाइल नंबर लिखें (6, 7, 8 या 9 से शुरू)' : false],
      ['aadhar', ad && ad.length !== 12 ? `आधार में 12 अंक होते हैं, अभी ${ad.length} हैं` : ad && !V.aadhaarOk(ad) ? 'यह आधार नंबर ग़लत है — एक-एक अंक दोबारा जाँचें' : dupAd ? `यह आधार नंबर पहले से ${dupAd.name} (${dupAd.cls}) का है` : false],
      ['addr', fv('addr').length < 3 ? 'पता / गाँव लिखें' : false],
      ['admFee', num('admFee')], ['fee', num('fee')], ['prev', num('prev')],
      ['disc', num('disc') || (+fv('disc') > (+fv('fee') || 0) && +fv('disc') > 0 ? 'छूट मासिक फीस से ज़्यादा नहीं हो सकती' : false)]
    ], $('#edErr'));
  }
  function admitForm(s) {
    const isNew = !s; s = s || { cls: ui.cls || classes()[0], adm: td(), admFee: '', fee: '', prev: 0, sex: '', cat: '' };
    const nextSr = Object.values(DB.students).reduce((m, x) => Math.max(m, +x.sr || 0), 0) + 1;
    openEd(`<h2 style="margin:0">${isNew ? 'नया प्रवेश' : 'जानकारी बदलें'}</h2><p class="req-note"><b class="req">*</b> वाले खाने भरना ज़रूरी है।</p><div class="grid2">
      <label>कक्षा <b class="req">*</b><select name="cls">${clsOpts(s.cls)}</select></label><label>लिंग <b class="req">*</b><select name="sex">${['', 'लड़का', 'लड़की'].map(x => `<option ${x === s.sex ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
      <div class="namepair"><label>छात्र का नाम (हिंदी) <b class="req">*</b><input name="name" value="${esc(s.name)}" placeholder="जैसे: आरव कुमार"></label><button type="button" class="btn btn-line" data-x="tr1" title="हिंदी नाम से English बनाएँ">हिंदी → English</button><label>Student name (English)<input name="nameEn" value="${esc(s.nameEn)}" placeholder="e.g. Aarav Kumar" autocapitalize="words"></label></div>
      <div class="namepair"><label>पिता का नाम (हिंदी) <b class="req">*</b><input name="father" value="${esc(s.father)}"></label><button type="button" class="btn btn-line" data-x="tr2">हिंदी → English</button><label>Father's name (English)<input name="fatherEn" value="${esc(s.fatherEn)}" autocapitalize="words"></label></div><div class="grid2">
      <label>प्रवेश संख्या (S.R.) <b class="req">*</b><input name="sr" value="${esc(s.sr || (isNew ? nextSr : ''))}"></label><label>रोल नंबर<input name="roll" inputmode="numeric" value="${esc(s.roll)}"></label>
      <label>जन्म तिथि <b class="req">*</b><input type="date" name="dob" max="${td()}" value="${esc(s.dob)}"></label><label>माता का नाम<input name="mother" value="${esc(s.mother)}"></label>
      <label>मोबाइल (माता-पिता) <b class="req">*</b><input name="mob" inputmode="tel" data-v="mob" maxlength="14" placeholder="10 अंक, जैसे 9876543210" value="${esc(s.mob)}"></label><label>आधार नंबर (चाहें तो)<input name="aadhar" inputmode="numeric" data-v="aadhaar" maxlength="14" placeholder="1234 5678 9012" value="${esc(V.fmtAadhaar(s.aadhar))}"></label>
      <label>वर्ग<select name="cat">${['', 'सामान्य', 'पिछड़ा वर्ग (OBC)', 'अनुसूचित जाति (SC)', 'अनुसूचित जनजाति (ST)', 'अन्य'].map(x => `<option ${x === s.cat ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>धर्म<input name="rel" value="${esc(s.rel)}"></label>
      <label>प्रवेश तिथि <b class="req">*</b><input type="date" name="adm" max="${td()}" value="${esc(s.adm)}"></label><label>पिछला विद्यालय<input name="prevSchool" value="${esc(s.prevSchool)}"></label>
      <label>प्रवेश शुल्क (₹)<input name="admFee" type="number" min="0" inputmode="numeric" value="${esc(s.admFee)}"></label><label>मासिक फीस (₹)<input name="fee" type="number" min="0" inputmode="numeric" value="${esc(s.fee)}"></label>
      <label>मासिक छूट (₹)<input name="disc" type="number" min="0" inputmode="numeric" value="${esc(s.disc || '')}" placeholder="जैसे भाई-बहन की छूट"></label><label>पिछला बकाया (₹)<input name="prev" type="number" min="0" inputmode="numeric" value="${esc(s.prev)}"></label></div>
      <label>पता / गाँव <b class="req">*</b><textarea name="addr" rows="2">${esc(s.addr)}</textarea></label>
      ${PHOTO[s.id] ? `<img class="preview cp-prev" data-for="photo" src="${PHOTO[s.id]}" alt="">` : ''}<div class="phrow"><label>फ़ोटो (ID कार्ड के लिए)<input type="file" name="photo" accept="image/*" data-crop="id"></label>${PHOTO[s.id] ? `<button type="button" class="btn btn-line btn-sm" data-recrop="photo" data-src="${PHOTO[s.id]}">फ़ोटो सेट करें</button>` : ''}</div>
      <p class="err" id="edErr"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">${isNew ? 'प्रवेश करें' : 'सेव करें'}</button></div>`,
      async a => {
        if (a === 'tr1' || a === 'tr2') { const [h, e] = a === 'tr1' ? ['name', 'nameEn'] : ['father', 'fatherEn']; const v = fv(h); if (v) $('#edForm [name=' + e + ']').value = romanize(v); return; }
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        if (!checkStudent(s)) return;
        const n = Object.assign({}, s, { id: s.id || uid(), pay: s.pay || [], status: s.status || 'active' });
        ['name', 'nameEn', 'cls', 'sr', 'roll', 'sex', 'dob', 'father', 'fatherEn', 'mother', 'mob', 'aadhar', 'cat', 'rel', 'adm', 'prevSchool', 'addr'].forEach(k => n[k] = fv(k));
        n.mob = V.normMob(n.mob); n.aadhar = V.digits(n.aadhar);
        if (!n.name) n.name = n.nameEn; if (n.name && !n.nameEn && /[\u0900-\u097F]/.test(n.name)) n.nameEn = romanize(n.name); if (n.father && !n.fatherEn && /[\u0900-\u097F]/.test(n.father)) n.fatherEn = romanize(n.father);
        ['admFee', 'fee', 'prev', 'disc'].forEach(k => n[k] = +fv(k) || 0);
        const pin = $('#edForm [name=photo]'); const f = pin.files[0] || pin._crop;
        if (f) { try { $('#edErr').textContent = 'फ़ोटो सेव हो रही है…'; const r = await M.croppedFrom(pin); await pPutRaw('photos/' + n.id + '.jpg', r.b64); n.photo = true; PHOTO[n.id] = r.url; } catch (err) { $('#edErr').textContent = 'फ़ोटो सेव नहीं हुई: ' + err.message; return; } }
        DB.students[n.id] = n; save('students.json'); closeEd(); draw();
        if (isNew) { toast('प्रवेश हो गया।'); if (n.admFee > 0) payForm(n.id, 'प्रवेश शुल्क', n.admFee); }
      });
  }
  document.addEventListener('focusout', e => { const t = e.target; if (!t.closest || !t.closest('#edForm')) return; const pair = { name: 'nameEn', father: 'fatherEn' }[t.name]; if (!pair) return; const en = $('#edForm [name=' + pair + ']'); if (en && !en.value.trim() && /[\u0900-\u097F]/.test(t.value)) en.value = romanize(t.value.trim()); });
  async function stuView(id) {
    const s = DB.students[id]; if (!s) return; const f = fee(s);
    const info = [['प्रवेश संख्या', s.sr], ['कक्षा', s.cls], ['रोल', s.roll], ['लिंग', s.sex], ['पिता', [s.father, s.fatherEn].filter(Boolean).join(' / ')], ['माता', s.mother], ['जन्म तिथि', fd(s.dob)], ['मोबाइल', s.mob], ['आधार', V.fmtAadhaar(s.aadhar)], ['वर्ग', s.cat], ['प्रवेश तिथि', fd(s.adm)], ['पिछला विद्यालय', s.prevSchool], ['पता', s.addr], ['छोड़ने की तिथि', s.status === 'left' ? fd(s.left) : ''], ['TC संख्या', s.tcNo]].filter(x => x[1]);
    const mo = td().slice(0, 7); const A = await att(mo); let P = 0, T = 0; Object.values(A.days).forEach(d => { const v = d[s.cls] && d[s.cls][s.id]; if (v) { T++; if (v !== 'A') P++; } });
    const ph = await photoUrl(id);
    openEd(`<div class="sv-head">${ph ? `<img src="${ph}" alt="">` : ''}<div><h2 style="margin:0">${esc(s.name)} ${s.status === 'left' ? '<span class="badge">विद्यालय छोड़ा</span>' : ''}</h2>${s.nameEn ? `<b style="color:var(--p)">${esc(s.nameEn)}</b>` : ''}<p class="help" style="margin:0">${esc(s.cls)} · ${MON[new Date().getMonth()]} में हाज़िरी: ${T ? `${P}/${T} दिन (${Math.round(P * 100 / T)}%)` : '—'}</p></div></div>
      <table class="tbl"><tbody>${info.map(([k, v]) => `<tr><td style="color:var(--soft);width:9em">${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h3 style="margin:6px 0 0">फीस (सत्र ${esc(sessionLabel())})</h3>
      <table class="tbl"><tbody>${f.admFee ? `<tr><td>प्रवेश शुल्क</td><td class="n">${rs(f.admFee)}</td></tr>` : ''}<tr><td>मासिक फीस ${rs((+s.fee || 0) - f.disc)}${f.disc ? ` <small>(छूट ${rs(f.disc)})</small>` : ''} × ${f.months} महीने</td><td class="n">${rs(f.monthly)}</td></tr>${f.prev ? `<tr><td>पिछला बकाया</td><td class="n">${rs(f.prev)}</td></tr>` : ''}${(s.extra || []).filter(x => x.d >= sessionStart()).map(x => `<tr><td>${esc(x.t)} <small style="color:var(--soft)">${fd(x.d)}</small></td><td class="n">${rs(x.amt)}</td></tr>`).join('')}
        <tr><td><b>कुल देय</b></td><td class="n"><b>${rs(f.payable)}</b></td></tr><tr><td>कुल जमा</td><td class="n paid">− ${rs(f.paid)}</td></tr><tr><td><b>बकाया</b></td><td class="n ${f.due > 0 ? 'due' : 'paid'}"><b>${f.due >= 0 ? rs(f.due) : 'अग्रिम ' + rs(-f.due)}</b></td></tr></tbody></table>
      ${(s.pay || []).length ? `<table class="tbl"><tbody>${s.pay.slice().sort((a, b) => b.d.localeCompare(a.d)).map(p => `<tr><td>${fd(p.d)}<br><small style="color:var(--soft)">${esc(p.rc)} · ${esc(p.type)}</small></td><td class="n paid">${rs(p.amt)}</td><td class="n"><button type="button" class="btn btn-line btn-sm" data-x="rc" data-p="${esc(p.id)}">रसीद</button> <button type="button" class="btn btn-x btn-sm" data-x="delpay" data-p="${esc(p.id)}" aria-label="रसीद रद्द करें">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty" style="margin:0">अभी कोई फीस जमा नहीं।</p>'}
      <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-red" data-x="pay">फीस जमा</button><button type="button" class="btn btn-line" data-x="extra">अन्य शुल्क</button>${f.due > 0 && s.mob ? '<button type="button" class="btn btn-line" data-x="remind">बकाया याद दिलाएँ</button>' : ''}<button type="button" class="btn btn-line" data-x="edit">बदलें</button></div>
      <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-line btn-sm" data-x="id">ID कार्ड</button><button type="button" class="btn btn-line btn-sm" data-x="cert">सम्मान प्रमाण-पत्र</button><button type="button" class="btn btn-line btn-sm" data-x="rcard">रिपोर्ट कार्ड</button><button type="button" class="btn btn-line btn-sm" data-x="bona">अध्ययन प्रमाण-पत्र</button><button type="button" class="btn btn-line btn-sm" data-x="tc">TC</button>${s.status === 'left' ? '<button type="button" class="btn btn-line btn-sm" data-x="back">फिर से दाख़िला</button>' : '<button type="button" class="btn btn-line btn-sm" data-x="left">विद्यालय छोड़ा</button>'}<button type="button" class="btn btn-x btn-sm" data-x="del">हटाएँ</button><button type="button" class="btn btn-line btn-sm" data-x="close">बंद करें</button></div>`,
      (a, el) => {
        if (a === 'close') return closeEd();
        if (a === 'pay') return payForm(id);
        if (a === 'edit') return admitForm(s);
        if (a === 'rc') return receipt(id, el.dataset.p);
        if (a === 'extra') return extraForm(id);
        if (a === 'remind') { window.open(wa(s.mob, `नमस्ते, ${SCHOOL.name} की ओर से सूचना: ${s.name} (${s.cls}) की फीस ${rs(f.due)} बाकी है। कृपया जल्द जमा करें। धन्यवाद।`), '_blank', 'noopener'); return; }
        if (a === 'id') return printIds([s]);
        if (a === 'bona') return bonafide(s);
        if (a === 'cert') return certForm('merit', s.id);
        if (a === 'rcard') { closeEd(); return printReports([s]); }
        if (a === 'tc') return tcForm(s);
        if (a === 'delpay') { const p = s.pay.find(x => x.id === el.dataset.p); return confirmBox(`रसीद ${p.rc} (${rs(p.amt)}) रद्द की जाएगी।`, () => { s.pay = s.pay.filter(x => x.id !== p.id); save('students.json'); draw(); stuView(id); }, 'हाँ, रद्द करें'); }
        if (a === 'left') return openEd(`<h2 style="margin:0">विद्यालय छोड़ा — ${esc(s.name)}</h2><p style="margin:0">इस तारीख के बाद की मासिक फीस नहीं जुड़ेगी। पुराना बकाया दिखता रहेगा।</p><label>छोड़ने की तिथि<input type="date" name="left" value="${td()}"></label><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`, b => { if (b === 'cancel') return stuView(id); if (b !== 'save') return; s.status = 'left'; s.left = fv('left') || td(); save('students.json'); draw(); stuView(id); });
        if (a === 'back') { s.status = 'active'; delete s.left; save('students.json'); draw(); return stuView(id); }
        if (a === 'del') return confirmBox(`${s.name} का पूरा रिकॉर्ड (फीस सहित) हमेशा के लिए हट जाएगा। अगर बच्चा विद्यालय छोड़ गया है तो "विद्यालय छोड़ा" दबाएँ।`, () => { if (s.photo) pDelRaw('photos/' + id + '.jpg'); delete DB.students[id]; save('students.json'); draw(); });
      });
  }
  function promoteForm() {
    const from = ui.cls; const idx = classes().indexOf(from); const next = classes()[idx + 1];
    const list = stuList(from, 'active');
    openEd(`<h2 style="margin:0">अगली कक्षा में भेजें</h2><p style="margin:0">${esc(from)} के ${list.length} छात्र। जो पास हुए उन पर निशान रहने दें।</p>
      <label>किस कक्षा में<select name="to">${classes().map(c => `<option ${c === next ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__left">विद्यालय से विदा (आख़िरी कक्षा)</option></select></label>
      <div class="checks">${list.map(s => `<label class="chk"><input type="checkbox" name="p_${esc(s.id)}" checked> ${esc(s.name)}</label>`).join('')}</div>
      <label class="chk"><input type="checkbox" name="carry" checked> बकाया फीस नई कक्षा में "पिछला बकाया" बनकर जाए</label>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">भेजें</button></div>`,
      a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const to = fv('to'); const carry = fv('carry'); let n = 0;
        list.forEach(s => { if (!fv('p_' + s.id)) return; n++; if (to === '__left') { s.status = 'left'; s.left = td(); return; } if (carry) { const f = fee(s); s.prev = Math.max(0, f.due); s.extra = []; s.adm = s.adm && s.adm >= sessionStart() ? sessionStart() : s.adm; s.admFee = 0; } s.cls = to; s.roll = ''; });
        save('students.json'); closeEd(); draw(); toast(n + ' छात्र भेजे गए। रोल नंबर नए सिरे से भरें।', 4000);
      });
  }

  /* ================= FEES ================= */
  function vFee() {
    const rows = stuList(ui.feeCls, '').filter(s => nameMatch(ui.fq, [s.name, s.nameEn, s.father, s.fatherEn, s.mob])).map(s => [s, fee(s)]).filter(([s, f]) => s.status !== 'left' || f.due > 0).sort((a, b) => b[1].due - a[1].due);
    const due = rows.reduce((a, [, f]) => a + Math.max(0, f.due), 0), paid = rows.reduce((a, [, f]) => a + f.paid, 0), payable = rows.reduce((a, [, f]) => a + f.payable, 0);
    const pays = allPays().filter(([s]) => !ui.feeCls || s.cls === ui.feeCls);
    return `<div class="stats"><div><b>${rs(payable)}</b><span>कुल देय (इस सत्र)</span></div><div class="g"><b>${rs(paid)}</b><span>कुल जमा</span></div><div class="r"><b class="due">${rs(due)}</b><span>कुल बकाया</span></div><div class="y"><b>${rows.filter(([, f]) => f.due > 0).length}</b><span>जिनकी फीस बाकी है</span></div></div>
    <section class="card"><div class="filters"><label>खोजें (हिंदी / English)<input type="search" id="fq" data-no-hi value="${esc(ui.fq)}" placeholder="जैसे: राहुल / rahul"></label><label>कक्षा<select id="feeCls">${clsOpts(ui.feeCls, 1)}</select></label><button class="btn btn-red" data-do="pay">+ फीस जमा करें</button><button class="btn btn-line" data-do="bulkExtra">कक्षा पर शुल्क जोड़ें</button><button class="btn btn-line" data-do="csvDue">बकाया सूची डाउनलोड</button></div>
    <p class="help">सत्र ${fd(sessionStart())} से। देय = प्रवेश शुल्क + (मासिक फीस − छूट) × महीने + पिछला बकाया + अन्य शुल्क।</p>
    <div class="scroll"><table class="tbl stack"><thead><tr><th>नाम</th><th>कक्षा</th><th class="n">देय</th><th class="n">जमा</th><th class="n">बकाया</th><th></th></tr></thead><tbody>${rows.map(([s, f]) => `<tr><td><b class="lnk" data-stu="${esc(s.id)}">${esc(s.name)}</b><br><small style="color:var(--soft)">${esc(s.father)}</small></td><td>${esc(s.cls)}</td><td class="n">${rs(f.payable)}</td><td class="n paid">${rs(f.paid)}</td><td class="n ${f.due > 0 ? 'due' : 'paid'}">${f.due > 0 ? rs(f.due) : (f.due < 0 ? 'अग्रिम ' + rs(-f.due) : 'पूरा')}</td><td style="white-space:nowrap"><button class="btn btn-line btn-sm" data-do="pay" data-id="${esc(s.id)}">जमा</button>${f.due > 0 && s.mob ? ` <a class="btn btn-line btn-sm" target="_blank" rel="noopener" href="${esc(wa(s.mob, `नमस्ते, ${SCHOOL.name} की ओर से सूचना: ${s.name} (${s.cls}) की फीस ${rs(f.due)} बाकी है। कृपया जल्द जमा करें। धन्यवाद।`))}">याद दिलाएँ</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">कोई छात्र नहीं</td></tr>'}</tbody></table></div></section>
    <section class="card"><h2>हाल की रसीदें</h2>${pays.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>रसीद</th><th>तारीख</th><th>नाम</th><th>किसलिए</th><th class="n">राशि</th><th></th></tr></thead><tbody>${pays.slice(0, 40).map(([s, p]) => `<tr><td>${esc(p.rc)}</td><td>${fd(p.d)}</td><td>${esc(s.name)} <span class="badge">${esc(s.cls)}</span></td><td>${esc(p.type)}${p.mode ? ' · ' + esc(p.mode) : ''}</td><td class="n paid">${rs(p.amt)}</td><td><button class="btn btn-line btn-sm" data-do="rc" data-id="${esc(s.id)}" data-p="${esc(p.id)}">रसीद</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">अभी कोई फीस जमा नहीं हुई।</p>'}</section>`;
  }
  function extraForm(id) {
    const s = DB.students[id];
    openEd(`<h2 style="margin:0">अन्य शुल्क — ${esc(s.name)}</h2><p class="help" style="margin:0">जैसे परीक्षा शुल्क, ड्रेस, किताबें। यह बकाया में जुड़ जाएगा।</p><label>किसलिए *<input name="t" required placeholder="जैसे: परीक्षा शुल्क"></label><div class="grid2"><label>राशि (₹) *<input name="amt" type="number" min="1" required inputmode="numeric"></label><label>तारीख<input type="date" name="d" value="${td()}"></label></div><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">जोड़ें</button></div>`,
      a => { if (a === 'cancel') return stuView(id); if (a !== 'save') return; const amt = +fv('amt'); if (!fv('t') || !(amt > 0)) return; s.extra = (s.extra || []).concat({ id: uid(), t: fv('t'), amt, d: fv('d') || td() }); save('students.json'); draw(); stuView(id); });
  }
  function bulkExtraForm() {
    openEd(`<h2 style="margin:0">पूरी कक्षा पर शुल्क</h2><p class="help" style="margin:0">जैसे परीक्षा शुल्क — कक्षा के हर पढ़ रहे छात्र के बकाया में जुड़ेगा।</p><label>कक्षा<select name="cls">${clsOpts(ui.feeCls)}</select></label><label>किसलिए *<input name="t" required placeholder="जैसे: अर्धवार्षिक परीक्षा शुल्क"></label><div class="grid2"><label>राशि (₹) *<input name="amt" type="number" min="1" required inputmode="numeric"></label><label>तारीख<input type="date" name="d" value="${td()}"></label></div><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">जोड़ें</button></div>`,
      a => { if (a === 'cancel') return closeEd(); if (a !== 'save') return; const amt = +fv('amt'); if (!fv('t') || !(amt > 0)) return; const list = stuList(fv('cls'), 'active'); list.forEach(s => s.extra = (s.extra || []).concat({ id: uid(), t: fv('t'), amt, d: fv('d') || td() })); save('students.json'); closeEd(); draw(); toast(list.length + ' छात्रों पर शुल्क जुड़ा।'); });
  }
  function payForm(sid, type, amt) {
    const list = stuList('', 'active'); if (!list.length && !sid) { toast('पहले छात्र का प्रवेश करें।'); return; }
    const extra = sid && DB.students[sid] && DB.students[sid].status === 'left' ? [DB.students[sid]] : [];
    openEd(`<h2 style="margin:0">फीस जमा करें</h2>
      <label>छात्र खोजें (हिंदी / English)<input id="pFind" placeholder="जैसे: आरव या Aarav" autocomplete="off"></label>
      <label>छात्र<select name="sid" id="pSid">${sid ? '' : '<option value="">— छात्र चुनें —</option>'}${extra.concat(list).map(s => `<option value="${esc(s.id)}" ${s.id === sid ? 'selected' : ''}>${esc(s.name)}${s.nameEn ? ' (' + esc(s.nameEn) + ')' : ''} — ${esc(s.cls)}${s.father ? ' (' + esc(s.father) + ')' : ''}</option>`).join('')}</select></label><p id="pDue" style="margin:0"></p>
      <div class="grid2"><label>राशि (₹) *<input name="amt" id="pAmt" type="number" min="1" required inputmode="numeric" value="${esc(amt || '')}"></label><label>किसलिए<select name="type">${['मासिक फीस', 'प्रवेश शुल्क', 'पिछला बकाया', 'परीक्षा शुल्क', 'अन्य'].map(x => `<option ${x === (type || 'मासिक फीस') ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>तारीख<input type="date" name="d" value="${td()}" max="${td()}"></label><label>तरीका<select name="mode"><option>नकद</option><option>UPI</option><option>बैंक</option></select></label></div>
      <label>टिप्पणी<input name="note" placeholder="जैसे: नवंबर–दिसंबर की फीस"></label>
      <p class="err" id="edErr"></p><div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-red">जमा करें और रसीद बनाएँ</button></div>`,
      a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const s = DB.students[fv('sid')]; const v = +fv('amt');
        if (!s) { $('#edErr').textContent = 'छात्र चुनें।'; return; } if (!(v > 0)) { $('#edErr').textContent = 'राशि लिखें।'; return; }
        DB.rc = (+DB.rc || 0) + 1;
        const p = { id: uid(), rc: 'R-' + String(DB.rc).padStart(4, '0'), d: fv('d') || td(), amt: v, type: fv('type'), mode: fv('mode'), note: fv('note'), by: me.name };
        s.pay = (s.pay || []).concat(p); save('students.json'); draw(); receipt(s.id, p.id);
      });
    const sel = $('#pSid');
    const upd = () => { const s = DB.students[sel.value]; if (!s) { $('#pDue').textContent = ''; return; } const f = fee(s); $('#pDue').innerHTML = `बकाया: <b class="${f.due > 0 ? 'due' : 'paid'}">${rs(Math.max(0, f.due))}</b> · मासिक फीस ${rs((+s.fee || 0) - (+s.disc || 0))}`; if (!$('#pAmt').value) $('#pAmt').value = Math.max(0, Math.min(f.due, (+s.fee || 0) - (+s.disc || 0))) || s.fee || ''; };
    sel.addEventListener('change', () => { $('#pAmt').value = ''; upd(); }); upd();
    $('#pFind').addEventListener('input', e => { const q = e.target.value.trim(); const m = [...sel.options].find(o => o.value && DB.students[o.value] && nameMatch(q, [DB.students[o.value].name, DB.students[o.value].nameEn, DB.students[o.value].father, DB.students[o.value].fatherEn])); if (q && m) { sel.value = m.value; $('#pAmt').value = ''; upd(); } });
  }
  function receiptText(s, p) { const f = fee(s); return `${SCHOOL.name}\n${SCHOOL.place || ''}${SCHOOL.phone ? '\nफ़ोन: ' + SCHOOL.phone : ''}\n————————————\nफीस रसीद: ${p.rc}\nतारीख: ${fd(p.d)}\nछात्र: ${s.name}\nकक्षा: ${s.cls}${s.roll ? '  रोल: ' + s.roll : ''}${s.father ? '\nपिता: ' + s.father : ''}\n————————————\n${p.type}: ${rs(p.amt)} (${p.mode})${p.note ? '\nविवरण: ' + p.note : ''}\nशेष बकाया: ${rs(Math.max(0, f.due))}\n————————————\nधन्यवाद`; }
  function receipt(sid, pid) {
    const s = DB.students[sid]; const p = s && (s.pay || []).find(x => x.id === pid); if (!p) return; const t = receiptText(s, p); const f = fee(s);
    openEd(`<h2 style="margin:0">फीस रसीद</h2><pre class="rc">${esc(t)}</pre><div class="row"><button type="button" class="btn btn-line" data-x="close">बंद करें</button><button type="button" class="btn btn-line" data-x="print">प्रिंट</button><button type="button" class="btn btn-line" data-x="copy">कॉपी</button><a class="btn btn-blue" href="${esc(wa(s.mob, t))}" target="_blank" rel="noopener">WhatsApp पर भेजें</a></div>`,
      a => {
        if (a === 'close') closeEd();
        if (a === 'copy') navigator.clipboard.writeText(t).then(() => toast('कॉपी हो गया')).catch(() => toast('कॉपी नहीं हुआ'));
        if (a === 'print') printHTML(docHead() + `<div class="doc rcpt">${schoolHead()}<h3 class="dtitle">फीस रसीद</h3><table class="dt"><tr><td>रसीद संख्या</td><td><b>${esc(p.rc)}</b></td><td>तारीख</td><td>${fd(p.d)}</td></tr><tr><td>छात्र</td><td><b>${esc(s.name)}</b></td><td>कक्षा / रोल</td><td>${esc(s.cls)} / ${esc(s.roll || '—')}</td></tr><tr><td>पिता</td><td colspan="3">${esc(s.father)}</td></tr></table><table class="dt" style="margin-top:10px"><tr><th>विवरण</th><th class="n">राशि</th></tr><tr><td>${esc(p.type)}${p.note ? ' — ' + esc(p.note) : ''} (${esc(p.mode)})</td><td class="n"><b>${rs(p.amt)}</b></td></tr><tr><td>शेष बकाया</td><td class="n">${rs(Math.max(0, f.due))}</td></tr></table><div class="sign"><span>जमाकर्ता</span><span>प्राप्तकर्ता (${esc(p.by || '')})</span></div></div>`, 'रसीद ' + p.rc);
      });
  }

  /* ================= ATTENDANCE ================= */
  function vAtt() {
    if (!ui.attCls) ui.attCls = classes().find(c => stuList(c, 'active').length) || classes()[0];
    const mo = ui.attDate.slice(0, 7); const A = ATT[mo];
    if (!A) { att(mo).then(draw); return '<p class="empty card">लोड हो रहा है…</p>'; }
    const list = stuList(ui.attCls, 'active');
    const key = ui.attDate + '|' + ui.attCls;
    if (!ui.draft || ui.draft.k !== key) { const ex = A.days[ui.attDate] && A.days[ui.attDate][ui.attCls]; ui.draft = { k: key, r: ex ? Object.assign({}, ex) : {}, saved: !!ex }; }
    const r = ui.draft.r; const cnt = { P: 0, A: 0, L: 0 }; list.forEach(s => { if (r[s.id]) cnt[r[s.id]]++; });
    // monthly report
    if (!ui.repCls) ui.repCls = ui.attCls; const RM = ATT[ui.repMonth];
    let rep = '';
    if (!RM) { att(ui.repMonth).then(draw); rep = '<p class="empty">लोड हो रहा है…</p>'; }
    else {
      const days = Object.keys(RM.days).filter(d => RM.days[d][ui.repCls]).sort();
      const rows = stuList(ui.repCls, 'active').map(s => { let P = 0, Ab = 0, L = 0; days.forEach(d => { const v = RM.days[d][ui.repCls][s.id]; if (v === 'P') P++; else if (v === 'A') Ab++; else if (v === 'L') L++; }); const t = P + Ab + L; return { s, P, Ab, L, pct: t ? Math.round((P + L) * 100 / t) : null }; });
      rep = `<p class="help">${days.length} दिन हाज़िरी लगी।</p>${rows.length && days.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>नाम</th><th class="n">उपस्थित</th><th class="n">अनुपस्थित</th><th class="n">छुट्टी</th><th class="n">प्रतिशत</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.s.name)}</td><td class="n">${x.P}</td><td class="n">${x.Ab}</td><td class="n">${x.L}</td><td class="n ${x.pct !== null && x.pct < 75 ? 'due' : ''}">${x.pct === null ? '—' : x.pct + '%'}</td></tr>`).join('')}</tbody></table></div><p class="help">75% से कम हाज़िरी लाल रंग में।</p><button class="btn btn-line btn-sm" data-do="csvAtt">रिपोर्ट डाउनलोड</button>` : '<p class="empty">इस महीने का कोई रिकॉर्ड नहीं।</p>'}`;
    }
    return `<section class="card"><h2>हाज़िरी रजिस्टर</h2><div class="filters"><label>तारीख<input type="date" id="attDate" value="${esc(ui.attDate)}" max="${td()}"></label><label>कक्षा<select id="attCls">${clsOpts(ui.attCls)}</select></label></div>
      ${list.length ? `<p style="margin:12px 0 6px">${ui.draft.saved ? '<span class="badge" style="background:#d9f2e3;color:#1f7a4d">सेव है</span> ' : ''}<b class="paid">उपस्थित ${cnt.P}</b> · <b class="due">अनुपस्थित ${cnt.A}</b> · <b>छुट्टी ${cnt.L}</b> · बाकी ${list.length - cnt.P - cnt.A - cnt.L}</p>
      <table class="tbl"><tbody>${list.map(s => `<tr><td style="width:44px">${esc(s.roll)}</td><td>${esc(s.name)}</td><td class="n"><span class="seg" data-sid="${esc(s.id)}">${['P', 'A', 'L'].map(v => `<button type="button" data-v="${v}" class="${r[s.id] === v ? 'on' : ''}" aria-label="${{ P: 'उपस्थित', A: 'अनुपस्थित', L: 'छुट्टी' }[v]}">${{ P: 'उ', A: 'अ', L: 'छु' }[v]}</button>`).join('')}</span></td></tr>`).join('')}</tbody></table>
      <div class="stickybar"><button class="btn btn-line" data-do="allP">सब उपस्थित</button><button class="btn btn-blue" data-do="saveAtt">हाज़िरी सेव करें</button>${cnt.A ? '<button class="btn btn-line" data-do="absentWa">अनुपस्थित बच्चों के घर सूचना</button>' : ''}<span class="help">उ = उपस्थित, अ = अनुपस्थित, छु = छुट्टी</span></div>` : '<p class="empty">इस कक्षा में कोई छात्र नहीं है।</p>'}</section>
      <section class="card"><h2>मासिक रिपोर्ट</h2><div class="filters"><label>महीना<input type="month" id="repMonth" value="${esc(ui.repMonth)}"></label><label>कक्षा<select id="repCls">${clsOpts(ui.repCls)}</select></label></div>${rep}</section>`;
  }

  /* ================= EXAMS ================= */
  function examCalc(e) {
    const list = stuList(e.cls, '').filter(s => s.status !== 'left' || (e.marks || {})[s.id]);
    const tot = e.subs.reduce((a, s) => a + (+s.max || 0), 0);
    const rows = list.map(s => { const m = (e.marks || {})[s.id] || []; const filled = m.some(v => v !== '' && v != null); const sum = e.subs.reduce((a, _, i) => a + (+m[i] || 0), 0); const pct = tot ? Math.round(sum * 1000 / tot) / 10 : 0; const fail = e.subs.some((sb, i) => m[i] !== '' && m[i] != null && +m[i] < (+sb.max) * 0.33); return { s, m, sum, pct, filled, pass: filled && !fail, grade: filled ? (fail ? 'E' : grade(pct)) : '' }; });
    const ranked = rows.filter(r => r.filled).sort((a, b) => b.sum - a.sum); ranked.forEach((r, i) => r.rank = i && r.sum === ranked[i - 1].sum ? ranked[i - 1].rank : i + 1);
    return { rows, tot };
  }
  function vExam() {
    const e = ui.exam && EX.exams[ui.exam];
    if (e) {
      const { rows, tot } = examCalc(e); const filled = rows.filter(r => r.filled); const passN = filled.filter(r => r.pass).length;
      return `<section class="card"><div class="cardhead"><h2 style="margin:0">${esc(e.name)} <span class="badge">${esc(e.cls)}</span></h2><div class="btnrow" style="margin:0"><button class="btn btn-line btn-sm" data-do="exBack">← सभी परीक्षाएँ</button><button class="btn btn-line btn-sm" data-do="exEdit" data-id="${esc(e.id)}">बदलें</button></div></div>
        <p class="help">${fd(e.date)} · पूर्णांक ${tot} · हर विषय में 33% पर पास · ${filled.length}/${rows.length} के अंक भरे${filled.length ? ` · पास ${passN}, फेल ${filled.length - passN}` : ''}</p>
        ${rows.length ? `<div class="scroll"><table class="tbl" id="mk"><thead><tr><th>रोल</th><th>नाम</th>${e.subs.map(s => `<th class="n">${esc(s.n)}<br><small>/${esc(s.max)}</small></th>`).join('')}<th class="n">कुल</th><th class="n">%</th><th class="n">ग्रेड</th><th class="n">स्थान</th><th></th></tr></thead><tbody>${rows.map(r => `<tr data-sid="${esc(r.s.id)}"><td>${esc(r.s.roll)}</td><td style="white-space:nowrap">${esc(r.s.name)}</td>${e.subs.map((sb, i) => `<td class="n"><input class="mk" type="number" inputmode="numeric" min="0" max="${esc(sb.max)}" data-i="${i}" value="${esc(r.m[i] ?? '')}" aria-label="${esc(r.s.name)} ${esc(sb.n)}"></td>`).join('')}<td class="n"><b>${r.filled ? r.sum : '—'}</b></td><td class="n">${r.filled ? r.pct : '—'}</td><td class="n ${r.filled && !r.pass ? 'due' : ''}">${r.grade || '—'}</td><td class="n">${r.rank || '—'}</td><td>${r.filled ? `<button class="btn btn-line btn-sm" data-do="ms" data-id="${esc(r.s.id)}">अंकपत्र</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
        <div class="stickybar"><button class="btn btn-blue" data-do="saveMk">अंक सेव करें</button><button class="btn btn-line" data-do="msAll">सभी अंकपत्र प्रिंट</button><button class="btn btn-line" data-do="certTopEx">टॉप 3 प्रमाण-पत्र</button>${e.published ? `<button class="btn btn-line" data-do="pubRes">वेबसाइट पर परिणाम अपडेट करें</button><button class="btn btn-x" data-do="unpubRes">वेबसाइट से हटाएँ</button>` : `<button class="btn btn-red" data-do="pubRes">वेबसाइट पर परिणाम प्रकाशित करें</button>`}</div>
        <p class="help">${e.published ? '✓ यह परिणाम वेबसाइट पर है — अभिभावक रोल नंबर डालकर देख सकते हैं।' : 'प्रकाशित करने पर अभिभावक वेबसाइट पर रोल नंबर डालकर अपने बच्चे का परिणाम देख सकेंगे (नाम, पिता का नाम और अंक दिखेंगे)।'}</p>` : '<p class="empty">इस कक्षा में कोई छात्र नहीं है।</p>'}</section>`;
    }
    const ex = Object.values(EX.exams).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `<section class="card"><div class="cardhead"><h2 style="margin:0">परीक्षा और परिणाम</h2><button class="btn btn-red" data-do="exNew">+ नई परीक्षा</button></div><p class="help">परीक्षा बनाएँ, अंक भरें; कुल, प्रतिशत, ग्रेड और स्थान अपने-आप बनेंगे। अंकपत्र प्रिंट करें या परिणाम वेबसाइट पर डालें।</p>
      ${ex.length ? `<div class="cards">${ex.map(e => { const { rows } = examCalc(e); const f = rows.filter(r => r.filled).length; return `<button type="button" class="ecard" data-do="exOpen" data-id="${esc(e.id)}"><h3>${esc(e.name)}</h3><p><span class="badge">${esc(e.cls)}</span> ${fd(e.date)} ${e.published ? '<span class="badge" style="background:#d9f2e3;color:#1f7a4d">वेबसाइट पर</span>' : ''}</p><p class="help" style="margin:0">${e.subs.length} विषय · ${f}/${rows.length} के अंक भरे</p></button>`; }).join('')}</div>` : '<p class="empty">अभी कोई परीक्षा नहीं बनाई गई।</p>'}</section>`;
  }
  function examForm(e) {
    const isNew = !e; e = e || { cls: classes()[0], date: td(), subs: [{ n: 'हिंदी', max: 100 }, { n: 'अंग्रेज़ी', max: 100 }, { n: 'गणित', max: 100 }, { n: 'पर्यावरण / विज्ञान', max: 100 }, { n: 'सामाजिक विज्ञान', max: 100 }] };
    openEd(`<h2 style="margin:0">${isNew ? 'नई परीक्षा' : 'परीक्षा बदलें'}</h2><label>परीक्षा का नाम *<input name="name" required value="${esc(e.name)}" placeholder="जैसे: अर्धवार्षिक परीक्षा"></label>
      <div class="grid2"><label>कक्षा<select name="cls" ${isNew ? '' : 'disabled'}>${clsOpts(e.cls)}</select></label><label>तारीख<input type="date" name="date" value="${esc(e.date)}"></label></div>
      <label>विषय और पूर्णांक — हर लाइन में एक, जैसे "हिंदी : 100"<textarea name="subs" rows="6">${esc(e.subs.map(s => s.n + ' : ' + s.max).join('\n'))}</textarea></label>
      <p class="err" id="edErr"></p><div class="row">${isNew ? '' : '<button type="button" class="btn btn-x" data-x="del">हटाएँ</button>'}<button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      a => {
        if (a === 'del') return confirmBox(`"${e.name}" और उसके सारे अंक हटा दिए जाएँगे।`, async () => { if (e.published) await unpublish(e).catch(() => {}); delete EX.exams[e.id]; save('exams.json'); ui.exam = null; draw(); });
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const name = fv('name'); const subs = fv('subs').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = l.split(/[:：=]/); return { n: m[0].trim(), max: +(m[1] || 100) || 100 }; }).filter(s => s.n);
        if (!name || !subs.length) { $('#edErr').textContent = 'नाम और कम से कम एक विषय लिखें।'; return; }
        const old = e.subs || []; const marks = {}; for (const k in e.marks || {}) marks[k] = subs.map(sb => { const i = old.findIndex(o => o.n === sb.n); return i >= 0 ? e.marks[k][i] : ''; });
        const n = Object.assign({}, e, { id: e.id || uid(), name, cls: isNew ? fv('cls') : e.cls, date: fv('date'), subs, marks });
        EX.exams[n.id] = n; save('exams.json'); ui.exam = n.id; closeEd(); draw();
      });
  }
  function resultJSON(e) {
    const { rows, tot } = examCalc(e);
    return { id: e.id, name: e.name, cls: e.cls, date: e.date, session: sessionLabel(), total: tot, subs: e.subs, rows: rows.filter(r => r.filled && r.s.roll).map(r => ({ roll: String(r.s.roll), name: r.s.name, nameEn: r.s.nameEn || '', father: r.s.father || '', m: r.m.map(v => v === '' || v == null ? '' : +v), total: r.sum, pct: r.pct, grade: r.grade, rank: r.rank, pass: r.pass })) };
  }
  async function publishResult(e) {
    const R = resultJSON(e); const missing = examCalc(e).rows.filter(r => r.filled && !r.s.roll).length;
    let idx = null; try { idx = await readSiteJSON('data/results/index.json'); } catch (err) {} idx = idx || { exams: [] };
    idx.exams = (idx.exams || []).filter(x => x.id !== e.id); idx.exams.unshift({ id: e.id, name: e.name, cls: e.cls, date: e.date });
    await commit([{ path: 'data/results/' + e.id + '.json', content: JSON.stringify(R) }, { path: 'data/results/index.json', content: JSON.stringify(idx, null, 1) + '\n' }], 'परिणाम प्रकाशित: ' + e.name + ' ' + e.cls);
    e.published = true; save('exams.json');
    return missing;
  }
  async function unpublish(e) {
    let idx = null; try { idx = await readSiteJSON('data/results/index.json'); } catch (err) {} idx = idx || { exams: [] };
    idx.exams = (idx.exams || []).filter(x => x.id !== e.id);
    await commit([{ path: 'data/results/' + e.id + '.json', remove: true }, { path: 'data/results/index.json', content: JSON.stringify(idx, null, 1) + '\n' }], 'परिणाम हटाया: ' + e.name);
    e.published = false; save('exams.json');
  }

  /* ================= STAFF ================= */
  function salaryStatus(st) { const months = sessionMonths().filter(k => !st.join || k >= st.join.slice(0, 7)); const paidM = new Set((st.pay || []).map(p => p.month)); return { months, unpaid: st.status === 'left' ? [] : months.filter(k => !paidM.has(k) && k < td().slice(0, 7)) }; }
  function vStaff() {
    const all = Object.values(STAFF.staff).sort((a, b) => (a.status === 'left') - (b.status === 'left') || a.name.localeCompare(b.name));
    const list = all.filter(s => nameMatch(ui.sq, [s.name, s.post, s.subject, s.mob]));
    const mo = td().slice(0, 7); const monthTotal = all.filter(s => s.status !== 'left').reduce((a, s) => a + (+s.salary || 0), 0);
    const paidThis = all.flatMap(s => s.pay || []).filter(p => p.month === mo).reduce((a, p) => a + (+p.amt), 0);
    return `<div class="stats"><div><b>${all.filter(s => s.status !== 'left').length}</b><span>स्टाफ़</span></div><div class="y"><b>${rs(monthTotal)}</b><span>हर महीने का कुल वेतन</span></div><div class="g"><b>${rs(paidThis)}</b><span>${MON[new Date().getMonth()]} का वेतन दिया</span></div></div>
      <section class="card"><div class="cardhead"><h2 style="margin:0">स्टाफ़ और वेतन</h2><button class="btn btn-red" data-do="stNew">+ नया स्टाफ़</button></div><p class="help">शिक्षक, चपरासी, ड्राइवर आदि। वेतन देने पर पर्ची बनती है और खर्च में अपने-आप जुड़ता है।</p>${all.length > 3 ? `<label class="lsearch">खोजें (हिंदी / English)<input type="search" id="sq" data-no-hi value="${esc(ui.sq)}" placeholder="जैसे: सुनीता / sunita"></label>` : ''}
      ${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>नाम</th><th>पद</th><th>मोबाइल</th><th class="n">वेतन</th><th>बाकी महीने</th><th></th></tr></thead><tbody>${list.map(s => { const st = salaryStatus(s); return `<tr><td><b>${esc(s.name)}</b>${s.status === 'left' ? ' <span class="badge">छोड़ा</span>' : ''}</td><td>${esc(s.post)}</td><td>${esc(s.mob)}</td><td class="n">${rs(s.salary)}</td><td class="${st.unpaid.length ? 'due' : 'paid'}">${st.unpaid.length ? st.unpaid.map(k => MON[+k.slice(5) - 1].slice(0, 4)).join(', ') : 'कोई नहीं'}</td><td style="white-space:nowrap"><button class="btn btn-line btn-sm" data-do="salPay" data-id="${esc(s.id)}">वेतन दें</button> <button class="btn btn-line btn-sm" data-do="stView" data-id="${esc(s.id)}">देखें</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">अभी कोई स्टाफ़ नहीं जोड़ा गया।</p>'}</section>`;
  }
  function staffForm(s) {
    const isNew = !s; s = s || { join: td() };
    openEd(`<h2 style="margin:0">${isNew ? 'नया स्टाफ़' : 'जानकारी बदलें'}</h2><p class="req-note"><b class="req">*</b> वाले खाने भरना ज़रूरी है।</p><div class="grid2"><label>नाम <b class="req">*</b><input name="name" value="${esc(s.name)}"></label><label>पद <b class="req">*</b><input name="post" value="${esc(s.post)}" placeholder="जैसे: सहायक शिक्षक"></label><label>विषय<input name="subject" value="${esc(s.subject)}"></label><label>योग्यता<input name="qual" value="${esc(s.qual)}"></label><label>मोबाइल <b class="req">*</b><input name="mob" inputmode="tel" data-v="mob" maxlength="14" placeholder="10 अंक" value="${esc(s.mob)}"></label><label>मासिक वेतन (₹) <b class="req">*</b><input name="salary" type="number" min="0" inputmode="numeric" value="${esc(s.salary)}"></label><label>नियुक्ति तिथि <b class="req">*</b><input type="date" name="join" value="${esc(s.join)}"></label><label>बैंक खाता / UPI<input name="bank" value="${esc(s.bank)}"></label></div><label>पता<textarea name="addr" rows="2">${esc(s.addr)}</textarea></label>
      <p class="err" id="edErr"></p><div class="row">${isNew ? '' : `<button type="button" class="btn btn-line" data-x="${s.status === 'left' ? 'back' : 'left'}">${s.status === 'left' ? 'फिर से जोड़ें' : 'नौकरी छोड़ी'}</button><button type="button" class="btn btn-x" data-x="del">हटाएँ</button>`}<button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      a => {
        if (a === 'cancel') return closeEd();
        if (a === 'left' || a === 'back') { s.status = a === 'left' ? 'left' : 'active'; save('staff.json'); closeEd(); draw(); return; }
        if (a === 'del') return confirmBox(`${s.name} और उनके वेतन का रिकॉर्ड हट जाएगा।`, () => { delete STAFF.staff[s.id]; save('staff.json'); draw(); });
        if (a !== 'save') return; const name = fv('name'), sal = fv('salary');
        if (!V.showErrs($('#edForm'), [['name', !name ? 'नाम लिखना ज़रूरी है' : /\d/.test(name) ? 'नाम में अंक नहीं होने चाहिए' : false], ['post', !fv('post') ? 'पद लिखें (जैसे सहायक शिक्षक)' : false], ['mob', !fv('mob') ? 'मोबाइल नंबर ज़रूरी है' : !V.mobOk(fv('mob')) ? 'सही 10 अंकों का मोबाइल नंबर लिखें' : false], ['salary', sal === '' ? 'मासिक वेतन लिखें' : isNaN(+sal) || +sal < 0 ? 'सही रक़म लिखें' : false], ['join', !fv('join') ? 'नियुक्ति तिथि चुनें' : fv('join') > td() ? 'तिथि आज के बाद की नहीं हो सकती' : false]], $('#edErr'))) return;
        const n = Object.assign({}, s, { id: s.id || uid(), pay: s.pay || [], status: s.status || 'active' });
        ['name', 'post', 'subject', 'qual', 'mob', 'join', 'bank', 'addr'].forEach(k => n[k] = fv(k)); n.mob = V.normMob(n.mob); n.salary = +fv('salary') || 0;
        STAFF.staff[n.id] = n; save('staff.json'); closeEd(); draw();
      });
  }
  function salForm(id) {
    const s = STAFF.staff[id]; const st = salaryStatus(s); const pre = st.unpaid[0] || td().slice(0, 7);
    openEd(`<h2 style="margin:0">वेतन दें — ${esc(s.name)}</h2>${st.unpaid.length ? `<p class="due" style="margin:0">बाकी: ${st.unpaid.map(monthName).join(', ')}</p>` : ''}<div class="grid2"><label>किस महीने का<input type="month" name="month" value="${pre}"></label><label>राशि (₹) *<input name="amt" type="number" min="1" required inputmode="numeric" value="${esc(s.salary)}"></label><label>तारीख<input type="date" name="d" value="${td()}"></label><label>तरीका<select name="mode"><option>नकद</option><option>UPI</option><option>बैंक</option></select></label></div><label>टिप्पणी<input name="note" placeholder="जैसे: 2 दिन की छुट्टी कटी"></label>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-red">वेतन दें और पर्ची बनाएँ</button></div>`,
      a => { if (a === 'cancel') return closeEd(); if (a !== 'save') return; const amt = +fv('amt'); if (!(amt > 0)) return; const p = { id: uid(), month: fv('month') || td().slice(0, 7), amt, d: fv('d') || td(), mode: fv('mode'), note: fv('note'), by: me.name }; s.pay = (s.pay || []).concat(p); save('staff.json'); draw(); slip(s, p); });
  }
  function staffView(id) {
    const s = STAFF.staff[id]; const pays = (s.pay || []).slice().sort((a, b) => b.month.localeCompare(a.month));
    openEd(`<h2 style="margin:0">${esc(s.name)}</h2><table class="tbl"><tbody>${[['पद', s.post], ['विषय', s.subject], ['योग्यता', s.qual], ['मोबाइल', s.mob], ['वेतन', rs(s.salary)], ['नियुक्ति', fd(s.join)], ['बैंक / UPI', s.bank], ['पता', s.addr]].filter(x => x[1]).map(([k, v]) => `<tr><td style="color:var(--soft);width:8em">${k}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
      <h3 style="margin:6px 0 0">दिया गया वेतन</h3>${pays.length ? `<table class="tbl"><tbody>${pays.map(p => `<tr><td>${monthName(p.month)}<br><small style="color:var(--soft)">${fd(p.d)} · ${esc(p.mode)}</small></td><td class="n paid">${rs(p.amt)}</td><td class="n"><button type="button" class="btn btn-line btn-sm" data-x="slip" data-p="${esc(p.id)}">पर्ची</button> <button type="button" class="btn btn-x btn-sm" data-x="delp" data-p="${esc(p.id)}" aria-label="हटाएँ">×</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty" style="margin:0">अभी कोई वेतन नहीं दिया।</p>'}
      <div class="row"><button type="button" class="btn btn-line" data-x="edit">बदलें</button><button type="button" class="btn btn-red" data-x="pay">वेतन दें</button><button type="button" class="btn btn-line" data-x="close">बंद करें</button></div>`,
      (a, el) => { if (a === 'close') closeEd(); if (a === 'edit') staffForm(s); if (a === 'pay') salForm(id); if (a === 'slip') slip(s, s.pay.find(p => p.id === el.dataset.p)); if (a === 'delp') confirmBox('यह वेतन-भुगतान रद्द होगा।', () => { s.pay = s.pay.filter(p => p.id !== el.dataset.p); save('staff.json'); draw(); staffView(id); }, 'हाँ, रद्द करें'); });
  }
  function slip(s, p) {
    const html = () => docHead() + `<div class="doc rcpt">${schoolHead()}<h3 class="dtitle">वेतन पर्ची — ${monthName(p.month)}</h3><table class="dt"><tr><td>नाम</td><td><b>${esc(s.name)}</b></td><td>पद</td><td>${esc(s.post)}</td></tr><tr><td>तारीख</td><td>${fd(p.d)}</td><td>तरीका</td><td>${esc(p.mode)}</td></tr></table><table class="dt" style="margin-top:10px"><tr><th>विवरण</th><th class="n">राशि</th></tr><tr><td>मूल वेतन</td><td class="n">${rs(s.salary)}</td></tr>${+p.amt !== +s.salary ? `<tr><td>कटौती / अतिरिक्त${p.note ? ' — ' + esc(p.note) : ''}</td><td class="n">${rs(p.amt - s.salary)}</td></tr>` : ''}<tr><td><b>कुल भुगतान</b></td><td class="n"><b>${rs(p.amt)}</b></td></tr></table><div class="sign"><span>प्राप्तकर्ता के हस्ताक्षर</span>${sig('प्रधानाचार्य', 'p')}</div></div>`;
    openEd(`<h2 style="margin:0">वेतन पर्ची</h2><p style="margin:0">${esc(s.name)} — ${monthName(p.month)}: <b class="paid">${rs(p.amt)}</b></p><div class="row"><button type="button" class="btn btn-line" data-x="close">बंद करें</button><button type="button" class="btn btn-blue" data-x="print">प्रिंट</button>${s.mob ? `<a class="btn btn-line" target="_blank" rel="noopener" href="${esc(wa(s.mob, `${SCHOOL.name}\n${monthName(p.month)} का वेतन: ${rs(p.amt)}\nतारीख: ${fd(p.d)} (${p.mode})`))}">WhatsApp</a>` : ''}</div>`, a => { if (a === 'close') closeEd(); if (a === 'print') printWith(html, 'वेतन पर्ची'); });
  }

  /* ================= ACCOUNTS ================= */
  function vAcc() {
    const k = ui.accMonth; const mm = monthMoney(k);
    const items = ACC.items.filter(x => x.d.startsWith(k)).sort((a, b) => b.d.localeCompare(a.d));
    const sess = sessionMonths().map(monthMoney).reduce((a, x) => ({ inc: a.inc + x.inc, out: a.out + x.out }), { inc: 0, out: 0 });
    const byCat = {}; items.filter(x => x.type === 'out').forEach(x => byCat[x.cat] = (byCat[x.cat] || 0) + (+x.amt)); if (mm.sal) byCat['वेतन'] = mm.sal;
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]); const cmax = Math.max(1, ...cats.map(c => c[1]));
    return `<div class="stats"><div class="g"><b>${rs(mm.inc)}</b><span>${monthName(k)} की आय</span></div><div class="r"><b>${rs(mm.out)}</b><span>${monthName(k)} का खर्च</span></div><div class="${mm.inc - mm.out >= 0 ? 'g' : 'r'}"><b>${rs(mm.inc - mm.out)}</b><span>इस महीने बचत</span></div><div class="y"><b>${rs(sess.inc - sess.out)}</b><span>पूरे सत्र की बचत</span></div></div>
      <section class="card"><div class="filters"><label>महीना<input type="month" id="accMonth" value="${esc(k)}"></label><button class="btn btn-red" data-do="accNew" data-t="out">+ खर्च लिखें</button><button class="btn btn-line" data-do="accNew" data-t="in">+ अन्य आय लिखें</button><button class="btn btn-line" data-do="csvAcc">महीने का हिसाब डाउनलोड</button></div>
      <table class="tbl" style="margin-top:14px"><tbody><tr><td>फीस से आय (अपने-आप)</td><td class="n paid">${rs(mm.feeIn)}</td></tr><tr><td>अन्य आय</td><td class="n paid">${rs(mm.otherIn)}</td></tr><tr><td>वेतन (अपने-आप)</td><td class="n due">${rs(mm.sal)}</td></tr><tr><td>अन्य खर्च</td><td class="n due">${rs(mm.exp)}</td></tr></tbody></table>
      ${cats.length ? `<h3 style="margin-top:18px">खर्च कहाँ हुआ</h3>${cats.map(([c, v]) => `<div class="mbar"><span style="width:auto">${esc(c)}</span><div><i style="width:${(v / cmax * 100).toFixed(1)}%;background:var(--a)"></i></div><b>${rs(v)}</b></div>`).join('')}` : ''}</section>
      <section class="card"><h2>लेन-देन (${monthName(k)})</h2>${items.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>तारीख</th><th>प्रकार</th><th>विवरण</th><th class="n">राशि</th><th></th></tr></thead><tbody>${items.map(x => `<tr><td>${fd(x.d)}</td><td>${esc(x.cat)}</td><td>${esc(x.note)}</td><td class="n ${x.type === 'in' ? 'paid' : 'due'}">${x.type === 'in' ? '+' : '−'} ${rs(x.amt)}</td><td><button class="btn btn-line btn-sm" data-do="accEdit" data-id="${esc(x.id)}">बदलें</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">इस महीने कोई अन्य आय या खर्च नहीं लिखा गया। (फीस और वेतन अपने-आप जुड़ते हैं।)</p>'}</section>`;
  }
  function accForm(x, type) {
    const isNew = !x; x = x || { type, d: td() }; const cats = x.type === 'in' ? INC_CATS : EXP_CATS;
    openEd(`<h2 style="margin:0">${x.type === 'in' ? 'अन्य आय' : 'खर्च'}</h2><div class="grid2"><label>प्रकार<select name="cat">${cats.map(c => `<option ${c === x.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></label><label>राशि (₹) *<input name="amt" type="number" min="1" required inputmode="numeric" value="${esc(x.amt)}"></label><label>तारीख<input type="date" name="d" value="${esc(x.d)}"></label></div><label>विवरण<input name="note" value="${esc(x.note)}" placeholder="जैसे: नवंबर का बिजली बिल"></label>
      <div class="row">${isNew ? '' : '<button type="button" class="btn btn-x" data-x="del">हटाएँ</button>'}<button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">सेव करें</button></div>`,
      a => { if (a === 'cancel') return closeEd(); if (a === 'del') return confirmBox('यह लेन-देन हटेगा।', () => { ACC.items = ACC.items.filter(i => i.id !== x.id); save('accounts.json'); draw(); }); if (a !== 'save') return; const amt = +fv('amt'); if (!(amt > 0)) return; const n = Object.assign({}, x, { id: x.id || uid(), cat: fv('cat'), amt, d: fv('d') || td(), note: fv('note'), by: me.name }); ACC.items = ACC.items.filter(i => i.id !== n.id).concat(n); save('accounts.json'); closeEd(); draw(); });
  }

  /* ================= SETTINGS ================= */
  function vSet() {
    return `<form class="card" id="setForm"><h2>सेटिंग</h2><div class="grid2"><label>सत्र किस महीने से शुरू होता है<select name="start">${MON.map((m, i) => `<option value="${i + 1}" ${+DB.start === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}</select></label><label>TC संख्या की शुरुआत<input name="tcPrefix" value="${esc(DB.tcPrefix || 'TC/')}"></label></div>
      <label style="margin-top:12px">कक्षाएँ (कॉमा से अलग)<textarea name="cls" rows="2">${esc(classes().join(', '))}</textarea></label><button class="btn btn-blue" style="margin-top:12px">सेव करें</button></form>
      ${vSig()}<section class="card"><h2>बैकअप</h2><p class="help" style="margin-top:0">सारा डेटा प्राइवेट GitHub रिपॉज़िटरी में है, और हर बदलाव का इतिहास भी वहीं रहता है। फिर भी महीने में एक बार बैकअप फ़ाइल डाउनलोड कर लें।</p><button class="btn btn-line" data-do="backup">पूरा बैकअप डाउनलोड करें</button></section>
      <section class="card"><h2>टेस्ट (नमूना) डेटा</h2><p class="help" style="margin:0">नमूना डेटा जोड़ने या सारा डेटा हटाने के लिए <b>GitHub</b> टैब खोलें — वहाँ एक बटन से वेबसाइट और छात्र प्रबंधन, दोनों का काम होता है।</p><a class="btn btn-line" style="margin-top:12px;display:inline-flex" href="admin.html#github">GitHub टैब खोलें</a></section>`;
  }

  /* ================= PRINT DOCUMENTS ================= */
  const docHead = () => `<style>@page{size:A4;margin:12mm}#printArea{font-family:Mukta,sans-serif;color:#111;--dp:var(--p);--da:var(--a);--da2:var(--a2)}.doc{border:3px double var(--dp);padding:18px 22px;margin:0 auto 10mm;max-width:180mm;page-break-inside:avoid;position:relative}.rcpt{max-width:150mm}.sh{display:flex;align-items:center;gap:14px;border-bottom:2px solid var(--dp);padding-bottom:8px;margin-bottom:10px}.sh img{width:62px;height:62px;border-radius:50%;object-fit:cover}.sh b{display:block;font-family:"Baloo 2",Mukta;font-size:24px;color:var(--da);line-height:1.1}.sh small{display:block;font-size:13px}.dtitle{text-align:center;font-family:"Baloo 2",Mukta;font-size:22px;margin:6px 0 10px;color:var(--dp);text-decoration:underline}.dt{width:100%;border-collapse:collapse;font-size:15px}.dt td,.dt th{border:1px solid #999;padding:6px 8px;text-align:start}.dt .n{text-align:end}.sign{display:flex;justify-content:space-between;margin-top:46px;font-size:14px}.sign span{border-top:1px solid #333;padding-top:4px;min-width:40%;text-align:center}.cert p{font-size:17px;line-height:2}.ids{display:grid;grid-template-columns:repeat(2,86mm);gap:6mm;justify-content:center}.idc{width:86mm;height:54mm;border:1.5px solid var(--dp);border-radius:3mm;overflow:hidden;page-break-inside:avoid;font-size:11px;display:flex;flex-direction:column}.idc .ih{background:var(--dp);color:#fff;padding:2mm 3mm;text-align:center}.idc .ih b{display:block;font-size:13px;line-height:1.1}.idc .ih b.long{font-size:10.5px}.idc .ib{display:flex;gap:3mm;padding:2mm 3mm;flex:1}.idc .ph{width:20mm;height:24mm;border:1px solid #999;object-fit:cover;background:#eee;flex:none}.idc table td{padding:0 2px;vertical-align:top}.idc .if{background:var(--da2);text-align:center;font-size:10px;padding:1mm}
  .t-royal{--dp:#7a1f2b;--da:#9b2335;--da2:#e9c46a}.doc.t-royal{border:4px double #b8892a;background:#fffcf5}.t-royal .sh{justify-content:center;text-align:center;border-bottom-color:#b8892a}.t-royal .dtitle,.t-royal .sh b{font-family:"Tiro Devanagari Hindi",serif;font-weight:400}.t-royal .dtitle{text-decoration:none;border-bottom:1px solid #d9c39a;display:table;margin:6px auto 12px;padding:0 12px}.t-royal .dt td,.t-royal .dt th{border-color:#d9c39a}.t-royal .dt tr:nth-child(odd) td{background:#fdf6e8}
  .t-green{--dp:#1f6f43;--da:#9a4d0b;--da2:#bfe59a}.doc.t-green{border-radius:10px;border-style:solid;border-width:2px}.t-green .dt th{background:#ecf7ef}
  .t-saffron{--dp:#c2410c;--da:#9a3412;--da2:#fde68a}.t-saffron .dt th{background:#fff4e8}
  .t-mono{--dp:#222;--da:#111;--da2:#eee}.t-mono .sh img{filter:grayscale(1)}
  .t-red{--dp:#b91c1c;--da2:#fde047}
  .doc.t-blue .dt th,.doc.t-royal .dt th{background:#eef3fc}.doc.t-royal .dt th{background:#f6e9cc}</style>`;
  const schoolHead = () => `<div class="sh">${SCHOOL.logo ? `<img src="${esc(SCHOOL.logo)}" alt="">` : ''}<div><b>${esc(SCHOOL.name)}</b><small>${esc(SCHOOL.place || '')}${SCHOOL.phone ? ' · फ़ोन: ' + esc(SCHOOL.phone) : ''}</small></div></div>`;
  async function printIds(list) {
    toast('ID कार्ड तैयार हो रहे हैं…');
    const cards = [];
    for (const s of list) { const ph = await photoUrl(s.id); cards.push(`<div class="idc"><div class="ih"><b class="${SCHOOL.name.length > 26 ? 'long' : ''}">${esc(SCHOOL.name)}</b>${esc(SCHOOL.place || '')}</div><div class="ib">${ph ? `<img class="ph" src="${ph}" alt="">` : '<div class="ph"></div>'}<table><tr><td>नाम</td><td><b>${esc(s.name)}</b>${s.nameEn ? '<br>' + esc(s.nameEn) : ''}</td></tr><tr><td>कक्षा</td><td>${esc(s.cls)}${s.roll ? ' · रोल ' + esc(s.roll) : ''}</td></tr><tr><td>पिता</td><td>${esc(s.father)}</td></tr><tr><td>जन्म तिथि</td><td>${fd(s.dob)}</td></tr><tr><td>मोबाइल</td><td>${esc(s.mob)}</td></tr><tr><td>पता</td><td>${esc((s.addr || '').slice(0, 40))}</td></tr></table></div><div class="if">सत्र ${esc(sessionLabel())} · प्रवेश सं. ${esc(s.sr || '—')}${SCHOOL.phone ? ' · ' + esc(SCHOOL.phone) : ''}</div></div>`); }
    printWith(() => docHead() + `<div class="ids ${thc()}">${cards.join('')}</div>`, 'ID कार्ड', { theme: 'id', noSign: true });
  }
  function bonafide(s) {
    printWith(() => docHead() + `<div class="doc cert ${thc()}">${schoolHead()}<h3 class="dtitle">प्रमाण-पत्र</h3><p>प्रमाणित किया जाता है कि <b>${esc(s.name)}</b>, ${s.sex === 'लड़की' ? 'पुत्री' : 'पुत्र'} श्री <b>${esc(s.father || '……………')}</b>${s.mother ? ` एवं श्रीमती <b>${esc(s.mother)}</b>` : ''}, निवासी ${esc(s.addr || '……………')}, इस विद्यालय की कक्षा <b>${esc(s.cls)}</b> ${s.status === 'left' ? 'के छात्र रहे हैं' : 'में सत्र ' + esc(sessionLabel()) + ' में अध्ययनरत हैं'}। विद्यालय के अभिलेख के अनुसार ${s.sex === 'लड़की' ? 'इनकी' : 'इनकी'} जन्म तिथि <b>${fd(s.dob) || '……………'}</b> है तथा प्रवेश संख्या <b>${esc(s.sr || '—')}</b> है।</p><p>इनका आचरण एवं व्यवहार अच्छा है। हम इनके उज्ज्वल भविष्य की कामना करते हैं।</p><div class="sign"><span>दिनांक: ${fd(td())}</span>${sig('प्रधानाचार्य', 'p')}</div></div>`, 'प्रमाण-पत्र ' + s.name, { theme: 'doc' });
  }
  function tcForm(s) {
    const no = s.tcNo || (DB.tcPrefix || 'TC/') + String((+DB.tcCount || 0) + 1).padStart(3, '0');
    openEd(`<h2 style="margin:0">स्थानांतरण प्रमाण-पत्र (TC)</h2><div class="grid2"><label>TC संख्या<input name="no" value="${esc(no)}"></label><label>विद्यालय छोड़ने की तिथि<input type="date" name="left" value="${esc(s.left || td())}"></label><label>आचरण<select name="conduct"><option>उत्तम</option><option>अच्छा</option><option>संतोषजनक</option></select></label><label>अगली कक्षा में उत्तीर्ण?<select name="passed"><option>हाँ</option><option>नहीं</option><option>परीक्षा नहीं दी</option></select></label></div><label>छोड़ने का कारण<input name="reason" value="${esc(s.tcReason || 'अभिभावक के अनुरोध पर')}"></label>
      ${fee(s).due > 0 ? `<p class="due" style="margin:0">ध्यान दें: इस छात्र की ${rs(fee(s).due)} फीस बाकी है।</p>` : '<p class="paid" style="margin:0">कोई फीस बाकी नहीं है।</p>'}
      <label class="chk"><input type="checkbox" name="mark" ${s.status === 'left' ? 'checked disabled' : 'checked'}> छात्र को "विद्यालय छोड़ा" में डालें</label>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">TC प्रिंट करें</button></div>`,
      a => {
        if (a === 'cancel') return stuView(s.id); if (a !== 'save') return;
        if (!s.tcNo) DB.tcCount = (+DB.tcCount || 0) + 1;
        s.tcNo = fv('no'); s.tcReason = fv('reason'); if (fv('mark') || s.status === 'left') { s.status = 'left'; s.left = fv('left') || td(); }
        save('students.json'); closeEd(); draw();
        const rows = [['TC संख्या', s.tcNo], ['प्रवेश संख्या (S.R.)', s.sr], ['छात्र का नाम', s.name], ['पिता का नाम', s.father], ['माता का नाम', s.mother], ['जन्म तिथि', fd(s.dob)], ['वर्ग', s.cat], ['धर्म', s.rel], ['प्रवेश तिथि', fd(s.adm)], ['अंतिम कक्षा', s.cls], ['अगली कक्षा में उत्तीर्ण', fv('passed')], ['विद्यालय छोड़ने की तिथि', fd(s.left || fv('left'))], ['छोड़ने का कारण', s.tcReason], ['आचरण', fv('conduct')], ['बकाया फीस', fee(s).due > 0 ? rs(fee(s).due) : 'कोई नहीं'], ['पता', s.addr]];
        if (qrOn() && !s.tcVc) { s.tcVc = newCode(); save('students.json'); }
        printWith(async () => { if (qrOn()) { try { await pushVerify([[s.tcVc, { k: 'tc', no: s.tcNo, n: s.name, f: s.father, c: s.cls, d: td(), l: s.left, s: SCHOOL.name }]], []); } catch (e) { toast('QR जाँच अभी वेबसाइट पर नहीं जुड़ी (इंटरनेट?)। TC दोबारा छापने पर जुड़ जाएगी।', 7000); } } return docHead() + QR_CSS + `<div class="doc ${thc()}">${qrBlock(s.tcVc, 'qrt')}${schoolHead()}<h3 class="dtitle">स्थानांतरण प्रमाण-पत्र</h3><table class="dt">${rows.map(([k, v], i) => `<tr><td style="width:6%">${i + 1}</td><td style="width:40%">${k}</td><td><b>${esc(v || '—')}</b></td></tr>`).join('')}</table><p style="margin-top:14px">प्रमाणित किया जाता है कि उपरोक्त विवरण विद्यालय के अभिलेख के अनुसार सही है।</p><div class="sign">${sig('कक्षा अध्यापक', 't')}${sig('प्रधानाचार्य (मुहर सहित)', 'p')}</div><p style="font-size:13px;margin-top:12px">जारी करने की तिथि: ${fd(td())}</p></div>`; }, 'TC ' + s.name, { theme: 'doc' });
      });
  }
  function marksheetHTML(e, r, tot) {
    return `<div class="doc ${thc()}">${schoolHead()}<h3 class="dtitle">अंकपत्र — ${esc(e.name)}</h3><table class="dt"><tr><td>नाम</td><td><b>${esc(r.s.name)}</b></td><td>कक्षा</td><td>${esc(e.cls)}</td></tr><tr><td>पिता</td><td>${esc(r.s.father)}</td><td>रोल नंबर</td><td>${esc(r.s.roll || '—')}</td></tr><tr><td>सत्र</td><td>${esc(sessionLabel())}</td><td>प्रवेश सं.</td><td>${esc(r.s.sr || '—')}</td></tr></table>
      <table class="dt" style="margin-top:10px"><tr><th>विषय</th><th class="n">पूर्णांक</th><th class="n">उत्तीर्णांक</th><th class="n">प्राप्तांक</th></tr>${e.subs.map((sb, i) => `<tr><td>${esc(sb.n)}</td><td class="n">${esc(sb.max)}</td><td class="n">${Math.ceil(sb.max * 0.33)}</td><td class="n"><b>${esc(r.m[i] ?? '—')}</b></td></tr>`).join('')}<tr><td><b>कुल</b></td><td class="n"><b>${tot}</b></td><td></td><td class="n"><b>${r.sum}</b></td></tr></table>
      <table class="dt" style="margin-top:10px"><tr><td>प्रतिशत: <b>${r.pct}%</b></td><td>ग्रेड: <b>${esc(r.grade)}</b></td><td>स्थान: <b>${r.rank || '—'}</b></td><td>परिणाम: <b>${r.pass ? 'उत्तीर्ण' : 'अनुत्तीर्ण'}</b></td></tr></table>
      <div class="sign">${sig('कक्षा अध्यापक', 't')}${sig('प्रधानाचार्य', 'p')}</div></div>`;
  }

  /* ================= QR से असलियत जाँच ================= */
  /* हर प्रमाण-पत्र/TC का एक गुप्त कोड बनता है। वेबसाइट की data/verify.json में सिर्फ़ उसका
     ताला-बंद (AES) रूप जाता है — कोड (QR) के बिना कोई कुछ नहीं पढ़ सकता। */
  const VERIFY_URL = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'verify.html';
  const qrOn = () => !DB.qrOff;
  function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(10)); return Array.from(r, x => A[x % A.length]).join(''); }
  const showCode = c => c.slice(0, 5) + '-' + c.slice(5);
  const b64 = u8 => btoa(String.fromCharCode(...u8));
  async function sha(t) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); }
  async function sealRec(code, payload) {
    const id = Array.from(await sha('msvm-id|' + code), b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
    const key = await crypto.subtle.importKey('raw', await sha('msvm-key|' + code), 'AES-GCM', false, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload))));
    return [id, { i: b64(iv), c: b64(ct) }];
  }
  async function recId(code) { return Array.from(await sha('msvm-id|' + code), b => b.toString(16).padStart(2, '0')).join('').slice(0, 24); }
  function qrSVG(code) { try { const q = qrcode(0, 'M'); q.addData(VERIFY_URL() + '#' + code); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) { return ''; } }
  const certPayload = c => ({ k: 'cert', no: c.no, t: (CT[c.type] || CT.part).t, n: c.snap.name, f: c.snap.father, c: c.snap.cls, r: c.rank, e: c.event, p: c.pct, d: c.date, s: SCHOOL.name });
  /* add: [[code, payload]], remove: [code] */
  async function pushVerify(add, remove) {
    if (!add.length && !remove.length) return true;
    let V0 = null; try { V0 = await readSiteJSON('data/verify.json'); } catch (e) {} V0 = V0 && V0.items ? V0 : { v: 1, items: {} };
    for (const [code, pl] of add) { const [id, rec] = await sealRec(code, pl); V0.items[id] = rec; }
    for (const code of remove) delete V0.items[await recId(code)];
    await commit([{ path: 'data/verify.json', content: JSON.stringify(V0) + '\n' }], 'प्रमाण-पत्र जाँच अपडेट');
    return true;
  }
  async function ensureVerify(list) {
    if (!qrOn()) return;
    list.forEach(c => { if (!c.vc) c.vc = newCode(); });
    const todo = certLog().filter(c => c.vc && !c.vPub);
    if (!todo.length) return;
    try { await pushVerify(todo.map(c => [c.vc, certPayload(c)]), []); todo.forEach(c => c.vPub = true); }
    catch (e) { toast('QR जाँच अभी वेबसाइट पर नहीं जुड़ी (इंटरनेट?)। अगली बार कोई प्रमाण-पत्र छापने पर अपने-आप जुड़ जाएगी।', 7000); }
    save('students.json');
  }
  const qrBlock = (code, cls) => qrOn() && code ? `<div class="${cls}">${qrSVG(code)}<small>स्कैन करके जाँचें<br><b>${showCode(code)}</b></small></div>` : '';
  const QR_CSS = `<style>.qrb{position:absolute;top:10mm;left:8mm;width:21mm;text-align:center;font-size:9px;line-height:1.25;color:#6b5a2a;z-index:3}.qrb svg{width:21mm;height:21mm;display:block;background:#fff;padding:1mm;box-sizing:content-box;margin-left:-1mm}.qrb b{font-family:monospace;font-size:9.5px;color:#333}
  .qrt{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);width:22mm;text-align:center;font-size:9px;line-height:1.25;color:#444}.qrt svg{width:22mm;height:22mm;display:block}.qrt b{font-family:monospace;font-size:10px}</style>`;

  /* ================= हस्ताक्षर और मुहर ================= */
  const SIG = {}; const SIG_KEYS = { p: 'प्रधानाचार्य के हस्ताक्षर', t: 'कक्षा अध्यापक के हस्ताक्षर', seal: 'विद्यालय की मुहर' };
  let PO = { sign: false, theme: '' };
  async function loadSigs() { DB.sig = DB.sig || {}; for (const k in SIG_KEYS) if (DB.sig[k] && !SIG[k]) { const b = await pReadRaw('sign/' + k + '.png'); SIG[k] = b ? 'data:image/png;base64,' + b : ''; } }
  const hasSig = () => Object.keys(SIG_KEYS).some(k => SIG[k]);
  function sig(label, who, cls) {
    const img = PO.sign && SIG[who] ? `<img class="sgi" src="${SIG[who]}" alt="">` : '';
    const seal = who === 'p' && PO.sign && SIG.seal ? `<img class="sgs" src="${SIG.seal}" alt="">` : '';
    return `<span class="sgx ${cls || ''}">${seal}${img}${label}</span>`;
  }
  const SIG_CSS = `<style>.sgx{position:relative}.sgi{position:absolute;left:50%;bottom:calc(100% + .3mm);transform:translateX(-50%);height:13mm;max-width:54mm;object-fit:contain}.sgs{position:absolute;right:calc(100% - 16mm);bottom:-3mm;width:24mm;height:24mm;object-fit:contain;opacity:.88;transform:rotate(-12deg);mix-blend-mode:multiply}#printArea .sign{margin-top:64px}</style>`;
  const RCT = {
    blue: { n: 'नीला', c: ['#1640a8', '#f7c21a', '#eef3fc'] },
    royal: { n: 'शाही मैरून-सुनहरा', c: ['#7a1f2b', '#d4a73a', '#fbf3e4'] },
    green: { n: 'हरियाली', c: ['#1f6f43', '#9bd36a', '#ecf7ef'] },
    saffron: { n: 'केसरिया', c: ['#c2410c', '#fde68a', '#fff4e8'] },
    mono: { n: 'सादा (कम स्याही)', c: ['#ffffff', '#ffffff', '#ffffff'] }
  };
  const THEMES = {
    rc: { h: 'रिपोर्ट कार्ड का डिज़ाइन', t: RCT },
    ms: { h: 'अंकपत्र का डिज़ाइन', t: RCT },
    cert: { h: 'प्रमाण-पत्र का डिज़ाइन', t: { blue: { n: 'नीला-सुनहरा', c: ['#1640a8', '#c9a227', '#fffdf5'] }, royal: { n: 'शाही मैरून-सुनहरा', c: ['#7a1f2b', '#d4a73a', '#fdf8ee'] }, green: { n: 'हरियाली', c: ['#1f6f43', '#9bd36a', '#f7fcf6'] }, saffron: { n: 'केसरिया', c: ['#c2410c', '#fde047', '#fffaf0'] }, mono: RCT.mono } },
    doc: { h: 'डिज़ाइन', t: { blue: { n: 'नीला', c: ['#1640a8', '#d32a1f', '#ffffff'] }, royal: { n: 'शाही मैरून-सुनहरा', c: ['#7a1f2b', '#d4a73a', '#fffcf5'] }, mono: RCT.mono } },
    id: { h: 'ID कार्ड का डिज़ाइन', t: { blue: { n: 'नीला', c: ['#1640a8', '#ffffff', '#f7c21a'] }, red: { n: 'लाल', c: ['#b91c1c', '#ffffff', '#fde047'] }, green: { n: 'हरा', c: ['#1f6f43', '#ffffff', '#bfe59a'] }, saffron: { n: 'केसरिया', c: ['#c2410c', '#ffffff', '#fde68a'] } } }
  };
  const defTheme = k => { const d = (DB.themes || {})[k] || (k === 'rc' ? DB.rcTheme : ''); return THEMES[k].t[d] ? d : 'blue'; };
  const thc = () => 't-' + (PO.theme || 'blue');
  function printWith(build, title, opt = {}) {
    const go = async o => { PO = o; const html = await build(); printHTML(SIG_CSS + html, title); };
    if (opt.theme === true) opt.theme = 'rc';
    const showSig = !opt.noSign;
    if (!opt.theme && !(showSig && hasSig())) return go({ sign: false, theme: '' });
    const TS = opt.theme ? THEMES[opt.theme] : null; const th = opt.theme ? defTheme(opt.theme) : '';
    openEd(`<h2 style="margin:0">प्रिंट से पहले</h2>
      ${!showSig ? '' : hasSig() ? `<label class="chk"><input type="checkbox" name="sign" checked> हस्ताक्षर और मुहर लगाएँ</label><p class="help" style="margin:0">✓ हटाएँगे तो पेन से sign करने की खाली जगह रहेगी।</p>` : `<p class="help" style="margin:0">हस्ताक्षर अभी नहीं जोड़े हैं। <button type="button" class="btn btn-line btn-sm" data-x="goSig">हस्ताक्षर जोड़ें</button></p>`}
      ${TS ? `<h3 style="margin:8px 0 0">${TS.h}</h3><div class="thg">${Object.entries(TS.t).map(([k, t]) => `<label class="thc"><input type="radio" name="th" value="${k}" ${k === th ? 'checked' : ''}><span class="sw ${k === 'mono' ? 'mono' : ''}" style="--c1:${t.c[0]};--c2:${t.c[1]};--c3:${t.c[2]}"></span><b>${t.n}</b>${k === th ? '<small>डिफ़ॉल्ट</small>' : ''}</label>`).join('')}</div><label class="chk"><input type="checkbox" name="def"> चुना हुआ डिज़ाइन आगे के लिए डिफ़ॉल्ट बनाएँ</label>` : ''}
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-blue">प्रिंट करें</button></div>`,
      a => {
        if (a === 'cancel') return closeEd(); if (a === 'goSig') { closeEd(); location.hash = 'set'; setTimeout(() => { const c = $('#sigCard'); if (c) c.scrollIntoView({ block: 'start' }); }, 300); return; } if (a !== 'save') return;
        const r = $('#edForm [name=th]:checked'); const theme = opt.theme ? (r ? r.value : th) : '';
        if (opt.theme && fv('def') && theme !== defTheme(opt.theme)) { DB.themes = DB.themes || {}; DB.themes[opt.theme] = theme; if (opt.theme === 'rc') DB.rcTheme = theme; save('students.json'); }
        const o = { sign: showSig && hasSig() && !!fv('sign'), theme }; closeEd(); go(o);
      });
  }
  function vSig() {
    return `<section class="card" id="sigCard"><h2 style="margin-top:0">हस्ताक्षर और मुहर</h2><p class="help" style="margin-top:0">एक बार जोड़ दें — फिर प्रमाण-पत्र, TC, रिपोर्ट कार्ड, अंकपत्र और वेतन पर्ची छापते समय <b>"हस्ताक्षर लगाएँ"</b> चुन सकते हैं। ये फ़ोटो सिर्फ़ प्राइवेट रिपॉज़िटरी में रहती हैं, वेबसाइट पर नहीं।</p>
      <div class="sigs">${Object.entries(SIG_KEYS).map(([k, l]) => `<div class="sigbox"><b>${l}</b><div class="sigprev">${SIG[k] ? `<img src="${SIG[k]}" alt="">` : DB.sig && DB.sig[k] ? '<span>लोड हो रहा है…</span>' : '<span>अभी नहीं जोड़ा</span>'}</div>
        <div class="btnrow" style="margin:0"><label class="btn btn-line btn-sm" style="cursor:pointer">📷 फ़ोटो से<input type="file" accept="image/*" data-sigfile="${k}" hidden></label>${k !== 'seal' ? `<button class="btn btn-line btn-sm" data-do="sigDraw" data-id="${k}">✍️ उँगली से</button>` : ''}${SIG[k] ? `<button class="btn btn-x btn-sm" data-do="sigDel" data-id="${k}">हटाएँ</button>` : ''}</div></div>`).join('')}</div>
      <p class="help" style="margin-bottom:0"><b>फ़ोटो का तरीका:</b> सफ़ेद काग़ज़ पर नीले/काले पेन से sign करें (मुहर के लिए ठप्पा लगाएँ), अच्छी रोशनी में ऊपर से फ़ोटो लें। काग़ज़ का सफ़ेद हिस्सा अपने-आप हट जाएगा।</p></section>
      <section class="card"><h2 style="margin-top:0">QR से असलियत जाँच</h2><p class="help" style="margin-top:0">प्रमाण-पत्र और TC पर एक QR कोड छपता है। कोई भी फ़ोन से स्कैन करे तो वेबसाइट पर दिखेगा कि यह विद्यालय का <b>असली</b> प्रमाण-पत्र है (नाम, कक्षा, स्थान)। वेबसाइट पर जानकारी ताला-बंद रहती है — QR/कोड के बिना कोई नहीं पढ़ सकता। सूची से प्रमाण-पत्र हटाने पर वह "नहीं मिला" दिखेगा।</p>
      <label class="chk"><input type="checkbox" id="qrOn" ${qrOn() ? 'checked' : ''}> प्रमाण-पत्र और TC पर QR कोड छापें</label><p class="help" style="margin-bottom:0">जाँच का पेज: <a href="verify.html" target="_blank" rel="noopener">${esc(VERIFY_URL())}</a></p></section>`;
  }
  /* फ़ोटो से: सफ़ेद काग़ज़ हटाकर सिर्फ़ स्याही (पारदर्शी PNG) */
  function inkPNG(src, maxH) {
    return new Promise((res, rej) => {
      const im = new Image(); im.onload = () => {
        const c = document.createElement('canvas'); const sc = Math.min(1, 1600 / Math.max(im.width, im.height)); c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
        const L = new Float32Array(c.width * c.height); let sum = 0;
        for (let i = 0; i < L.length; i++) { L[i] = .299 * p[i * 4] + .587 * p[i * 4 + 1] + .114 * p[i * 4 + 2]; sum += L[i]; }
        const sorted = Array.from(L).sort((a, b) => a - b); const paper = sorted[Math.floor(L.length * .6)]; const hi = paper - 18, lo = Math.max(0, paper - 110);
        for (let i = 0; i < L.length; i++) {
          const a = L[i] >= hi ? 0 : L[i] <= lo ? 255 : Math.round(255 * (hi - L[i]) / (hi - lo));
          const k = .75; p[i * 4] *= k; p[i * 4 + 1] *= k; p[i * 4 + 2] *= k; p[i * 4 + 3] = a;
        }
        x.putImageData(d, 0, 0); res(trimPNG(c, maxH));
      }; im.onerror = () => rej(new Error('फ़ोटो नहीं खुली')); im.src = src;
    });
  }
  function trimPNG(c, maxH) {
    const x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data; let t = c.height, b = -1, l = c.width, r = -1;
    for (let y = 0; y < c.height; y++) for (let xx = 0; xx < c.width; xx++) if (d[(y * c.width + xx) * 4 + 3] > 40) { if (y < t) t = y; if (y > b) b = y; if (xx < l) l = xx; if (xx > r) r = xx; }
    if (b < 0) return null; const pad = 6; l = Math.max(0, l - pad); t = Math.max(0, t - pad); r = Math.min(c.width - 1, r + pad); b = Math.min(c.height - 1, b + pad);
    const w = r - l + 1, h = b - t + 1, sc = Math.min(1, maxH / h); const o = document.createElement('canvas'); o.width = Math.round(w * sc); o.height = Math.round(h * sc);
    o.getContext('2d').drawImage(c, l, t, w, h, 0, 0, o.width, o.height); return o.toDataURL('image/png');
  }
  async function saveSig(k, url) {
    if (!url) { toast('स्याही नहीं दिखी — साफ़ फ़ोटो लें या दोबारा sign करें।', 5000); return; }
    try { toast('सेव हो रहा है…'); await pPutRaw('sign/' + k + '.png', url.split(',')[1]); SIG[k] = url; DB.sig = DB.sig || {}; DB.sig[k] = true; save('students.json'); draw(); toast(SIG_KEYS[k] + ' जुड़ गए ✓'); } catch (e) { toast('सेव नहीं हुआ: ' + e.message, 6000); }
  }
  function sigFile(k, file) {
    const rd = new FileReader(); rd.onload = async () => {
      const flat = await new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); ok(c.toDataURL('image/jpeg', .95)); }; im.onerror = () => ok(rd.result); im.src = rd.result; }); // पारदर्शी PNG को सफ़ेद पर
      const r = await M.photoEditor(flat, k === 'seal' ? 'seal' : 'sign', k === 'seal' ? 'मुहर को बीच में रखें' : 'हस्ताक्षर को फ़्रेम में रखें'); if (!r) return;
      try { saveSig(k, await inkPNG(r.url, k === 'seal' ? 420 : 260)); } catch (e) { toast(e.message); }
    }; rd.readAsDataURL(file);
  }
  function sigDraw(k) {
    openEd(`<h2 style="margin:0">${SIG_KEYS[k]} — उँगली से</h2><p class="help" style="margin:0">नीचे सफ़ेद जगह पर उँगली या माउस से sign करें।</p>
      <div class="sigpad"><canvas id="sigC" width="900" height="320"></canvas><span class="sigline"></span></div>
      <div class="row" style="justify-content:flex-start"><label class="chk"><input type="radio" name="ink" value="#1b2a6b" checked> नीली स्याही</label><label class="chk"><input type="radio" name="ink" value="#111111"> काली स्याही</label></div>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button type="button" class="btn btn-line" data-x="clear">मिटाएँ</button><button class="btn btn-blue">सेव करें</button></div>`,
      a => { if (a === 'cancel') return closeEd(); if (a === 'clear') { const c = $('#sigC'); c.getContext('2d').clearRect(0, 0, c.width, c.height); return; } if (a !== 'save') return; const url = trimPNG($('#sigC'), 260); closeEd(); saveSig(k, url); });
    const c = $('#sigC'), x = c.getContext('2d'); let down = false, last = null;
    const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener('pointerdown', e => { down = true; last = pt(e); c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', e => { if (!down) return; const p = pt(e); const ink = ($('#edForm [name=ink]:checked') || {}).value || '#1b2a6b'; x.strokeStyle = ink; x.lineCap = x.lineJoin = 'round'; x.lineWidth = e.pointerType === 'pen' ? 3 + 4 * (e.pressure || .5) : 5; x.beginPath(); x.moveTo(last[0], last[1]); const mx = (last[0] + p[0]) / 2, my = (last[1] + p[1]) / 2; x.quadraticCurveTo(last[0], last[1], mx, my); x.lineTo(p[0], p[1]); x.stroke(); last = p; e.preventDefault(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => c.addEventListener(n, () => down = false));
  }

  /* ================= प्रमाण-पत्र और रिपोर्ट कार्ड ================= */
  const CT = {
    merit: { t: 'योग्यता प्रमाण-पत्र', en: 'Certificate of Merit', ev: 'परीक्षा का नाम', def: () => 'वार्षिक परीक्षा ' + sessionLabel(), rank: 1, pct: 1, k: 'k1', d: 'परीक्षा में 1st, 2nd, 3rd' },
    sport: { t: 'खेल-कूद प्रमाण-पत्र', en: 'Certificate of Achievement · Sports', ev: 'खेल का नाम', def: () => '100 मीटर दौड़ — वार्षिक खेल-कूद ' + sessionLabel(), rank: 1, k: 'k2', d: 'दौड़, कबड्डी, खो-खो…' },
    comp: { t: 'प्रतियोगिता प्रमाण-पत्र', en: 'Certificate of Achievement', ev: 'प्रतियोगिता का नाम', def: () => 'चित्रकला प्रतियोगिता', rank: 1, k: 'k3', d: 'निबंध, चित्रकला, गायन…' },
    pass: { t: 'उत्तीर्ण प्रमाण-पत्र', en: 'Certificate of Promotion', ev: 'परीक्षा का नाम', def: () => 'वार्षिक परीक्षा', pct: 1, k: 'k4', d: 'पास होकर अगली कक्षा' },
    att: { t: 'उपस्थिति प्रमाण-पत्र', en: 'Certificate of Full Attendance', ev: 'अवधि', def: () => 'सत्र ' + sessionLabel(), k: 'k1', d: '100% हाज़िरी' },
    part: { t: 'सहभागिता प्रमाण-पत्र', en: 'Certificate of Participation', ev: 'कार्यक्रम का नाम', def: () => 'स्वतंत्रता दिवस समारोह', k: 'k2', d: 'कार्यक्रम में भाग लिया' }
  };
  const RANKS = ['प्रथम', 'द्वितीय', 'तृतीय', 'सांत्वना', 'विशेष पुरस्कार'];
  const MEDAL = { 'प्रथम': ['#fff3b0', '#e0b52b', '#9c740a', '#5a4000'], 'द्वितीय': ['#ffffff', '#c3cad3', '#7c8692', '#2f3640'], 'तृतीय': ['#ffe0c2', '#cd8a4b', '#8a5022', '#4a2608'] };
  const DEF_MEDAL = ['#fff3b0', '#e0b52b', '#9c740a', '#5a4000'];
  const nextCls = c => { const l = classes(); const i = l.indexOf(c); return i >= 0 && i < l.length - 1 ? l[i + 1] : ''; };
  const clsName = c => /^कक्षा/.test(c) ? c : 'कक्षा ' + c;
  const certLog = () => (DB.certs = DB.certs || []);
  const ICON = { merit: 'M12 15a6 6 0 100-12 6 6 0 000 12zM8.5 14L7 22l5-3 5 3-1.5-8', sport: 'M13 4a2 2 0 100-4M6 21l3-6 3 2v5M9 15l1-6 4 3 3 1M10 9L7 10l-2 3', comp: 'M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z', pass: 'M4 12l5 5L20 6', att: 'M5 4h14v17H5zM9 2v4M15 2v4M9 13l2 2 4-4', part: 'M7 11a4 4 0 100-8 4 4 0 000 8zM17 11a4 4 0 100-8 4 4 0 000 8zM1 21c0-4 3-6 6-6s6 2 6 6M11 21c0-4 3-6 6-6s6 2 6 6' };
  const svgI = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg>`;
  const autoRemark = g => ({ 'A+': 'उत्कृष्ट प्रदर्शन! इसी तरह मेहनत करते रहें।', A: 'बहुत अच्छा प्रदर्शन। लगन बनाए रखें।', B: 'अच्छा प्रदर्शन, थोड़ी और मेहनत से बेहतर होगा।', C: 'संतोषजनक। पढ़ाई पर अधिक ध्यान दें।', D: 'नियमित अभ्यास की आवश्यकता है।', E: 'अधिक मेहनत और नियमित अभ्यास आवश्यक है।' })[g] || '';
  const QUAL = ['व्यवहार', 'अनुशासन', 'सफ़ाई', 'खेल-कूद', 'नियमितता'];
  const clsExams = c => Object.values(EX.exams).filter(e => e.cls === c && (e.date || '') >= sessionStart()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  function vCert() {
    const exams = Object.values(EX.exams).filter(e => (e.date || '') >= sessionStart()).sort((a, b) => classes().indexOf(a.cls) - classes().indexOf(b.cls) || (b.date || '').localeCompare(a.date || ''));
    const rcCls = ui.rcCls || classes()[0]; const list = stuList(rcCls, 'active'); const ce = clsExams(rcCls); const last = ce[ce.length - 1]; const lc = last ? examCalc(last) : null;
    const log = certLog();
    return `<section class="card"><h2 style="margin-top:0">प्रमाण-पत्र बनाएँ</h2><p class="help" style="margin-top:0">प्रकार चुनें, बच्चे का नाम खोजें, फिर प्रिंट करें। सुंदर रंगीन A4 (आड़ा) प्रमाण-पत्र बनेगा। प्रिंट विंडो में <b>Save as PDF</b> चुनकर WhatsApp पर भी भेज सकते हैं।</p>
      <div class="tiles sm">${Object.entries(CT).map(([k, c]) => `<button class="tile ${c.k}" data-do="certNew" data-t="${k}">${svgI(ICON[k])}${c.t.replace(' प्रमाण-पत्र', '')}<small>${c.d}</small></button>`).join('')}</div></section>
      <section class="card"><h2 style="margin-top:0">परीक्षा के परिणाम से एक साथ</h2><p class="help" style="margin-top:0">परीक्षा चुनें — हर बच्चे का नाम, स्थान और प्रतिशत अपने-आप भर जाएगा।</p>
      ${exams.length ? `<label style="max-width:420px;display:block">परीक्षा<select id="certEx">${exams.map(e => `<option value="${esc(e.id)}">${esc(e.cls)} — ${esc(e.name)}</option>`).join('')}</select></label><div class="btnrow"><button class="btn btn-red" data-do="certTop">टॉप 3 के योग्यता प्रमाण-पत्र</button><button class="btn btn-line" data-do="certPass">सभी उत्तीर्ण बच्चों के प्रमाण-पत्र</button></div>` : '<p class="empty" style="margin:0">इस सत्र की कोई परीक्षा नहीं बनी। पहले "परीक्षा और परिणाम" में परीक्षा बनाकर अंक भरें।</p>'}</section>
      <section class="card"><div class="cardhead"><h2 style="margin:0">रिपोर्ट कार्ड (प्रगति पत्र)</h2><div class="btnrow" style="margin:0"><select id="rcCls" style="width:auto">${clsOpts(rcCls)}</select><button class="btn btn-blue" data-do="rcAll">पूरी कक्षा के रिपोर्ट कार्ड</button></div></div>
      <p class="help">${ce.length ? `इसमें जुड़ेंगी: <b>${ce.map(e => esc(e.name)).join(', ')}</b> + पूरे सत्र की हाज़िरी।` : 'इस कक्षा की इस सत्र में कोई परीक्षा नहीं बनी, सिर्फ़ हाज़िरी आएगी।'} टिप्पणी न लिखें तो ग्रेड के हिसाब से अपने-आप लिख जाएगी।</p>
      ${list.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>रोल</th><th>नाम</th><th class="n">${last ? esc(last.name) + ' %' : '%'}</th><th>टिप्पणी</th><th></th></tr></thead><tbody>${list.map(s => { const r = lc && lc.rows.find(x => x.s.id === s.id); const note = (s.rcard || {})[sessionLabel()]; return `<tr><td>${esc(s.roll)}</td><td><b>${esc(s.name)}</b>${s.nameEn ? `<span class="nm-en">${esc(s.nameEn)}</span>` : ''}</td><td class="n">${r && r.filled ? r.pct + '% · ' + esc(r.grade) : '—'}</td><td>${note && note.r ? '<span class="paid">✓ लिखी</span>' : '<span style="color:var(--soft)">अपने-आप</span>'}</td><td class="n" style="white-space:nowrap"><button class="btn btn-line btn-sm" data-do="rcNote" data-id="${esc(s.id)}">टिप्पणी</button> <button class="btn btn-blue btn-sm" data-do="rcOne" data-id="${esc(s.id)}">रिपोर्ट कार्ड</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">इस कक्षा में कोई छात्र नहीं।</p>'}</section>
      <section class="card"><h2 style="margin-top:0">जारी किए गए प्रमाण-पत्र</h2>${log.length ? `<div class="scroll"><table class="tbl stack"><thead><tr><th>क्रमांक</th><th>तारीख</th><th>नाम</th><th>प्रकार</th><th>विवरण</th><th></th></tr></thead><tbody>${log.slice(0, 60).map(c => `<tr><td>${esc(c.no)}</td><td>${fd(c.date)}</td><td><b>${esc(c.snap.name)}</b> <small style="color:var(--soft)">${esc(c.snap.cls)}</small></td><td>${esc((CT[c.type] || CT.part).t.replace(' प्रमाण-पत्र', ''))}</td><td>${c.rank ? `<span class="badge">${esc(c.rank)}</span> ` : ''}${esc(c.event)}</td><td class="n" style="white-space:nowrap"><button class="btn btn-line btn-sm" data-do="certRe" data-id="${esc(c.id)}">फिर से प्रिंट</button> <button class="btn btn-x btn-sm" data-do="certDel" data-id="${esc(c.id)}" aria-label="हटाएँ">×</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty" style="margin:0">अभी कोई प्रमाण-पत्र नहीं बना।</p>'}</section>`;
  }

  function certForm(type, sid) {
    type = CT[type] ? type : 'merit';
    const opts = classes().map(c => { const l = stuList(c, 'active'); return l.length ? `<optgroup label="${esc(c)}">${l.map(s => `<option value="${esc(s.id)}" ${s.id === sid ? 'selected' : ''}>${esc(s.name)}${s.father ? ' (पिता: ' + esc(s.father) + ')' : ''}</option>`).join('')}</optgroup>` : ''; }).join('');
    if (!opts) { toast('पहले छात्र जोड़ें।'); return; }
    openEd(`<h2 style="margin:0">नया प्रमाण-पत्र</h2>
      <label>प्रकार<select name="type" id="cType">${Object.entries(CT).map(([k, c]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${c.t}</option>`).join('')}</select></label>
      <label>बच्चे का नाम खोजें (हिंदी या English)<input id="pFind" autocomplete="off" placeholder="जैसे: siya / सिया"></label>
      <label>छात्र<select name="sid" id="cSid">${opts}</select></label>
      <div class="grid2"><label id="cRankL">स्थान<select name="rank">${RANKS.map(r => `<option>${r}</option>`).join('')}</select></label><label id="cPctL">प्रतिशत (चाहें तो)<input name="pct" inputmode="decimal" placeholder="92.5"></label></div>
      <label><span id="cEvL">${CT[type].ev}</span><input name="event" id="cEv" value="${esc(CT[type].def())}"></label>
      <div class="grid2"><label>तारीख<input type="date" name="date" value="${td()}"></label><label>एक और पंक्ति (चाहें तो)<input name="note" placeholder="जैसे: जिला स्तर पर चयनित"></label></div>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button class="btn btn-red">प्रिंट करें</button></div>`,
      a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save') return;
        const s = DB.students[fv('sid')]; if (!s) return; const t = fv('type'); const C = CT[t];
        const pct = C.pct ? fv('pct').replace(/[^\d.]/g, '') : '';
        const c = makeCert(t, s, { rank: C.rank ? fv('rank') : '', event: fv('event') || C.def(), pct, date: fv('date') || td(), note: fv('note') });
        save('students.json'); closeEd(); draw(); printCerts([c]);
      });
    let touched = false; const ev = $('#cEv'), ty = $('#cType');
    ev.addEventListener('input', () => touched = true);
    const sync = () => { const C = CT[ty.value]; $('#cRankL').style.display = C.rank ? '' : 'none'; $('#cPctL').style.display = C.pct ? '' : 'none'; $('#cEvL').textContent = C.ev; if (!touched) ev.value = C.def(); };
    ty.addEventListener('change', sync); sync();
    $('#pFind').addEventListener('input', e => { const q = e.target.value.trim(); const sel = $('#cSid'); const m = [...sel.options].find(o => DB.students[o.value] && nameMatch(q, [DB.students[o.value].name, DB.students[o.value].nameEn, DB.students[o.value].father, DB.students[o.value].fatherEn])); if (q && m) sel.value = m.value; });
  }
  function makeCert(type, s, o) {
    const log = certLog();
    const same = log.find(c => c.type === type && c.sid === s.id && c.event === o.event && c.rank === (o.rank || ''));
    if (same) { Object.assign(same, { pct: o.pct, date: o.date, note: o.note || same.note || '' }); return same; }
    DB.certNo = (+DB.certNo || 0) + 1;
    const c = { id: uid(), no: sessionLabel() + '/' + String(DB.certNo).padStart(3, '0'), type, sid: s.id, snap: { name: s.name, father: s.father || '', cls: s.cls, sex: s.sex }, rank: o.rank || '', event: o.event, pct: o.pct || '', date: o.date || td(), note: o.note || '', session: sessionLabel(), by: me.name || me.u };
    log.unshift(c); return c;
  }
  function certsFromExam(kind) {
    const e = EX.exams[($('#certEx') || {}).value || ui.exam]; if (!e) { toast('पहले परीक्षा चुनें।'); return; }
    const { rows } = examCalc(e); const ev = e.name + ' ' + sessionLabel();
    const pick = kind === 'top' ? rows.filter(r => r.filled && r.rank <= 3).sort((a, b) => a.rank - b.rank) : rows.filter(r => r.pass);
    if (!pick.length) { toast(kind === 'top' ? 'इस परीक्षा में अभी अंक नहीं भरे।' : 'इस परीक्षा में कोई उत्तीर्ण बच्चा नहीं मिला।'); return; }
    const list = pick.map(r => makeCert(kind === 'top' ? 'merit' : 'pass', r.s, { rank: kind === 'top' ? RANKS[r.rank - 1] : '', event: kind === 'top' ? ev : e.name, pct: String(r.pct), date: td() }));
    save('students.json'); draw(); printCerts(list);
  }

  const CERT_CSS = `<style>@page{size:A4 landscape;margin:0}#printArea{font-family:Mukta,sans-serif}
  .ce{width:297mm;height:209mm;box-sizing:border-box;padding:8mm;page-break-after:always;break-after:page;position:relative;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;overflow:hidden}.ce:last-child{page-break-after:auto;break-after:auto}
  .cb{height:100%;box-sizing:border-box;border:4.5mm solid var(--cp);position:relative;background:var(--cbg)}
  .cn{position:absolute;width:10mm;height:10mm;background:var(--ca2);border:1mm solid var(--ca);transform:rotate(45deg);z-index:2}.cn.a{top:-7.5mm;left:-7.5mm}.cn.b{top:-7.5mm;right:-7.5mm}.cn.c{bottom:-7.5mm;left:-7.5mm}.cn.d{bottom:-7.5mm;right:-7.5mm}
  .ci{position:absolute;inset:3mm;border:1.3mm double var(--cg);padding:6mm 18mm 7mm;display:flex;flex-direction:column;align-items:center;text-align:center;color:#2a2205}
  .ci:before{content:"";position:absolute;inset:2.2mm;border:.4mm solid var(--cg2);pointer-events:none}
  .wm{position:absolute;left:50%;top:55%;width:100mm;height:100mm;transform:translate(-50%,-50%);opacity:.06;border-radius:50%;object-fit:cover}
  .cno{position:absolute;top:5mm;left:8mm;font-size:12px;color:#8a7a45}.cdt{position:absolute;top:5mm;right:8mm;font-size:12px;color:#8a7a45}
  .chd{display:flex;align-items:center;gap:5mm;justify-content:center;max-width:calc(100% - 44mm);margin:0 auto}.chd>div{min-width:0}.chd.long b{font-size:25px;line-height:1.12}.chd.xlong b{font-size:22px}.chd img{flex:none}.chd img{width:21mm;height:21mm;border-radius:50%;object-fit:cover;box-shadow:0 0 0 1.2mm #fff,0 0 0 2mm var(--cg)}
  .chd b{display:block;font-family:"Baloo 2",Mukta;font-size:31px;line-height:1.05;color:var(--ca)}.chd small{display:block;font-size:15px;color:#5b4c1c;margin-top:1mm}
  .ct{font-family:"Baloo 2",Mukta;font-weight:800;font-size:46px;line-height:1;color:var(--cp);margin:5mm 0 1mm}
  .cen{font-family:Poppins,sans-serif;font-size:12px;letter-spacing:4px;text-transform:uppercase;color:#9a7b16}
  .orn{display:flex;align-items:center;gap:3mm;color:var(--cg);font-size:16px;margin:2mm 0}.orn span{width:38mm;height:.5mm;background:linear-gradient(90deg,transparent,var(--cg))}.orn span+i+span{background:linear-gradient(90deg,var(--cg),transparent)}.orn i{font-style:normal}
  .rk{display:inline-block;margin-top:1mm;padding:1mm 10mm;border-radius:20mm;font-family:"Baloo 2",Mukta;font-size:22px;font-weight:800}
  .cx{font-family:"Tiro Devanagari Hindi",Mukta,serif;font-size:21px;line-height:1.95;max-width:228mm;margin:4mm auto 0}
  .cx .nm{font-family:"Baloo 2",Mukta;font-weight:800;font-size:29px;color:var(--ca);border-bottom:.4mm dashed var(--cg);padding:0 3mm}.cx b{color:var(--cp)}
  .cnote{font-family:Kalam,Mukta;font-size:18px;color:#7a5b06;margin-top:1mm}
  .cf{margin-top:auto;width:100%;display:flex;justify-content:space-between;align-items:flex-end;font-size:15px}.sg{min-width:56mm;border-top:.35mm solid #333;padding-top:1.5mm;text-align:center}
  .md{width:29mm;height:29mm;border-radius:50%;display:grid;place-items:center;font-family:"Baloo 2",Mukta;font-weight:800;font-size:17px;position:relative;margin-bottom:3mm}
  
  .md i{position:absolute;inset:2mm;border-radius:50%;border:.5mm dashed rgba(255,255,255,.75)}
  .ce{--cp:var(--p);--ca:var(--a);--ca2:var(--a2);--cg:#c9a227;--cg2:#e6cf7a;--cbg:#fffdf5}
  .ce.t-royal{--cp:#7a1f2b;--ca:#9b2335;--ca2:#d4a73a;--cg:#b8892a;--cg2:#e2c99a;--cbg:#fdf8ee}.t-royal .ct,.t-royal .cx .nm{font-family:"Tiro Devanagari Hindi",serif;font-weight:400}.t-royal .cb{border-width:3.5mm;border-style:double;border-color:#7a1f2b}
  .ce.t-green{--cp:#1f6f43;--ca:#a3470b;--ca2:#9bd36a;--cg:#5f9e45;--cg2:#b9dca5;--cbg:#f7fcf6}.t-green .cb{border-radius:6mm}.t-green .ci{border-radius:4mm}.t-green .cn{border-radius:50%;transform:none}
  .ce.t-saffron{--cp:#c2410c;--ca:#b91c1c;--ca2:#fde047;--cg:#e0a020;--cg2:#f3d48a;--cbg:#fffaf0}
  .ce.t-mono{--cp:#222;--ca:#111;--ca2:#fff;--cg:#555;--cg2:#aaa;--cbg:#fff}.t-mono .wm{display:none}.t-mono .md,.t-mono .rk{filter:grayscale(1)}.t-mono .chd img{filter:grayscale(1);box-shadow:0 0 0 1.2mm #fff,0 0 0 2mm #555}</style>`;
  function certHTML(c) {
    const s = c.snap, C = CT[c.type] || CT.part; const ps = s.sex === 'लड़की' ? 'पुत्री' : 'पुत्र';
    const who = `<span class="nm">${esc(s.name)}</span>, ${ps} श्री <b>${esc(s.father || '……………')}</b>, <b>${esc(clsName(s.cls))}</b>`;
    const pct = c.pct ? `<b>${esc(c.pct)}%</b> अंक प्राप्त कर ` : ''; const nx = nextCls(s.cls);
    const body = { merit: `ने <b>${esc(c.event)}</b> में ${pct}कक्षा में <b>${esc(c.rank)}</b> स्थान प्राप्त किया है।`, sport: `ने विद्यालय में आयोजित <b>${esc(c.event)}</b> में <b>${esc(c.rank)}</b> स्थान प्राप्त किया है।`, comp: `ने विद्यालय में आयोजित <b>${esc(c.event)}</b> में <b>${esc(c.rank)}</b> स्थान प्राप्त किया है।`, pass: `ने सत्र ${esc(c.session)} की <b>${esc(c.event)}</b> ${c.pct ? `<b>${esc(c.pct)}%</b> अंकों के साथ ` : ''}उत्तीर्ण की है${nx ? ` तथा वह <b>${esc(clsName(nx))}</b> में प्रवेश ${s.sex === 'लड़की' ? 'की पात्र है' : 'का पात्र है'}` : ''}।`, att: `ने <b>${esc(c.event)}</b> में प्रतिदिन नियमित रूप से विद्यालय आकर <b>शत-प्रतिशत उपस्थिति</b> दर्ज की है।`, part: `ने विद्यालय में आयोजित <b>${esc(c.event)}</b> में उत्साहपूर्वक भाग लिया।` }[c.type] || '';
    const m = MEDAL[c.rank] || DEF_MEDAL; const medalTxt = c.rank && RANKS.indexOf(c.rank) < 3 ? c.rank : '★';
    const rk = c.rank ? `<div class="rk" style="background:linear-gradient(180deg,${m[0]},${m[1]});color:${m[3]};border:.5mm solid ${m[2]}">${esc(c.rank)} स्थान</div>` : '';
    const logo = SCHOOL.logo ? esc(SCHOOL.logo) : '';
    return `<div class="ce ${thc()}"><div class="cb"><i class="cn a"></i><i class="cn b"></i><i class="cn c"></i><i class="cn d"></i><div class="ci">${logo ? `<img class="wm" src="${logo}" alt="">` : ''}<span class="cno">क्रमांक: ${esc(c.no)}</span>${qrBlock(c.vc, 'qrb')}<span class="cdt">दिनांक: ${fd(c.date)}</span>
      <div class="chd ${SCHOOL.name.length > 44 ? 'long xlong' : SCHOOL.name.length > 26 ? 'long' : ''}">${logo ? `<img src="${logo}" alt="">` : ''}<div><b>${esc(SCHOOL.name)}</b><small>${esc(SCHOOL.place || '')}</small></div></div>
      <div class="ct">${esc(C.t)}</div><div class="cen">${esc(C.en)}</div><div class="orn"><span></span><i>✦ ❖ ✦</i><span></span></div>${rk}
      <div class="cx">प्रमाणित किया जाता है कि ${who} ${body}<br>हम उसके उज्ज्वल भविष्य की कामना करते हैं।</div>${c.note ? `<div class="cnote">${esc(c.note)}</div>` : ''}
      <div class="cf">${sig('कक्षा अध्यापक', 't', 'sg')}<div class="md" style="background:radial-gradient(circle at 35% 30%,${m[0]},${m[1]} 55%,${m[2]});color:${m[3]};box-shadow:0 0 0 1.3mm #fff,0 0 0 2.1mm ${m[2]}"><i></i>${esc(medalTxt)}</div>${sig('प्रधानाचार्य', 'p', 'sg')}</div></div></div></div>`;
  }
  function printCerts(list) { if (!list.length) return; printWith(async () => { await ensureVerify(list); return CERT_CSS + QR_CSS + list.map(certHTML).join(''); }, list.length === 1 ? 'प्रमाण-पत्र ' + list[0].snap.name : list.length + ' प्रमाण-पत्र', { theme: 'cert' }); }

  function rcNoteForm(sid) {
    const s = DB.students[sid]; if (!s) return; const k = sessionLabel(); const n = (s.rcard || {})[k] || { r: '', q: {} };
    const ce = clsExams(s.cls); const last = ce[ce.length - 1]; const r = last && examCalc(last).rows.find(x => x.s.id === sid);
    openEd(`<h2 style="margin:0">टिप्पणी — ${esc(s.name)}</h2><p class="help" style="margin:0">खाली छोड़ेंगे तो ग्रेड के हिसाब से लिखेगा: "${esc(autoRemark(r && r.grade) || '—')}"</p>
      <label>शिक्षक की टिप्पणी<textarea name="remark" rows="3">${esc(n.r)}</textarea></label>
      <div class="grid2">${QUAL.map((q, i) => `<label>${q}<select name="q${i}">${['', 'A+', 'A', 'B', 'C'].map(g => `<option ${n.q[q] === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="row"><button type="button" class="btn btn-line" data-x="cancel">रद्द करें</button><button type="button" class="btn btn-line" data-x="print">सेव करके प्रिंट</button><button class="btn btn-blue">सेव करें</button></div>`,
      a => {
        if (a === 'cancel') return closeEd(); if (a !== 'save' && a !== 'print') return;
        const q = {}; QUAL.forEach((x, i) => { const v = fv('q' + i); if (v) q[x] = v; });
        s.rcard = s.rcard || {}; s.rcard[k] = { r: fv('remark'), q }; save('students.json'); closeEd(); draw(); toast('टिप्पणी सेव हुई।');
        if (a === 'print') printReports([s]);
      });
  }
  async function attOf(list) {
    const out = {}; list.forEach(s => out[s.id] = { p: 0, a: 0, l: 0 });
    for (const m of sessionMonths()) { const A = await att(m); Object.values(A.days || {}).forEach(day => list.forEach(s => { const v = day[s.cls] && day[s.cls][s.id]; if (v === 'P') out[s.id].p++; else if (v === 'A') out[s.id].a++; else if (v === 'L') out[s.id].l++; })); }
    return out;
  }
  const RC_CSS = `<style>@page{size:A4;margin:8mm}#printArea{font-family:Mukta,sans-serif;color:#1a1f2b}
  .rc{width:194mm;height:280mm;box-sizing:border-box;border:.8mm solid var(--rp);border-radius:3mm;overflow:hidden;display:flex;flex-direction:column;margin:0 auto;page-break-after:always;break-after:page;font-size:14px;line-height:1.3;-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#fff}.rc:last-child{page-break-after:auto;break-after:auto}
  .rh{background:var(--rp);color:#fff;display:flex;align-items:center;gap:5mm;padding:3mm 6mm}.rh img{width:19mm;height:19mm;border-radius:50%;object-fit:cover;box-shadow:0 0 0 1mm #fff}.rh b{display:block;font-family:"Baloo 2",Mukta;font-size:27px;line-height:1.05}.rh b.long{font-size:21px;line-height:1.15}.rh small{font-size:14px;opacity:.9}
  .rt{background:var(--ra);color:var(--rat);text-align:center;font-family:"Baloo 2",Mukta;font-weight:800;font-size:19px;padding:1.5mm}
  .rb{padding:3mm 6mm 4mm;display:flex;flex-direction:column;gap:2.4mm;flex:1;min-height:0}
  .ri{display:flex;gap:5mm;align-items:stretch}.ri .ph{width:25mm;height:31mm;border:.4mm solid var(--rbd);border-radius:2mm;object-fit:cover;background:var(--rl);flex:none;display:grid;place-items:center;color:#8b97b0;font-size:12px}
  .ri table{flex:1;border-collapse:collapse}.ri td{padding:.4mm 2mm;border-bottom:.3mm dotted var(--rbd)}.ri td.k{color:#5a6478;width:24mm}.ri td.v{font-weight:600}
  .mt{width:100%;border-collapse:collapse;font-size:14px}.mt th{background:var(--rl);color:var(--rp);font-weight:700;padding:1.2mm 2mm;border:.3mm solid var(--rbd)}.mt th small{display:block;font-weight:400;color:#5a6478;font-size:11px}.mt td{border:.3mm solid var(--rbd);padding:.7mm 2mm;text-align:center}.mt td:first-child{text-align:start;font-weight:600}.mt tr.tt td{background:var(--rl);font-weight:700}.mt .f{color:#b3261e;font-weight:700}
  .g2{display:grid;grid-template-columns:1fr 1fr;gap:4mm}.bx{border:.3mm solid var(--rbd);border-radius:2mm;padding:2.5mm 3.5mm}.bx h4{margin:0 0 1.5mm;color:var(--rp);font-family:"Baloo 2",Mukta;font-size:16px}
  .big{font-family:"Baloo 2",Mukta;font-weight:800;font-size:26px;color:var(--rp);line-height:1.1}.bar{height:2.4mm;background:var(--rl);border-radius:2mm;overflow:hidden;margin-top:1.5mm}.bar i{display:block;height:100%;background:var(--rp)}
  .ql{width:100%!important;display:table!important;border-collapse:collapse}.ql td:first-child{width:75%}.ql td{padding:.4mm 0;border-bottom:.3mm dotted var(--rbd)}.ql td+td{text-align:end;font-weight:700;color:var(--rp)}
  .rm{font-family:Kalam,Mukta;font-size:17px;color:#24314f;min-height:7mm;line-height:1.45}
  .res{border-radius:2mm;padding:2.5mm;text-align:center;font-family:"Baloo 2",Mukta;font-weight:800;font-size:19px}.res.ok{background:#e4f4e8;color:#17602f;border:.4mm solid #7cc495}.res.no{background:#fdeaea;color:#a12020;border:.4mm solid #ec9a9a}.res.na{background:#f1f3f8;color:#5a6478;border:.4mm solid var(--rbd)}
  .gs{font-size:11px;color:#5a6478;text-align:center}
  .rs{display:flex;justify-content:space-between;margin-top:auto;padding-top:15mm;font-size:14px}.rs span{min-width:46mm;border-top:.3mm solid #333;padding-top:1.2mm;text-align:center}
  .rc{--rp:var(--p);--ra:var(--a2);--rat:#3a2a05;--rl:#eef3fc;--rbd:#c8d3ea}
  .t-royal{--rp:#7a1f2b;--ra:#d4a73a;--rat:#3d1208;--rl:#fbf3e4;--rbd:#e2c99a;border:1.6mm double #c9a227}.t-royal .rh{justify-content:center;text-align:center}.t-royal .rh img{box-shadow:0 0 0 1mm #d4a73a}.t-royal .rh b,.t-royal .rt,.t-royal .bx h4{font-family:"Tiro Devanagari Hindi",serif;font-weight:400}.t-royal .bx{border-radius:0}
  .t-green{--rp:#1f6f43;--ra:#bfe59a;--rat:#123d22;--rl:#ecf7ef;--rbd:#bfe0c8;border-radius:6mm}.t-green .rh{border-radius:0 0 8mm 8mm}.t-green .bx{border-radius:4mm;background:#f8fcf9}.t-green .mt th:first-child{border-top-left-radius:2mm}
  .t-saffron{--rp:#c2410c;--ra:#fde68a;--rat:#5a2a05;--rl:#fff4e8;--rbd:#f3cfa8}.t-saffron .rh{background:linear-gradient(90deg,#b4380a,#ea7a1c)}
  .t-mono{--rp:#1a1a1a;--ra:#fff;--rat:#111;--rl:#fff;--rbd:#9a9a9a;border-color:#222}.t-mono .rh{background:#fff;color:#111;border-bottom:.6mm solid #222}.t-mono .rh img{box-shadow:none;border:.4mm solid #222}.t-mono .rt{border-bottom:.3mm solid #222}.t-mono .res.ok,.t-mono .res.no,.t-mono .res.na{background:#fff;color:#111;border-color:#222}
</style>`;
  function reportHTML(s, ph, A) {
    const ce = clsExams(s.cls); const k = sessionLabel(); const note = (s.rcard || {})[k] || { r: '', q: {} };
    const calc = ce.map(e => { const c = examCalc(e); return { e, tot: c.tot, r: c.rows.find(x => x.s.id === s.id), n: c.rows.filter(x => x.filled).length }; });
    const subs = []; ce.forEach(e => e.subs.forEach(sb => { if (!subs.includes(sb.n)) subs.push(sb.n); }));
    const cell = (x, sn) => { const i = x.e.subs.findIndex(sb => sb.n === sn); if (i < 0) return '<td>—</td>'; const v = x.r && x.r.m[i]; if (v === '' || v == null) return '<td>—</td>'; const f = +v < (+x.e.subs[i].max) * 0.33; return `<td${f ? ' class="f"' : ''}>${esc(v)}<small style="color:#8b97b0">/${esc(x.e.subs[i].max)}</small></td>`; };
    const last = calc.slice().reverse().find(x => x.r && x.r.filled);
    const remark = note.r || autoRemark(last && last.r.grade);
    const tdays = A.p + A.a + A.l, ap = tdays ? Math.round(A.p * 100 / tdays) : 0;
    const nx = nextCls(s.cls);
    const res = !last ? '<div class="res na">परिणाम: अभी घोषित नहीं</div>' : last.r.pass ? `<div class="res ok">परिणाम: उत्तीर्ण ✓ ${last.r.rank && last.r.rank <= 3 ? ` · कक्षा में ${RANKS[last.r.rank - 1]} स्थान` : ''}${nx && /वार्षिक/.test(last.e.name) && !/अर्धवार्षिक/.test(last.e.name) ? ` · ${esc(clsName(nx))} में प्रोन्नत` : ''}</div>` : '<div class="res no">परिणाम: अनुत्तीर्ण — और मेहनत की ज़रूरत</div>';
    const info = [['नाम', s.name + (s.nameEn ? ' · ' + s.nameEn : '')], ['कक्षा', s.cls + (s.roll ? '   ·   रोल नं. ' + s.roll : '')], ['पिता', s.father], ['माता', s.mother], ['जन्म तिथि', fd(s.dob)], ['प्रवेश सं.', s.sr]];
    return `<div class="rc t-${esc(PO.theme || 'blue')}"><div class="rh">${SCHOOL.logo ? `<img src="${esc(SCHOOL.logo)}" alt="">` : ''}<div><b class="${SCHOOL.name.length > 26 ? 'long' : ''}">${esc(SCHOOL.name)}</b><small>${esc(SCHOOL.place || '')}${SCHOOL.phone ? ' · फ़ोन: ' + esc(SCHOOL.phone) : ''}</small></div></div>
      <div class="rt">प्रगति पत्र (रिपोर्ट कार्ड) · सत्र ${esc(k)}</div><div class="rb">
      <div class="ri">${ph ? `<img class="ph" src="${ph}" alt="">` : '<div class="ph">फ़ोटो</div>'}<table>${info.map(([a, b]) => `<tr><td class="k">${a}</td><td class="v">${esc(b || '—')}</td></tr>`).join('')}</table></div>
      ${calc.length ? `<table class="mt"><tr><th style="text-align:start">विषय</th>${calc.map(x => `<th>${esc(x.e.name)}<small>${fd(x.e.date)}</small></th>`).join('')}</tr>${subs.map(sn => `<tr><td>${esc(sn)}</td>${calc.map(x => cell(x, sn)).join('')}</tr>`).join('')}
        <tr class="tt"><td>कुल प्राप्तांक</td>${calc.map(x => `<td>${x.r && x.r.filled ? x.r.sum + ' / ' + x.tot : '—'}</td>`).join('')}</tr>
        <tr class="tt"><td>प्रतिशत</td>${calc.map(x => `<td>${x.r && x.r.filled ? x.r.pct + '%' : '—'}</td>`).join('')}</tr>
        <tr class="tt"><td>ग्रेड</td>${calc.map(x => `<td>${x.r && x.r.filled ? esc(x.r.grade) : '—'}</td>`).join('')}</tr>
        <tr class="tt"><td>कक्षा में स्थान</td>${calc.map(x => `<td>${x.r && x.r.rank ? x.r.rank + ' / ' + x.n : '—'}</td>`).join('')}</tr></table>` : '<div class="bx">इस सत्र में अभी कोई परीक्षा नहीं हुई।</div>'}
      <div class="g2"><div class="bx"><h4>उपस्थिति</h4><div class="big">${A.p} <small style="font-size:15px;color:#5a6478">/ ${tdays} दिन</small></div><div class="bar"><i style="width:${ap}%"></i></div><div style="margin-top:1mm;color:#5a6478">${tdays ? ap + '% उपस्थिति' : 'हाज़िरी दर्ज नहीं'}${A.l ? ' · छुट्टी ' + A.l : ''}</div></div>
        <div class="bx"><h4>व्यक्तित्व और व्यवहार</h4><table class="ql">${QUAL.map(q => `<tr><td>${q}</td><td>${esc(note.q[q] || '—')}</td></tr>`).join('')}</table></div></div>
      <div class="bx"><h4>शिक्षक की टिप्पणी</h4><div class="rm">${esc(remark) || '&nbsp;'}</div></div>
      ${res}<div class="gs">ग्रेड: A+ (90% से ऊपर) · A (75–89) · B (60–74) · C (45–59) · D (33–44) · E (33 से कम) · हर विषय में 33% पर पास</div>
      <div class="rs">${sig('कक्षा अध्यापक', 't')}<span>अभिभावक</span>${sig('प्रधानाचार्य', 'p')}</div></div></div>`;
  }
  async function printReports(list) {
    if (!list.length || !list[0]) { toast('इस कक्षा में कोई छात्र नहीं।'); return; }
    printWith(async () => { toast('रिपोर्ट कार्ड तैयार हो रहे हैं…'); const A = await attOf(list); const pages = []; for (const s of list) pages.push(reportHTML(s, await photoUrl(s.id), A[s.id])); return RC_CSS + pages.join(''); }, list.length === 1 ? 'रिपोर्ट कार्ड ' + list[0].name : 'रिपोर्ट कार्ड ' + list[0].cls, { theme: 'rc' });
  }


  /* ================= events ================= */
  $('#app').addEventListener('click', async e => {
    const t = e.target.closest('[data-do],[data-stu],[data-cls],[data-v]'); if (!t) return;
    if (t.closest('.sb-nav')) return;
    if (t.dataset.v) { const sid = t.closest('.seg').dataset.sid; ui.draft.r[sid] = t.dataset.v; t.parentNode.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === t)); return; }
    if (t.dataset.stu) return stuView(t.dataset.stu);
    if (t.dataset.cls && !t.dataset.do) { ui.cls = t.dataset.cls; ui.st = 'active'; location.hash = 'stu'; return; }
    const id = t.dataset.id;
    switch (t.dataset.do) {
      case 'admit': return admitForm();
      case 'pay': return payForm(id);
      case 'rc': return receipt(id, t.dataset.p);
      case 'retry': return pRetry();
      case 'reload': Object.keys(localStorage).filter(k => k.startsWith('msvm.p.')).forEach(k => ls.del(k)); location.reload(); return;
      case 'promote': return promoteForm();
      case 'certNew': return certForm(t.dataset.t);
      case 'sigDraw': return sigDraw(id);
      case 'sigDel': return confirmBox(SIG_KEYS[id] + ' हटेंगे।', async () => { await pDelRaw('sign/' + id + '.png'); delete SIG[id]; if (DB.sig) delete DB.sig[id]; save('students.json'); draw(); });
      case 'certTop': return certsFromExam('top');
      case 'certPass': return certsFromExam('pass');
      case 'certTopEx': return certsFromExam('top');
      case 'certRe': { const c = certLog().find(x => x.id === id); if (c) printCerts([c]); return; }
      case 'certDel': { const c = certLog().find(x => x.id === id); return confirmBox(`प्रमाण-पत्र ${c.no} (${c.snap.name}) सूची से हटेगा${c.vPub ? ' और QR से जाँचने पर "नहीं मिला" दिखेगा' : ''}।`, async () => { if (c.vPub) { try { await pushVerify([], [c.vc]); } catch (e) { toast('वेबसाइट से नहीं हटा (इंटरनेट?)। फिर कोशिश करें।', 6000); return; } } DB.certs = certLog().filter(x => x.id !== id); save('students.json'); draw(); }); }
      case 'rcNote': return rcNoteForm(id);
      case 'rcOne': return printReports([DB.students[id]]);
      case 'rcAll': return printReports(stuList(ui.rcCls || classes()[0], 'active'));
      case 'seed': return confirmBox('लगभग 40 नमूना छात्र, स्टाफ़, फीस, हाज़िरी, परीक्षा और हिसाब जोड़े जाएँगे (सिर्फ़ देखने के लिए)। बाद में सेटिंग से हटा सकते हैं।', async () => { await seedDemo(); draw(); toast('नमूना डेटा जुड़ गया।'); }, 'हाँ, जोड़ें');
      case 'wipe': return confirmBox('सारे छात्र, फीस, हाज़िरी, परीक्षा, स्टाफ़ और हिसाब हमेशा के लिए मिट जाएँगे। पहले बैकअप ले लें।', async () => { DB.students = {}; DB.rc = 0; DB.certs = []; DB.certNo = 0; STAFF.staff = {}; ACC.items = []; EX.exams = {}; Object.keys(ATT).forEach(k => { ATT[k].days = {}; save('attendance/' + k + '.json'); }); ['students.json', 'staff.json', 'accounts.json', 'exams.json'].forEach(save); ls.set('msvm.demoWiped', '1'); draw(); toast('सारा डेटा मिटा दिया।'); }, 'हाँ, सब मिटाएँ');
      case 'r1': { const c = $('#repC').value; return download('chhatra-suchi' + (c ? '-' + c : '') + '-' + td() + '.csv', csv([['प्रवेश सं.', 'नाम (हिंदी)', 'Name (English)', 'कक्षा', 'रोल', 'लिंग', 'जन्म तिथि', 'पिता', "Father's name", 'माता', 'मोबाइल', 'पता', 'मासिक फीस', 'बकाया']].concat(stuList(c, 'active').map(s => [s.sr, s.name, s.nameEn, s.cls, s.roll, s.sex, s.dob, s.father, s.fatherEn, s.mother, s.mob, s.addr, s.fee, Math.max(0, fee(s).due)]))), 'text/csv'); }
      case 'r2': { const c = $('#repC').value, m = $('#repM').value; const A = await att(m); const days = Object.keys(A.days).sort(); const rows = [['कक्षा', 'नाम', 'रोल'].concat(days.map(d => +d.slice(8))).concat(['उपस्थित', 'अनुपस्थित', '%'])]; (c ? [c] : classes()).forEach(cl => stuList(cl, 'active').forEach(s => { let P = 0, Ab = 0; const r = days.map(d => { const v = A.days[d][cl] && A.days[d][cl][s.id]; if (v === 'A') Ab++; else if (v) P++; return { P: 'उ', A: 'अ', L: 'छु' }[v] || ''; }); rows.push([cl, s.name, s.roll].concat(r).concat([P, Ab, P + Ab ? Math.round(P * 100 / (P + Ab)) : ''])); })); return download('haziri-' + m + '.csv', csv(rows), 'text/csv'); }
      case 'r3': { const c = $('#repC').value; return download('fees-report-' + td() + '.csv', csv([['नाम', 'कक्षा', 'पिता', 'मोबाइल', 'मासिक फीस', 'देय', 'जमा', 'बकाया']].concat(stuList(c, '').map(s => { const f = fee(s); return [s.name, s.cls, s.father, s.mob, s.fee, f.payable, f.paid, Math.max(0, f.due)]; }))), 'text/csv'); }
      case 'r4': { const e = EX.exams[$('#repE').value]; if (!e) { toast('पहले परीक्षा बनाएँ।'); return; } const { rows, tot } = examCalc(e); return download('result-' + e.cls + '-' + td() + '.csv', csv([['रोल', 'नाम'].concat(e.subs.map(x => x.n + ' (' + x.max + ')')).concat(['कुल (' + tot + ')', '%', 'ग्रेड', 'स्थान', 'परिणाम'])].concat(rows.filter(r => r.filled).map(r => [r.s.roll, r.s.name].concat(e.subs.map((_, i) => r.m[i])).concat([r.sum, r.pct, r.grade, r.rank, r.pass ? 'उत्तीर्ण' : 'अनुत्तीर्ण'])))), 'text/csv'); }
      case 'idBulk': return printIds(stuList(ui.cls, 'active'));
      case 'bulkExtra': return bulkExtraForm();
      case 'allP': stuList(ui.attCls, 'active').forEach(s => ui.draft.r[s.id] = 'P'); { const y = scrollY; draw(); scrollTo(0, y); } return;
      case 'saveAtt': {
        const mo = ui.attDate.slice(0, 7); const A = await att(mo); const r = {}; stuList(ui.attCls, 'active').forEach(s => { if (ui.draft.r[s.id]) r[s.id] = ui.draft.r[s.id]; });
        if (!Object.keys(r).length) { toast('पहले हाज़िरी लगाएँ।'); return; }
        A.days[ui.attDate] = A.days[ui.attDate] || {}; A.days[ui.attDate][ui.attCls] = r; save('attendance/' + mo + '.json'); ui.draft = null; toast('हाज़िरी सेव हुई।'); const y = scrollY; draw(); scrollTo(0, y); return;
      }
      case 'absentWa': {
        const ab = stuList(ui.attCls, 'active').filter(s => ui.draft.r[s.id] === 'A');
        return M.openEd(`<h2 style="margin:0">अनुपस्थित बच्चों के घर सूचना</h2><p class="help" style="margin:0">हर नाम पर दबाएँ, WhatsApp पर संदेश तैयार मिलेगा।</p><div class="list">${ab.map(s => s.mob ? `<a class="btn btn-line" target="_blank" rel="noopener" href="${esc(wa(s.mob, `नमस्ते, ${SCHOOL.name} की ओर से सूचना: ${s.name} (${s.cls}) आज ${fd(ui.attDate)} को विद्यालय में अनुपस्थित है।`))}">${esc(s.name)}</a>` : `<span class="empty">${esc(s.name)} — मोबाइल नंबर नहीं है</span>`).join('')}</div><div class="row"><button type="button" class="btn btn-line" data-x="close">बंद करें</button></div>`, a => { if (a === 'close') closeEd(); });
      }
      case 'exNew': return examForm();
      case 'exEdit': return examForm(EX.exams[id]);
      case 'exOpen': ui.exam = id; draw(); scrollTo(0, 0); return;
      case 'exBack': ui.exam = null; draw(); return;
      case 'saveMk': {
        const ex = EX.exams[ui.exam]; ex.marks = ex.marks || {}; let bad = false;
        document.querySelectorAll('#mk tbody tr').forEach(tr => { ex.marks[tr.dataset.sid] = [...tr.querySelectorAll('input.mk')].map(i => { const x = i.value.trim(); if (x !== '' && (+x < 0 || +x > +i.max)) bad = true; return x; }); });
        if (bad) { toast('कुछ अंक पूर्णांक से ज़्यादा या शून्य से कम हैं।'); return; }
        save('exams.json'); toast(ex.published ? 'अंक सेव हुए। वेबसाइट पर बदलने के लिए "परिणाम अपडेट करें" दबाएँ।' : 'अंक सेव हुए।'); draw(); return;
      }
      case 'ms': { const ex = EX.exams[ui.exam]; const { rows, tot } = examCalc(ex); const r = rows.find(x => x.s.id === id); return printWith(() => docHead() + marksheetHTML(ex, r, tot), 'अंकपत्र ' + r.s.name, { theme: 'ms' }); }
      case 'msAll': { const ex = EX.exams[ui.exam]; const { rows, tot } = examCalc(ex); const f = rows.filter(r => r.filled); if (!f.length) { toast('पहले अंक भरें।'); return; } return printWith(() => docHead() + f.map(r => marksheetHTML(ex, r, tot)).join('<div style="page-break-after:always"></div>'), 'अंकपत्र ' + ex.name, { theme: 'ms' }); }
      case 'pubRes': { const ex = EX.exams[ui.exam]; t.disabled = true; t.textContent = 'प्रकाशित हो रहा है…'; try { const miss = await publishResult(ex); toast('परिणाम वेबसाइट पर भेज दिया। 1–3 मिनट में दिखेगा।' + (miss ? ` (${miss} बच्चों का रोल नंबर नहीं है, उनका परिणाम नहीं दिखेगा)` : ''), 6000); } catch (err) { toast(err.message, 6000); } draw(); return; }
      case 'unpubRes': { const ex = EX.exams[ui.exam]; return confirmBox('यह परिणाम वेबसाइट से हटेगा।', async () => { try { await unpublish(ex); toast('वेबसाइट से हटा दिया।'); } catch (err) { toast(err.message, 6000); } draw(); }); }
      case 'stNew': return staffForm();
      case 'stView': return staffView(id);
      case 'salPay': return salForm(id);
      case 'accNew': return accForm(null, t.dataset.t);
      case 'accEdit': return accForm(ACC.items.find(x => x.id === id));
      case 'backup': { const months = Object.keys(localStorage).filter(k => k.startsWith('msvm.p.attendance/')); const att = {}; months.forEach(k => { try { att[k.slice(7)] = JSON.parse(localStorage.getItem(k)).data; } catch (er) {} }); return download('msvm-backup-' + td() + '.json', JSON.stringify({ students: DB, staff: STAFF, accounts: ACC, exams: EX, attendance: att }, null, 1), 'application/json'); }
      case 'csvStu': return download('chhatra-suchi-' + td() + '.csv', csv([['प्रवेश संख्या', 'नाम', 'कक्षा', 'रोल', 'लिंग', 'जन्म तिथि', 'पिता', 'माता', 'मोबाइल', 'आधार', 'वर्ग', 'पता', 'प्रवेश तिथि', 'मासिक फीस', 'बकाया', 'स्थिति']].concat(stuList(ui.cls, ui.st).map(s => [s.sr, s.name, s.cls, s.roll, s.sex, s.dob, s.father, s.mother, s.mob, s.aadhar, s.cat, s.addr, s.adm, s.fee, Math.max(0, fee(s).due), s.status === 'left' ? 'छोड़ा' : 'पढ़ रहे']))), 'text/csv');
      case 'csvDue': return download('bakaya-' + td() + '.csv', csv([['नाम', 'कक्षा', 'पिता', 'मोबाइल', 'देय', 'जमा', 'बकाया']].concat(stuList(ui.feeCls, '').map(s => [s, fee(s)]).filter(([, f]) => f.due > 0).sort((a, b) => b[1].due - a[1].due).map(([s, f]) => [s.name, s.cls, s.father, s.mob, f.payable, f.paid, f.due]))), 'text/csv');
      case 'csvAtt': { const RM = ATT[ui.repMonth]; const days = Object.keys(RM.days).filter(d => RM.days[d][ui.repCls]).sort(); return download('haziri-' + ui.repCls + '-' + ui.repMonth + '.csv', csv([['नाम', 'रोल'].concat(days.map(d => +d.slice(8)))].concat(stuList(ui.repCls, 'active').map(s => [s.name, s.roll].concat(days.map(d => ({ P: 'उ', A: 'अ', L: 'छु' }[RM.days[d][ui.repCls][s.id]] || '')))))), 'text/csv'); }
      case 'csvAcc': { const k = ui.accMonth; const rows = [['तारीख', 'प्रकार', 'विवरण', 'आय', 'खर्च']]; allPays().filter(([, p]) => p.d.startsWith(k)).forEach(([s, p]) => rows.push([p.d, 'फीस', s.name + ' (' + s.cls + ') ' + p.rc, p.amt, ''])); Object.values(STAFF.staff).forEach(s => (s.pay || []).filter(p => (p.d || '').startsWith(k)).forEach(p => rows.push([p.d, 'वेतन', s.name + ' — ' + monthName(p.month), '', p.amt]))); ACC.items.filter(x => x.d.startsWith(k)).forEach(x => rows.push([x.d, x.cat, x.note, x.type === 'in' ? x.amt : '', x.type === 'out' ? x.amt : ''])); rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]))); return download('hisab-' + k + '.csv', csv(rows), 'text/csv'); }
    }
  });
  $('#app').addEventListener('input', e => { const id = e.target.id; if (!['q', 'fq', 'sq'].includes(id)) return; ui[id] = e.target.value; const pos = e.target.selectionStart; draw(); const q = $('#' + id); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (_) {} } });
  $('#app').addEventListener('change', e => {
    const id = e.target.id, v = e.target.value;
    const map = { fCls: 'cls', fSt: 'st', feeCls: 'feeCls', attDate: 'attDate', attCls: 'attCls', repMonth: 'repMonth', repCls: 'repCls', accMonth: 'accMonth', rcCls: 'rcCls' };
    if (!map[id]) return; ui[map[id]] = v; if (id === 'attCls') ui.repCls = v; draw();
  });
  $('#app').addEventListener('change', e => { if (e.target.id === 'qrOn') { DB.qrOff = !e.target.checked; save('students.json'); toast(e.target.checked ? 'QR कोड चालू।' : 'QR कोड बंद।'); } });
  $('#app').addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.sigfile; if (!k) return; const f = e.target.files[0]; e.target.value = ''; if (f) sigFile(k, f); });
  $('#app').addEventListener('submit', e => {
    if (e.target.id !== 'setForm') return; e.preventDefault(); const f = e.target;
    const cls = f.cls.value.split(/[,،]/).map(x => x.trim()).filter(Boolean);
    DB.start = +f.start.value; DB.classes = cls.length ? cls : DEF_CLASSES.slice(); DB.tcPrefix = f.tcPrefix.value.trim() || 'TC/';
    save('students.json'); $('#app').innerHTML = ''; draw(); toast('सेटिंग सेव हुई।');
  });
})();
