(function () {
  "use strict";
  try {
  const N = 20, DURATION = 40 * 60 * 1000, KEY = "barwa_exam_v1";
  const $ = (id) => document.getElementById(id);
  const ar = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  const LETTERS = ["أ", "ب", "ج", "د"];
  const byId = {};
  window.QUESTIONS.forEach((q) => { byId[q.id] = q; });
  // بعض المتصفحات اللي جوه التطبيقات بتقفل التخزين، فبنستخدم بديل في الذاكرة بدل ما الموقع كله يقف
  const LS = (function () {
    try { const k = "__barwa_t"; window.localStorage.setItem(k, k); window.localStorage.removeItem(k); return window.localStorage; } catch (e) {
      const m = {};
      return { getItem: (k) => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
    }
  })();

  // رقم عشوائي للجهاز عشان نعد الطلاب من غير ما نعرف هما مين
  let vid = LS.getItem("barwa_vid");
  if (!vid) { vid = Math.random().toString(36).slice(2) + Date.now().toString(36); LS.setItem("barwa_vid", vid); }
  const ENDPOINT = window.BARWA_ENDPOINT || "";
  let src = "direct";
  try { src = new URLSearchParams(location.search).get("src") || (document.referrer ? new URL(document.referrer).hostname : "direct"); } catch (e) {}
  const MAIL = window.BARWA_MAIL || "";
  // عدّاد مخفي: أرقام بس من غير أي بيانات شخصية. لو العدّاد واقع، الموقع بيكمل عادي
  const COUNT_NS = window.BARWA_COUNT_NS || "";
  // أجهزتنا (صاحب الموقع واللي بيجرّب) ما بتتعدّش: ?me=1 أو فتح صفحة الأرقام بيعلّم الجهاز، و?me=0 بيشيل العلامة
  let ME = false;
  try {
    const mp = new URLSearchParams(location.search).get("me");
    if (mp === "1") LS.setItem("barwa_me", "1"); else if (mp === "0") LS.removeItem("barwa_me");
    ME = LS.getItem("barwa_me") === "1";
  } catch (e) {}
  function bump(key) {
    if (ME || !COUNT_NS || typeof fetch !== "function") return;
    try {
      const ctl = typeof AbortController === "function" ? new AbortController() : null;
      if (ctl) setTimeout(() => { try { ctl.abort(); } catch (e) {} }, 4000);
      fetch("https://abacus.jasoncameron.dev/hit/" + COUNT_NS + "/" + key, { mode: "no-cors", cache: "no-store", keepalive: true, signal: ctl ? ctl.signal : undefined }).catch(() => {});
    } catch (e) {}
  }
  // عدّ مرة واحدة بس لكل جهاز، عشان الضغط المتكرر أو إعادة الامتحان ما تكبّرش الرقم
  function once(key) {
    try { if (LS.getItem("barwa_once_" + key)) return; LS.setItem("barwa_once_" + key, "1"); } catch (e) { return; }
    bump(key);
  }
  let HOST = "other";
  try { const h = location.hostname || ""; HOST = h.indexOf("github.io") >= 0 ? "gh" : h.indexOf("vercel.app") >= 0 ? "vc" : "other"; } catch (e) {}
  function srcGroup(s) {
    s = String(s || "").toLowerCase();
    if (!s || s === "direct") return "direct";
    if (s === "fb" || s.indexOf("facebook") >= 0 || s === "fb.com" || s.indexOf("fb.me") >= 0) return "fb";
    if (s === "ig" || s.indexOf("instagram") >= 0) return "ig";
    if (s === "x" || s === "t.co" || s === "twitter.com" || s === "x.com" || s.indexOf("twitter") >= 0) return "x";
    if (s === "tt" || s.indexOf("tiktok") >= 0) return "tiktok";
    if (s === "wa" || s.indexOf("whatsapp") >= 0) return "wa";
    if (s === "share") return "share";
    if (s.indexOf("github.io") >= 0 || s.indexOf("vercel.app") >= 0) return "direct";
    return "other";
  }
  // بيبعت إيميل واحد على FormSubmit ويرجّع true لو وصل فعلاً
  function mailSend(mail, tag) {
    return fetch("https://formsubmit.co/ajax/" + MAIL, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(mail),
    }).then((r) => r.json().catch(() => ({ __nojson: true })).then((j) => {
      const ok = r.ok && String(j.success) === "true";
      if (ok) { bump("mail_ok_" + tag); bump("mail_ok_" + HOST); return true; }
      const msg = String(j.message || "");
      if (/activat/i.test(msg)) { bump("mail_activate"); bump("mail_activate_" + HOST); }
      bump("mail_fail_" + HOST); bump("mail_fail_" + tag);
      // سبب الفشل: كود الرد ونوع الرسالة (العدّاد بيحفظ أرقام بس، فبنحوّل السبب لنوع معروف)
      const st = [200, 400, 403, 404, 405, 422, 429, 500, 502, 503].indexOf(r.status) >= 0 ? String(r.status) : "x";
      bump("why_s" + st);
      bump("why_" + (j.__nojson ? "notjson" : /activat/i.test(msg) ? "activate" : /spam/i.test(msg) ? "spam" : /limit|too many|exceed/i.test(msg) ? "limit" : /referer|referrer|web server|origin|domain/i.test(msg) ? "referer" : /invalid|valid email/i.test(msg) ? "invalid" : msg ? "other" : "empty"));
      return false;
    }), () => { bump("why_net"); bump("mail_fail_" + tag); bump("mail_fail_" + HOST); return "net"; });
  }
  // اللي فشل بيتحفظ على الجهاز ويتبعت تاني لما الصفحة تفتح، عشان ما يضيعش
  const OUTBOX = "barwa_outbox";
  function readBox() { try { const v = JSON.parse(LS.getItem(OUTBOX) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  // لو الخطأ من الشبكة، ممكن الإيميل يكون وصل فعلاً، فبنعيده مرتين بس عشان ما يتكررش كتير
  function queueMail(mail, net) {
    try { const box = readBox(); box.push({ mail, n: net ? 29 : 0 }); LS.setItem(OUTBOX, JSON.stringify(box.slice(-20))); } catch (e) {}
  }
  let flushing = false;
  function flushOutbox() {
    if (flushing || !MAIL || typeof fetch !== "function") return;
    const box = readBox(); if (!box.length) return;
    flushing = true;
    try { LS.setItem(OUTBOX, "[]"); } catch (e) {}
    const left = [];
    let chain = Promise.resolve();
    box.forEach((it) => {
      chain = chain.then(() => {
        const m = Object.assign({}, it.mail, { "ملاحظة": "اتبعت تاني بعد ما فشل أول مرة" });
        return mailSend(m, m["النوع"] === "نتيجة" ? "score" : "reg").then((ok) => {
          if (ok === true) bump("mail_resent_ok"); else if (it.n < 30) left.push({ mail: it.mail, n: it.n + 1 });
        });
      });
    });
    chain.catch(() => {}).then(() => {
      flushing = false;
      if (left.length) { try { LS.setItem(OUTBOX, JSON.stringify(readBox().concat(left).slice(-20))); } catch (e) {} }
    });
  }
  setTimeout(() => { try { flushOutbox(); } catch (e) {} }, 3000);
  setTimeout(() => { try { flushOutbox(); } catch (e) {} }, 45000);
  // stage: "تسجيل" أول ما يبدأ، و"نتيجة" لما يخلص
  function sendLead(b, stage) {
    const tasks = [];
    if (MAIL) {
      const mail = {
        _subject: stage === "نتيجة" ? `بروفة البرمجة: نتيجة ${b.name || ""} ${b.score}/20` : `بروفة البرمجة: تسجيل جديد ${b.name || ""}` + (b.score == null ? "" : ` ${b.score}/20`),
        _template: "table",
        "النوع": stage, "الاسم": b.name || "-", "مين": b.role || "-", "رقم الواتساب": b.phone || "-",
        "المحافظة": b.gov || "-", "الإيميل": b.email || "-",
        "الدرجة من 20": b.score == null ? "-" : String(b.score),
        "موافق على الرسائل": "نعم", "جاي منين": src, "رقم الجهاز": vid, "اللينك": HOST === "vc" ? "Vercel" : HOST === "gh" ? "GitHub" : (location.hostname || "-"),
        "ملاحظة": b.flag || "-",
      };
      tasks.push(mailSend(mail, stage === "نتيجة" ? "score" : "reg").then((ok) => { if (ok !== true) { queueMail(mail, ok === "net"); throw new Error("mail"); } }));
    }
    // الشيت بياخد التسجيلات بس (كل طالب مرة واحدة بدرجته)
    if (ENDPOINT && stage === "تسجيل") tasks.push(post(Object.assign({ kind: "lead", stage, vid, src, host: HOST, time: new Date().toISOString() }, b)).then(() => bump("sheet_ok"), () => bump("sheet_fail")));
    return Promise.all(tasks);
  }
  // الإرسال بيحصل في الخلفية، ومهما حصل فيه الامتحان مش بيستناه ولا بيقف بسببه
  function safeSend(b, stage) {
    setTimeout(() => { try { sendLead(b, stage).catch(() => {}); } catch (e) {} }, 0);
  }
  const PKEY = "barwa_profile";
  function profile() { try { return JSON.parse(LS.getItem(PKEY)); } catch (e) { return null; } }
  function post(obj) {
    if (!ENDPOINT) return Promise.resolve();
    const body = JSON.stringify(obj);
    // نص عادي عشان المتصفح ما يعملش طلب استئذان قبله
    return fetch(ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, keepalive: true });
  }
  const COUNTED = { sol_wa: 1, lesson: 1, lesson_yt: 1, visit: 1, start: 1, finish: 1, share: 1, talk: 1, tofas: 1, group: 1, form_view: 1, form_start: 1, form_submit: 1 };
  // دول بيتعدّوا كمان مرة واحدة لكل جهاز (u_)
  const UNIQUE = { start: 1, finish: 1, sol_wa: 1, talk: 1, tofas: 1, group: 1, form_submit: 1, share: 1 };
  function track(type, extra) {
    if (COUNTED[type]) bump(type);
    if (UNIQUE[type]) once("u_" + type);
  }
  track("visit", { src });
  // أول مرة الصفحة تتقفل أو يسيبها: بنعدّ المدة (في خانات) والشاشة اللي كان فيها
  const OPENED = Date.now();
  let leftCounted = false;
  function onLeave() {
    if (leftCounted) return; leftCounted = true;
    try {
      const m = (Date.now() - OPENED) / 60000;
      bump(m < 1 ? "time_0_1" : m < 5 ? "time_1_5" : m < 15 ? "time_5_15" : m < 30 ? "time_15_30" : "time_30p");
      // أرقام نظيفة من ٨ بالليل ١٧ ديسمبر: كل زيارة اتقفلت، واللي منها اتقفلت في أقل من دقيقة
      bump("n_left"); if (m < 1) bump("n_left_fast");
      const scr = ["home", "exam", "result"].filter((id) => { const x = document.getElementById(id); return x && !x.classList.contains("hidden"); })[0] || "home";
      bump("left_" + scr); bump("n_left_" + scr);
    } catch (e) {}
  }
  try {
    window.addEventListener("pagehide", onLeave);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") onLeave(); });
  } catch (e) {}
  bump("visit_" + srcGroup(src)); bump("n_visit_" + srcGroup(src));
  bump("host_" + HOST);
  if (!LS.getItem("barwa_counted")) { LS.setItem("barwa_counted", "1"); bump("visitor"); }
  once("u_visit");

  let state = load();
  let cur = 0, tick = null;

  function load() { try { return JSON.parse(LS.getItem(KEY)); } catch (e) { return null; } }
  function save() {
    try {
      LS.setItem(KEY, JSON.stringify(state));
      // نسخة من آخر امتحان خلص، عشان صفحة الحل تعرض غلطاته حتى لو بدأ امتحان جديد
      if (state && state.done) LS.setItem("barwa_last_done", JSON.stringify({ ids: state.ids, answers: state.answers, at: Date.now() }));
    } catch (e) {}
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function show(id) { ["home", "exam", "result"].forEach((s) => $(s).classList.toggle("hidden", s !== id)); window.scrollTo(0, 0); }

  // عدد الأسئلة من كل درس في كل امتحان، بترتيب المنهج (المجموع ٢٠)
  const QUOTA = [["basics", 2], ["vars", 2], ["math", 2], ["strings", 2], ["if", 3], ["loops", 3], ["arrays", 2], ["functions", 2], ["html", 1], ["css", 1]];

  const MIN_OUT = 15;
  const SEEN_KEY = "barwa_seen";
  const isOut = (q) => ["out", "lines", "code"].includes(q.check) || q.kind === "out";
  function pickIds() {
    const byTopic = {};
    window.QUESTIONS.forEach((q) => (byTopic[q.topic] = byTopic[q.topic] || []).push(q.id));
    // الأسئلة اللي ظهرتله قبل كده بتيجي في الآخر، عشان كل امتحان جديد يبقى فيه أسئلة مختلفة
    let seen = [];
    try { seen = JSON.parse(LS.getItem(SEEN_KEY) || "[]"); } catch (e) {}
    // اللي ما ظهرش خالص الأول، وبعده اللي ظهر من زمان
    const age = (id) => seen.lastIndexOf(id);
    const fresh = (arr) => shuffle(arr.slice()).sort((x, y) => age(x) - age(y));
    let ids = [];
    QUOTA.forEach(([t, n]) => { ids = ids.concat(fresh(byTopic[t] || []).slice(0, n)); });
    if (ids.length < N) ids = ids.concat(shuffle(window.QUESTIONS.map((q) => q.id).filter((id) => !ids.includes(id))).slice(0, N - ids.length));
    ids = ids.slice(0, N);
    // نخلّي أغلب الامتحان أسئلة فيها كود ونسأل هيطبع إيه، زي امتحان توفاس
    let outs = ids.filter((id) => isOut(byId[id])).length;
    shuffle(ids.map((id, i) => i)).forEach((i) => {
      if (outs >= MIN_OUT || isOut(byId[ids[i]])) return;
      const t = byId[ids[i]].topic;
      const alt = fresh(byTopic[t].filter((id) => isOut(byId[id]) && !ids.includes(id)))[0];
      if (alt) { ids[i] = alt; outs++; }
    });
    seen = seen.filter((id) => !ids.includes(id)).concat(ids).slice(-200);
    LS.setItem(SEEN_KEY, JSON.stringify(seen));
    return ids;
  }

  function newExam() {
    const ids = pickIds();
    state = { ids, answers: Array(N).fill(null), startedAt: Date.now(), done: false };
    save(); track("start");
  }

  // لو السؤال بيدّي الناتج والاختيارات أكواد، بنعرض الناتج المطلوب في المربع
  function showCode(box, q) {
    box.textContent = q.want ? q.want : (q.code || "");
    box.classList.toggle("want", !!q.want);
    box.setAttribute("dir", q.want ? "auto" : "ltr");
  }

  // ---------- الامتحان ----------
  // بنعدّ مرة واحدة في كل امتحان لما الطالب يوصل للسؤال ٢ و٥ و١٠ و١٥ و٢٠
  function markProgress() {
    try {
      if (!state || state.done) return;
      const got = state.reach || (state.reach = {});
      let changed = false;
      [2, 5, 10, 15, 20].forEach((n) => { if (cur + 1 >= n && !got[n]) { got[n] = 1; changed = true; bump("q" + n); bump("n_q" + n); } });
      if (changed) save();
    } catch (e) {}
  }
  function renderQ() {
    markProgress();
    const q = byId[state.ids[cur]];
    $("qCounter").textContent = `سؤال ${ar(cur + 1)} من ${ar(N)}`;
    $("qText").textContent = q.q;
    showCode($("qCode"), q);
    const box = $("qOptions"); box.innerHTML = "";
    q.options.forEach((o, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "opt" + (state.answers[cur] === i ? " sel" : "");
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", state.answers[cur] === i);
      b.innerHTML = `<span class="k">${LETTERS[i]}</span><span class="t" dir="auto"></span>`;
      b.querySelector(".t").textContent = o;
      if (q.codeOpts) { b.classList.add("codeopt"); b.querySelector(".t").setAttribute("dir", "ltr"); }
      b.onclick = () => { state.answers[cur] = i; save(); renderQ(); };
      box.appendChild(b);
    });
    $("prevBtn").disabled = cur === 0;
    $("nextBtn").textContent = cur === N - 1 ? "تأكيد" : "التالي";
    $("progressFill").style.width = (state.answers.filter((a) => a !== null).length / N) * 100 + "%";
  }

  function remaining() { return state.startedAt + DURATION - Date.now(); }
  function updateTimer() {
    const ms = Math.max(0, remaining());
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    $("timer").textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    $("timer").classList.toggle("low", ms < 5 * 60000);
    if (ms <= 0) finish(true);
  }

  function openExam() {
    show("exam"); renderQ(); updateTimer();
    clearInterval(tick); tick = setInterval(updateTimer, 500);
  }

  function renderGrid() {
    const g = $("grid"); g.innerHTML = "";
    state.ids.forEach((_, i) => {
      const b = document.createElement("button");
      b.textContent = ar(i + 1);
      b.className = (state.answers[i] !== null ? "done" : "") + (i === cur ? " cur" : "");
      b.onclick = () => { cur = i; closeModal("listModal"); renderQ(); };
      g.appendChild(b);
    });
    const left = state.answers.filter((a) => a === null).length;
    $("unansweredNote").textContent = left ? `فاضل ${ar(left)} سؤال ما اتجاوبش.` : "جاوبت على كل الأسئلة.";
  }
  const openModal = (id) => $(id).classList.remove("hidden");
  const closeModal = (id) => $(id).classList.add("hidden");

  function beginExam() {
    const broken = !state || !state.ids || !state.answers || state.ids.some((id) => !byId[id]);
    if (broken || state.done || remaining() <= 0) newExam();
    cur = state.answers.findIndex((a) => a === null); if (cur < 0) cur = 0;
    openExam();
  }
  $("startBtn").onclick = beginExam;
  $("prevBtn").onclick = () => { if (cur > 0) { cur--; renderQ(); } };
  $("nextBtn").onclick = () => { if (cur < N - 1) { cur++; renderQ(); } else { renderGrid(); openModal("listModal"); } };
  $("listBtn").onclick = () => { renderGrid(); openModal("listModal"); };
  $("closeList").onclick = () => closeModal("listModal");
  $("finishBtn").onclick = () => {
    const left = state.answers.filter((a) => a === null).length;
    $("confirmText").textContent = left ? `لسه فيه ${ar(left)} سؤال من غير إجابة، وهيتحسبوا غلط.` : "مش هتقدر ترجع تغير إجاباتك بعد كده.";
    openModal("confirmModal");
  };
  $("confirmNo").onclick = () => closeModal("confirmModal");
  $("confirmYes").onclick = () => { closeModal("confirmModal"); closeModal("listModal"); finish(false); };

  // ---------- النتيجة ----------
  function scoreOf() { return state.ids.reduce((s, id, i) => s + (state.answers[i] === byId[id].answer ? 1 : 0), 0); }

  function finish(timeUp) {
    if (state.done) return;
    clearInterval(tick);
    state.done = true; state.timeUp = !!timeUp; state.score = scoreOf(); save();
    track("finish", { score: state.score });
    const p = profile();
    if (p) safeSend(Object.assign({}, p, { score: state.score }), "نتيجة");
    renderResult();
  }

  function renderResult() {
    show("result");
    if (state && !state.seenResult) { state.seenResult = true; save(); }
    const sc = state.score;
    $("scoreNum").textContent = ar(sc);
    $("timeUpNote").textContent = state.timeUp ? "الوقت خلص، واتسلمت إجاباتك لوحدها." : "";
    $("scoreMsg").textContent = sc >= 17 ? "ممتاز، إنت جاهز للامتحان." : sc >= 12 ? "كويس، فاضلك شوية وتبقى جاهز." : sc >= 8 ? "محتاج تراجع شوية، والحل بالشرح هيساعدك." : "ولا يهمك، الحل بالشرح هيفرق معاك، وبعده جرّب امتحان جديد.";
    syncLead();
    // بنوريله إجابته وهل هي صح ولا غلط بس. الإجابة الصح والشرح بيوصلوه على الواتساب
    const rv = $("review"); rv.innerHTML = "";
    state.ids.forEach((id, i) => {
      const q = byId[id], mine = state.answers[i], ok = mine === q.answer;
      const d = document.createElement("div"); d.className = "rv" + (ok ? " right" : "");
      d.innerHTML = `<div class="tag"></div><p class="q"></p><pre class="code" dir="ltr"></pre><p class="a mine"></p>`;
      d.querySelector(".tag").textContent = `سؤال رقم ${ar(q.id)}: ` + (ok ? "صح" : mine === null ? "ما اتجاوبش" : "غلط");
      d.querySelector(".q").textContent = q.q;
      showCode(d.querySelector(".code"), q);
      if (q.codeOpts) d.querySelectorAll(".a").forEach((x) => x.classList.add("codea"));
      d.querySelector(".mine").textContent = "إجابتك: " + (mine === null ? "ما جاوبتش" : q.options[mine]);
      rv.appendChild(d);
    });
  }
  // أرقام الأسئلة اللي غلط فيها (رقمها في بنك الأسئلة، نفس الرقم اللي في صفحة الحلول)
  function wrongIds() { return state.ids.filter((id, i) => state.answers[i] !== byId[id].answer).sort((x, y) => x - y); }
  function solMsg() {
    const p = profile(), w = wrongIds();
    let m = "أهلاً، خلصت الامتحان التجريبي في بروفة البرمجة";
    if (p && p.name) m += `، واسمي ${p.name}`;
    m += `، وجبت ${ar(state.score)} من ٢٠.\nعايز الحل بالشرح للأسئلة اللي غلطت فيها.`;
    if (w.length) m += `\nأرقام الأسئلة اللي غلطت فيها: ${w.map((id) => ar(id)).join("، ")}`;
    return m;
  }
  $("solWa").onclick = () => {
    if (!WA) return;
    track("sol_wa"); bump("sol_wa_" + HOST);
    window.open("https://wa.me/" + WA + "?text=" + encodeURIComponent(solMsg()), "_blank", "noopener");
  };
  // خانة "سيب رقمك" اختيارية تحت زرار الواتساب
  function syncLead() {
    const p = profile();
    $("solWa").classList.toggle("hidden", !WA);
    $("leaveNum").classList.toggle("hidden", !!p || !WA);
    $("regBox").classList.toggle("hidden", !!p || !!WA);
    $("regDone").classList.toggle("hidden", !p);
    if (!p && !WA && !syncLead.seen) { syncLead.seen = true; track("form_view"); }
  }
  $("leaveNum").onclick = () => {
    $("leaveNum").classList.add("hidden"); $("regBox").classList.remove("hidden");
    if (!syncLead.seen) { syncLead.seen = true; track("form_view"); }
    updateGo();
    const f = rf.elements.name; if (f && f.focus) f.focus();
  };

  $("retryBtn").onclick = () => { newExam(); cur = 0; openExam(); };
  const siteLink = (src) => `${location.origin}${location.pathname}?src=${src}`;
  const homeText = (src) => `امتحان تجريبي مجاني في البرمجة لأولى ثانوي، بنفس شكل الامتحان: ٢٠ سؤال في ٤٠ دقيقة، ودرجتك على طول.\n${siteLink(src)}`;
  const scoreText = (src) => `جبت ${ar(state.score)} من ٢٠ في امتحان البرمجة التجريبي لأولى ثانوي. جرّب إنت كمان، ٢٠ سؤال في ٤٠ دقيقة ودرجتك على طول:\n${siteLink(src)}`;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.add("hidden"), 2500);
  }
  function toWhatsApp(text) { track("share"); window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener"); }
  async function shareAny(text, url) {
    track("share");
    if (navigator.share) { try { await navigator.share({ title: "بروفة البرمجة", text, url }); } catch (e) {} return; }
    let copied = false;
    try { await navigator.clipboard.writeText(text + "\n" + url); copied = true; } catch (e) {}
    if (copied) toast("اتنسخ، الزقه في أي حتة.");
    else window.prompt("انسخ اللينك ده:", url);
  }
  const WA = String(window.BARWA_WA || "").replace(/\D/g, "");
  if (WA) document.querySelectorAll(".talk").forEach((card) => {
    card.classList.remove("hidden");
    card.querySelectorAll("[data-msg]").forEach((b) => {
      b.onclick = () => { track("talk"); window.open("https://wa.me/" + WA + "?text=" + encodeURIComponent(b.dataset.msg), "_blank", "noopener"); };
    });
  });
  // زرار حل امتحان توفاس: رسالة جاهزة على واتساب صاحب الموقع
  function tofasMsg() {
    const p = profile();
    let m = "أهلاً، عايز حل امتحان توفاس اللي اتعمل في المحافظات.";
    if (p && p.name) m += ` اسمي ${p.name}`;
    if (p && p.gov) m += ` من ${p.gov}`;
    if (state && state.done && state.score != null) m += `، وجبت ${state.score} من 20 في الامتحان التجريبي`;
    return m + ".";
  }
  if (WA) document.querySelectorAll(".tofas, .tofas-mini").forEach((box) => {
    box.classList.remove("hidden");
    const btn = box.matches && box.matches("button") ? box : box.querySelector("button");
    btn.onclick = () => { track("tofas", { where: btn.dataset.where }); window.open("https://wa.me/" + WA + "?text=" + encodeURIComponent(tofasMsg()), "_blank", "noopener"); };
  });
  $("homeWa").onclick = () => toWhatsApp(homeText("wa"));
  $("homeShare").onclick = () => shareAny(homeText("share").split("\n")[0], siteLink("share"));
  $("shareBtn").onclick = () => toWhatsApp(scoreText("wa"));
  $("shareAny").onclick = () => shareAny(scoreText("share").split("\n")[0], siteLink("share"));
  // زرار جروب الواتساب: بيظهر بس لو فيه لينك جروب أو قناة واتساب في config.js
  const GROUP = String(window.BARWA_GROUP || "").trim().split("?")[0];
  if (/^https:\/\/(chat\.whatsapp\.com\/|(www\.)?whatsapp\.com\/channel\/)[A-Za-z0-9]+\/?$/.test(GROUP)) document.querySelectorAll(".group").forEach((card) => {
    card.classList.remove("hidden");
    const a = card.querySelector(".group-go"); a.href = GROUP; a.onclick = () => track("group");
  });
  // نفس أزرار المشاركة في آخر الصفحة بعد المراجعة، عشان محدش يضطر يطلع لفوق
  document.querySelectorAll(".js-share-wa").forEach((b) => (b.onclick = () => toWhatsApp(scoreText("wa_end"))));
  document.querySelectorAll(".js-share-any").forEach((b) => (b.onclick = () => shareAny(scoreText("share_end").split("\n")[0], siteLink("share_end"))));
  document.querySelectorAll(".js-retry").forEach((b) => (b.onclick = () => $("retryBtn").onclick()));

  // ---------- التسجيل قبل الامتحان ----------
  // الأرقام: بنقبل الأرقام العربي والمسافات و +20 و 0020، وبنحوّلها لشكل 01xxxxxxxxx
  const toEn = (v) => String(v).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .replace(/[\s\-().]/g, "").replace(/^(\+|00)20(?=1)/, "0");
  const phoneOk = (v) => /^01[0125]\d{8}$/.test(v);
  // أرقام شكلها مش حقيقي: نفس الرقم متكرر، أو رقمين بيتكرروا، أو أرقام ورا بعض
  function phoneFake(v) {
    const t = v.slice(3);
    if (new Set(t.split("")).size <= 2) return true;
    if ("0123456789012345678".indexOf(t.slice(0, 7)) >= 0 || "9876543210987654321".indexOf(t.slice(0, 7)) >= 0) return true;
    if ("0123456789012345678".indexOf(t.slice(-7)) >= 0 || "9876543210987654321".indexOf(t.slice(-7)) >= 0) return true;
    return false;
  }
  function phoneMsg(v, who) {
    if (!v) return `اكتب ${who}.`;
    if (!/^\d+$/.test(v)) return "الرقم لازم يكون أرقام بس.";
    if (v[0] !== "0") return "الرقم لازم يبدأ بـ 0، زي 01012345678.";
    if (!/^01[0125]/.test(v)) return "الرقم لازم يبدأ بـ 010 أو 011 أو 012 أو 015.";
    if (v.length !== 11) return `الرقم لازم يكون ١١ رقم، وإنت كاتب ${ar(v.length)}.`;
    if (phoneFake(v)) return "الرقم ده شكله مش حقيقي. اكتب رقمك الحقيقي عشان الحل يوصلك.";
    return "";
  }
  const cleanName = (v) => String(v).replace(/\s+/g, " ").trim();
  const CHECKS = {
    name: (el) => {
      const v = cleanName(el.name.value);
      if (!v) return "اكتب اسم الطالب.";
      if (!/^[\u0621-\u064A\u064B-\u0652 ]+$/.test(v)) return "اكتب الاسم بالحروف العربي بس، من غير أرقام أو علامات.";
      const words = v.replace(/[\u064B-\u0652]/g, "").split(" ");
      if (words.filter((w) => w.length >= 2).length < 2) return "اكتب الاسم الأول واسم الأب على الأقل.";
      if (words.some((w) => /(.)\1\1/.test(w) || (w.length >= 3 && new Set(w.split("")).size === 1))) return "الاسم ده شكله مش حقيقي. اكتب اسمك الحقيقي.";
      return "";
    },
    phone: (el) => phoneMsg(toEn(el.phone.value), "رقم الواتساب"),
    gov: () => "",
    email: (el) => {
      const v = el.email.value.trim();
      return !v || /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(v) ? "" : "الإيميل مش مكتوب صح، زي name@gmail.com. لو مش عايز تكتبه سيبه فاضي.";
    },
    consent: (el) => (el.consent.checked ? "" : "علّم على الموافقة عشان نقدر نبعتلك."),
  };
  const ferr = {};
  function fieldErr(k) {
    if (!ferr[k]) {
      const f = rf.elements[k]; const host = f.closest ? f.closest("label") : null;
      const sp = document.createElement("small"); sp.className = "ferr";
      if (host && host.parentNode) host.parentNode.insertBefore(sp, host.nextSibling);
      ferr[k] = sp;
    }
    return ferr[k];
  }
  function filled(k) {
    const f = rf.elements[k];
    if (k === "consent") return !!f.checked;
    return String(f.value || "").trim() !== "";
  }
  function checkField(k) {
    const m = CHECKS[k](rf.elements), good = !m && filled(k);
    const sp = fieldErr(k); sp.textContent = m || (good ? "✓ تمام" : "");
    sp.classList.toggle("good", good);
    const f = rf.elements[k]; if (f.classList) { f.classList.toggle("bad", !!m); f.classList.toggle("good", good); }
    return m;
  }
  // زرار البدء بيفضل مقفول لحد ما كل الخانات المطلوبة تبقى صح
  function updateGo() {
    const left = Object.keys(CHECKS).filter((k) => CHECKS[k](rf.elements)).length;
    const goBtn = rf.querySelector("button[type=submit]"); if (goBtn && goBtn.classList) goBtn.classList.toggle("wait", left > 0);
    $("regErr").textContent = left ? (left === 1 ? "فاضل خانة واحدة." : left === 2 ? "فاضل خانتين." : `فاضل ${ar(left)} خانات.`) : "";
    $("regErr").classList.toggle("hint", left > 0);
  }
  function showHello() {
    const p = profile();
    $("hello").textContent = p && p.name ? `أهلاً ${p.name}، جاهز؟` : "جاهز؟ دوس ابدأ وادخل على الأسئلة على طول.";
    $("editReg").classList.toggle("hidden", !p);
  }
  const rf = $("regForm");
  let formStarted = false;
  ["input", "change", "focusin"].forEach((ev) => rf.addEventListener && rf.addEventListener(ev, () => { if (!formStarted) { formStarted = true; track("form_start"); } }));
  Object.keys(CHECKS).forEach((k) => {
    const f = rf.elements[k]; if (!f || !f.addEventListener) return;
    const run = () => { checkField(k); updateGo(); };
    ["input", "change", "blur"].forEach((ev) => f.addEventListener(ev, run));
  });
  // نوضّب شكل الرقم لما يخرج من الخانة
  ["phone"].forEach((k) => { const f = rf.elements[k]; if (f && f.addEventListener) f.addEventListener("blur", () => { const v = toEn(f.value); if (/^\d+$/.test(v)) f.value = v; }); });
  // مش إنت؟ بنمسح البيانات المحفوظة، والفورم يظهر تاني بعد الامتحان الجاي
  $("editReg").onclick = () => { try { LS.removeItem(PKEY); } catch (e) {} showHello(); };
  function submitReg() {
    if ($("result").classList.contains("hidden") || $("regBox").classList.contains("hidden") || !state || !state.done) return;
    const el = rf.elements, err = $("regErr"); err.textContent = ""; err.classList.remove("hint");
    const bad = Object.keys(CHECKS).filter((k) => checkField(k));
    if (bad.length) {
      err.textContent = bad.length === 1 ? "صلّح الخانة اللي باللون الأحمر." : bad.length === 2 ? "صلّح الخانتين اللي باللون الأحمر." : `صلّح الـ ${ar(bad.length)} خانات اللي باللون الأحمر.`;
      const f = rf.elements[bad[0]];
      if (f.scrollIntoView) f.scrollIntoView({ block: "center" });
      if (f.focus && bad[0] !== "gov" && bad[0] !== "consent") f.focus();
      return;
    }
    const b = {
      name: cleanName(el.name.value), role: el.role.value, phone: toEn(el.phone.value),
      gov: el.gov.value, email: el.email.value.trim(),
    };
    try { LS.setItem(PKEY, JSON.stringify(b)); } catch (e) {}
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    track("form_submit");
    // رسالة واحدة فيها البيانات والدرجة. الخانة المخفية لو اتملت بنبعت برضه ونعلّم عليها بس
    const sb = Object.assign({ score: state.score }, b);
    if (el.website && el.website.value) sb.flag = "مشكوك فيه";
    safeSend(sb, "تسجيل");
    syncLead();
  }
  rf.onsubmit = (e) => { e.preventDefault(); submitReg(); };
  // على الموبايل: لما الكيبورد يقفل الصفحة بتتحرك، فالضغطة ساعات ما تتحسبش. بنحسبها من لمسة الصباع نفسها
  function firmTap(btn, fn) {
    if (!btn || !btn.addEventListener) return;
    let sx = 0, sy = 0;
    btn.addEventListener("touchstart", (e) => { const t = e.touches && e.touches[0]; if (t) { sx = t.clientX; sy = t.clientY; } }, { passive: true });
    btn.addEventListener("touchend", (e) => {
      const t = e.changedTouches && e.changedTouches[0];
      if (!t || Math.abs(t.clientX - sx) > 12 || Math.abs(t.clientY - sy) > 12) return;
      e.preventDefault(); fn();
    });
  }
  firmTap(rf.querySelector("button[type=submit]"), submitReg);
  firmTap($("startBtn"), () => beginExam());
  showHello();
  updateGo();
  document.querySelectorAll(".bank-count").forEach((x) => (x.textContent = ar(window.QUESTIONS.length)));

  // لو فيه امتحان شغال أو خلصان قبل كده
  if (state && !state.done && remaining() > 0) $("resumeNote").classList.remove("hidden");
  else if (state && !state.done && remaining() <= 0) { state.done = true; state.timeUp = true; state.score = scoreOf(); save(); }
  if (state && state.done && (!state.seenResult || location.hash === "#result")) renderResult();
  } catch (err) {
    // لو حصل أي خطأ، الصفحة الأولى بتفضل ظاهرة، وبنقوله يفتحها تاني
    try { document.getElementById("jsFail").classList.remove("hidden"); } catch (e) {}
  }
})();
