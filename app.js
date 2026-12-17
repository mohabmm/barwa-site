(function () {
  "use strict";
  const N = 20, DURATION = 40 * 60 * 1000, KEY = "barwa_exam_v1";
  const $ = (id) => document.getElementById(id);
  const ar = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  const LETTERS = ["أ", "ب", "ج", "د"];
  const byId = Object.fromEntries(window.QUESTIONS.map((q) => [q.id, q]));

  // رقم عشوائي للجهاز عشان نعد الطلاب من غير ما نعرف هما مين
  let vid = localStorage.getItem("barwa_vid");
  if (!vid) { vid = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("barwa_vid", vid); }
  const ENDPOINT = window.BARWA_ENDPOINT || "";
  let src = "direct";
  try { src = new URLSearchParams(location.search).get("src") || (document.referrer ? new URL(document.referrer).hostname : "direct"); } catch (e) {}
  const MAIL = window.BARWA_MAIL || "";
  // stage: "تسجيل" أول ما يبدأ، و"نتيجة" لما يخلص
  function sendLead(b, stage) {
    const tasks = [];
    if (MAIL) {
      const mail = {
        _subject: stage === "نتيجة" ? `بروفة البرمجة: نتيجة ${b.name || ""} ${b.score}/20` : `بروفة البرمجة: تسجيل جديد ${b.name || ""}`,
        _template: "table",
        "النوع": stage, "الاسم": b.name || "-", "مين": b.role || "-", "رقم الواتساب": b.phone || "-",
        "رقم ولي الأمر": b.parent || "-", "المحافظة": b.gov || "-", "الإيميل": b.email || "-",
        "الدرجة من 20": b.score == null ? "لسه بيمتحن" : String(b.score),
        "موافق على الرسائل": "نعم", "جاي منين": src, "رقم الجهاز": vid,
      };
      tasks.push(fetch("https://formsubmit.co/ajax/" + MAIL, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(mail), keepalive: true,
      }).then((r) => { if (!r.ok) throw new Error("mail"); }));
    }
    if (ENDPOINT) tasks.push(post(Object.assign({ kind: "lead", stage, vid, src }, b)));
    return Promise.all(tasks);
  }
  const PKEY = "barwa_profile";
  function profile() { try { return JSON.parse(localStorage.getItem(PKEY)); } catch (e) { return null; } }
  function post(obj) {
    if (!ENDPOINT) return Promise.resolve();
    const body = JSON.stringify(obj);
    // نص عادي عشان المتصفح ما يعملش طلب استئذان قبله
    return fetch(ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, keepalive: true });
  }
  function track(type, extra) {
    try { post(Object.assign({ kind: "event", type, vid }, extra || {})).catch(() => {}); } catch (e) {}
  }
  track("visit", { src });

  let state = load();
  let cur = 0, tick = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function show(id) { ["home", "exam", "result"].forEach((s) => $(s).classList.toggle("hidden", s !== id)); window.scrollTo(0, 0); }

  // عدد الأسئلة من كل درس في كل امتحان، بترتيب المنهج (المجموع ٢٠)
  const QUOTA = [["basics", 2], ["vars", 2], ["math", 2], ["strings", 2], ["if", 3], ["loops", 3], ["arrays", 2], ["functions", 2], ["html", 1], ["css", 1]];
  // روابط شرح بالعربي لكل درس (اتراجعت واحدة واحدة إنها عربي وبتشرح الدرس ده)
  const D = "https://coddy.tech/docs/ar/";
  const LESSONS = {
    console: ["الطباعة بـ console.log", D + "javascript/console-and-devtools", "console.log جافاسكريبت"],
    comments: ["التعليقات", D + "javascript/comments", "التعليقات في جافاسكريبت"],
    vars: ["المتغيرات let و const", D + "javascript/let-const-var", "المتغيرات let const جافاسكريبت"],
    ops: ["العمليات الحسابية والمقارنة و && و ||", D + "javascript/operators", "العمليات الحسابية والمنطقية جافاسكريبت"],
    strings: ["النصوص ولزقها بعلامة +", D + "javascript/strings-and-templates", "النصوص في جافاسكريبت"],
    types: ["أنواع البيانات و typeof", D + "javascript/primitive-types", "أنواع البيانات typeof جافاسكريبت"],
    ifelse: ["الشروط if و else if و else", D + "javascript/if-else", "if else جافاسكريبت"],
    for: ["اللفة for", D + "javascript/for-loops", "for loop جافاسكريبت"],
    while: ["اللفة while", D + "javascript/while-loops", "while loop جافاسكريبت"],
    arrays: ["المصفوفات", D + "javascript/arrays", "المصفوفات في جافاسكريبت"],
    functions: ["الدوال و return", D + "javascript/function-declarations", "الدوال function جافاسكريبت"],
    html_tags: ["وسوم HTML", D + "html/tags", "وسوم HTML للمبتدئين"],
    html_headings: ["العناوين h1 لحد h6", D + "html/headings", "العناوين h1 في HTML"],
    html_links: ["اللينكات a و href", D + "html/links", "اللينكات a href في HTML"],
    css_rules: ["طريقة كتابة قاعدة CSS", D + "css/selectors", "أساسيات CSS للمبتدئين"],
    css_color: ["لون الكلام color", D + "css/text-color", "color في CSS"],
    css_bg: ["لون الخلفية background-color", D + "css/background-color", "background-color في CSS"],
    css_font: ["حجم الخط font-size", D + "css/font-size", "font-size في CSS"],
    css_size: ["العرض والطول width و height", D + "css/width-height", "width height في CSS"],
  };
  function pickIds() {
    const byTopic = {};
    window.QUESTIONS.forEach((q) => (byTopic[q.topic] = byTopic[q.topic] || []).push(q.id));
    let ids = [];
    QUOTA.forEach(([t, n]) => { ids = ids.concat(shuffle((byTopic[t] || []).slice()).slice(0, n)); });
    if (ids.length < N) ids = ids.concat(shuffle(window.QUESTIONS.map((q) => q.id).filter((id) => !ids.includes(id))).slice(0, N - ids.length));
    return ids.slice(0, N);
  }

  function newExam() {
    const ids = pickIds();
    state = { ids, answers: Array(N).fill(null), startedAt: Date.now(), done: false };
    save(); track("start");
  }

  // ---------- الامتحان ----------
  function renderQ() {
    const q = byId[state.ids[cur]];
    $("qCounter").textContent = `سؤال ${ar(cur + 1)} من ${ar(N)}`;
    $("qText").textContent = q.q;
    $("qCode").textContent = q.code || "";
    const box = $("qOptions"); box.innerHTML = "";
    q.options.forEach((o, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "opt" + (state.answers[cur] === i ? " sel" : "");
      b.setAttribute("role", "radio"); b.setAttribute("aria-checked", state.answers[cur] === i);
      b.innerHTML = `<span class="k">${LETTERS[i]}</span><span class="t" dir="auto"></span>`;
      b.querySelector(".t").textContent = o;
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
    if (!state || state.done || remaining() <= 0) newExam();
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
    if (p) sendLead(Object.assign({}, p, { score: state.score }), "نتيجة").catch(() => {});
    renderResult();
  }

  function renderResult() {
    show("result");
    const sc = state.score;
    $("scoreNum").textContent = ar(sc);
    $("timeUpNote").textContent = state.timeUp ? "الوقت خلص، واتسلمت إجاباتك لوحدها." : "";
    $("scoreMsg").textContent = sc >= 17 ? "ممتاز، إنت جاهز للامتحان." : sc >= 12 ? "كويس، راجع الأسئلة اللي غلطت فيها تحت." : sc >= 8 ? "محتاج تراجع شوية، الشرح تحت هيساعدك." : "ولا يهمك، راجع الشرح تحت وجرب امتحان جديد.";
    const rv = $("review"); rv.innerHTML = "";
    state.ids.forEach((id, i) => {
      const q = byId[id], mine = state.answers[i], ok = mine === q.answer;
      const d = document.createElement("div"); d.className = "rv" + (ok ? " right" : "");
      d.innerHTML = `<div class="tag"></div><p class="q"></p><pre class="code" dir="ltr"></pre><p class="a mine"></p><p class="a right-a"></p><div class="why"></div><div class="learn hidden"><a class="lesson" target="_blank" rel="noopener"></a><a class="yt" target="_blank" rel="noopener">فيديوهات شرح على يوتيوب</a></div>`;
      d.querySelector(".tag").textContent = `سؤال ${ar(i + 1)}: ` + (ok ? "صح" : mine === null ? "ما اتجاوبش" : "غلط");
      d.querySelector(".q").textContent = q.q;
      d.querySelector(".code").textContent = q.code || "";
      d.querySelector(".mine").textContent = "إجابتك: " + (mine === null ? "ما جاوبتش" : q.options[mine]);
      d.querySelector(".right-a").textContent = ok ? "" : "الإجابة الصح: " + q.options[q.answer];
      d.querySelector(".why").textContent = q.why;
      const L = LESSONS[q.ref];
      if (L && !ok) {
        d.querySelector(".learn").classList.remove("hidden");
        const a = d.querySelector(".lesson"); a.textContent = "راجع الدرس ده: " + L[0]; a.href = L[1];
        d.querySelector(".yt").href = "https://www.youtube.com/results?search_query=" + encodeURIComponent("شرح " + L[2] + " بالعربي");
        a.onclick = () => track("lesson", { ref: q.ref });
      }
      rv.appendChild(d);
    });
  }

  $("retryBtn").onclick = () => { newExam(); cur = 0; openExam(); };
  const siteLink = (src) => `${location.origin}${location.pathname}?src=${src}`;
  const homeText = (src) => `امتحان تجريبي مجاني في البرمجة لأولى ثانوي، بنفس شكل الامتحان: ٢٠ سؤال في ٤٠ دقيقة، ونتيجتك وشرح كل سؤال على طول.\n${siteLink(src)}`;
  const scoreText = (src) => `جبت ${ar(state.score)} من ٢٠ في امتحان البرمجة التجريبي لأولى ثانوي. جرّب إنت كمان، ٢٠ سؤال في ٤٠ دقيقة ونتيجتك والشرح على طول:\n${siteLink(src)}`;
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
  $("homeWa").onclick = () => toWhatsApp(homeText("wa"));
  $("homeShare").onclick = () => shareAny(homeText("share").split("\n")[0], siteLink("share"));
  $("shareBtn").onclick = () => toWhatsApp(scoreText("wa"));
  $("shareAny").onclick = () => shareAny(scoreText("share").split("\n")[0], siteLink("share"));

  // ---------- التسجيل قبل الامتحان ----------
  const toEn = (v) => v.replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[\s\-]/g, "").replace(/^\+?20/, "0");
  const phoneOk = (v) => /^01[0125]\d{8}$/.test(v);
  function showReg(on) {
    $("regBox").classList.toggle("hidden", !on); $("readyBox").classList.toggle("hidden", on);
    const p = profile();
    if (!on && p) $("hello").textContent = `أهلاً ${p.name}، جاهز؟`;
    if (on) track("form_view");
  }
  const rf = $("regForm");
  function syncRole() { $("parentRow").classList.toggle("hidden", rf.elements.role.value !== "طالب"); }
  rf.querySelectorAll("input[name=role]").forEach((r) => r.addEventListener("change", syncRole));
  $("editReg").onclick = () => {
    const p = profile() || {}, el = rf.elements;
    ["name", "phone", "parent", "email", "gov"].forEach((k) => { el[k].value = p[k] || ""; });
    if (p.role) el.role.value = p.role;
    syncRole(); showReg(true);
  };
  rf.onsubmit = (e) => {
    e.preventDefault();
    const el = rf.elements, err = $("regErr"); err.textContent = "";
    const b = {
      name: el.name.value.trim(), role: el.role.value, phone: toEn(el.phone.value.trim()),
      parent: el.role.value === "طالب" ? toEn(el.parent.value.trim()) : "", gov: el.gov.value, email: el.email.value.trim(),
    };
    if (b.name.length < 2) { err.textContent = "اكتب اسم الطالب."; el.name.focus(); return; }
    if (!phoneOk(b.phone)) { err.textContent = "اكتب رقم واتساب مصري صحيح من ١١ رقم."; el.phone.focus(); return; }
    if (b.parent && !phoneOk(b.parent)) { err.textContent = "رقم ولي الأمر مش صحيح، صلّحه أو سيبه فاضي."; el.parent.focus(); return; }
    if (!b.gov) { err.textContent = "اختار المحافظة."; el.gov.focus(); return; }
    if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email)) { err.textContent = "الإيميل مش صحيح، صلّحه أو سيبه فاضي."; el.email.focus(); return; }
    if (!el.consent.checked) { err.textContent = "علّم على الموافقة عشان تبدأ."; return; }
    localStorage.setItem(PKEY, JSON.stringify(b));
    if (!el.website.value) sendLead(b, "تسجيل").catch(() => {});
    showReg(false);
    beginExam();
  };
  showReg(!profile());

  // لو فيه امتحان شغال أو خلصان قبل كده
  if (state && !state.done && remaining() > 0) $("resumeNote").classList.remove("hidden");
  else if (state && !state.done && remaining() <= 0) { state.done = true; state.timeUp = true; state.score = scoreOf(); save(); }
  if (state && state.done && location.hash === "#result") renderResult();
})();
