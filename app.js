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
  const MAIL = window.BARWA_MAIL || "";
  function sendLead(b) {
    const tasks = [];
    if (MAIL) {
      const mail = {
        _subject: "بروفة البرمجة: تسجيل جديد", _template: "table",
        "الاسم": b.name || "-", "رقم الواتساب": b.phone || "-", "الإيميل": b.email || "-",
        "المحافظة": b.gov || "-", "مين": b.role || "-", "الدرجة من 20": b.score == null ? "-" : String(b.score),
        "موافق على الرسائل": "نعم", "رقم الجهاز": b.vid,
      };
      tasks.push(fetch("https://formsubmit.co/ajax/" + MAIL, {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(mail),
      }).then((r) => { if (!r.ok) throw new Error("mail"); }));
    }
    if (ENDPOINT) tasks.push(post(b));
    return Promise.all(tasks);
  }
  function post(obj) {
    if (!ENDPOINT) return Promise.resolve();
    const body = JSON.stringify(obj);
    // نص عادي عشان المتصفح ما يعملش طلب استئذان قبله
    return fetch(ENDPOINT, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body, keepalive: true });
  }
  function track(type, extra) {
    try { post(Object.assign({ kind: "event", type, vid }, extra || {})).catch(() => {}); } catch (e) {}
  }
  const src = new URLSearchParams(location.search).get("src") || (document.referrer ? new URL(document.referrer).hostname : "direct");
  track("visit", { src });

  let state = load();
  let cur = 0, tick = null;

  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function show(id) { ["home", "exam", "result"].forEach((s) => $(s).classList.toggle("hidden", s !== id)); window.scrollTo(0, 0); }

  function newExam() {
    const ids = shuffle(window.QUESTIONS.map((q) => q.id)).slice(0, N);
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

  $("startBtn").onclick = () => {
    if (!state || state.done || remaining() <= 0) newExam();
    cur = state.answers.findIndex((a) => a === null); if (cur < 0) cur = 0;
    openExam();
  };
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
      d.innerHTML = `<div class="tag"></div><p class="q"></p><pre class="code" dir="ltr"></pre><p class="a mine"></p><p class="a right-a"></p><div class="why"></div>`;
      d.querySelector(".tag").textContent = `سؤال ${ar(i + 1)}: ` + (ok ? "صح" : mine === null ? "ما اتجاوبش" : "غلط");
      d.querySelector(".q").textContent = q.q;
      d.querySelector(".code").textContent = q.code || "";
      d.querySelector(".mine").textContent = "إجابتك: " + (mine === null ? "ما جاوبتش" : q.options[mine]);
      d.querySelector(".right-a").textContent = ok ? "" : "الإجابة الصح: " + q.options[q.answer];
      d.querySelector(".why").textContent = q.why;
      rv.appendChild(d);
    });
    const sent = localStorage.getItem("barwa_lead") === "1";
    $("leadForm").classList.toggle("hidden", sent); $("leadDone").classList.toggle("hidden", !sent);
    if (!sent) track("form_view");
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

  $("leadForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, el = f.elements, err = $("leadErr"); err.textContent = "";
    const body = {
      kind: "lead", vid, name: el.name.value.trim(), phone: el.phone.value.trim(), email: el.email.value.trim(),
      gov: el.gov.value, role: el.role.value, consent: el.consent.checked, website: el.website.value, score: state && state.score,
    };
    const phone = body.phone.replace(/[\s\-]/g, "").replace(/^\+?20/, "0").replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email);
    if (!phone && !body.email) { err.textContent = "اكتب رقم واتساب أو إيميل."; return; }
    if (phone && !/^01[0125]\d{8}$/.test(phone)) { err.textContent = "اكتب رقم موبايل مصري صحيح من ١١ رقم."; return; }
    if (body.email && !emailOk) { err.textContent = "اكتب إيميل صحيح."; return; }
    if (!body.consent) { err.textContent = "علّم على الموافقة الأول."; return; }
    body.phone = phone;
    if (body.website) return;
    const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      await sendLead(body);
      localStorage.setItem("barwa_lead", "1");
      f.classList.add("hidden"); $("leadDone").classList.remove("hidden");
    } catch (x) { err.textContent = "النت فصل، جرّب تاني."; btn.disabled = false; }
  };

  // لو فيه امتحان شغال أو خلصان قبل كده
  if (state && !state.done && remaining() > 0) $("resumeNote").classList.remove("hidden");
  else if (state && !state.done && remaining() <= 0) { state.done = true; state.timeUp = true; state.score = scoreOf(); save(); }
  if (state && state.done && location.hash === "#result") renderResult();
})();
