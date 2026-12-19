// نتايج طلبة لعبة الاستاتيكا لكل مدرس، ولوحة المدرس بتقراها برقم سري المدرس بيختاره أول مرة
// التخزين: نفس Upstash Redis بتاع أكواد الدخول (KV_REST_API_URL و KV_REST_API_TOKEN). لو مش متوصل، اللعبة شغالة عادي واللوحة بتقول كده.
const crypto = require("crypto");
const L = require("./_lib");

const on = () => { const e = L.env(); return !!(e.url && e.token); };
const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f<>&"'`\\]/g, "").trim().replace(/\s+/g, " ").slice(0, n);
// اسم المدرس من اللينك: من غير ألقاب، والهمزات والتاء المربوطة متوحدة، علشان «أحمد» و«احمد» يبقوا نفس المدرس
function normT(s) {
  return clean(s, 60).toLowerCase()
    .replace(/^(مستر|مستر\.|مس|ميس|الأستاذ|الاستاذ|أستاذ|استاذ|أ\/|ا\/|أ\.|mr\.?|mrs\.?|ms\.?|miss)\s*/i, "")
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[\u064B-\u0652]/g, "").trim().slice(0, 40);
}
const tkey = t => crypto.createHash("sha256").update("st|" + normT(t)).digest("hex").slice(0, 20);
const pinHash = (tk, pin) => crypto.createHash("sha256").update("pin|" + tk + "|" + pin + "|" + L.env().token.slice(0, 12)).digest("hex");
const goodDev = d => typeof d === "string" && /^[a-z0-9]{6,40}$/i.test(d);
const int = (v, max) => { const x = Math.floor(Number(v)); return isFinite(x) && x >= 0 ? Math.min(x, max) : 0; };

async function students(tk) {
  const arr = (await L.redis(["HGETALL", "sr:" + tk])) || [];
  const out = [];
  for (let i = 0; i < arr.length; i += 2) {
    try { const o = JSON.parse(arr[i + 1]); o.dev = String(arr[i]).slice(0, 6); out.push(o); } catch (e) {}
  }
  return out;
}

module.exports = async (req, res) => {
  if (req.method === "GET") return L.send(res, 200, { ok: true, on: on() });
  if (req.method !== "POST") return L.send(res, 405, { ok: false });
  if (!on()) return L.send(res, 200, { ok: false, why: "setup" });
  const b = await L.body(req);
  const name = normT(b.t);
  if (!name) return L.send(res, 200, { ok: false, why: "teacher" });
  const tk = tkey(name);
  try {
    if (b.action === "put") {
      if (await L.tooMany("sres", req, 200)) return L.send(res, 429, { ok: false });
      const dev = String(b.dev || ""), r = b.run || {};
      if (!goodDev(dev) || !/^[a-z0-9]{4,20}$/i.test(String(r.id || ""))) return L.send(res, 200, { ok: false, why: "bad" });
      const n = int(r.n, 60), ok = Math.min(int(r.ok, 60), n), si = int(r.si, 3);
      const old = await L.redis(["HGET", "sr:" + tk, dev]);
      let s = {}; try { s = JSON.parse(old || "{}") || {}; } catch (e) { s = {}; }
      const now = Date.now();
      s.name = clean(b.name, 30) || s.name || "";
      s.first = s.first || now; s.last = now;
      s.runs = s.runs && typeof s.runs === "object" ? s.runs : {};
      s.runs[String(r.id)] = [si, ok, n, r.won ? 1 : 0, now, int(r.coins, 5000)];
      const ids = Object.keys(s.runs).sort((x, y) => s.runs[y][4] - s.runs[x][4]);
      ids.slice(60).forEach(k => delete s.runs[k]);
      await L.pipe([["HSET", "sr:" + tk, dev, JSON.stringify(s)], ["SADD", "srt", tk], ["HSETNX", "srn", tk, clean(b.t, 40)]]);
      // ترتيب الطالب بين طلبة نفس المدرس: بعدد الإجابات الصح كلها
      const all = await students(tk), score = x => Object.values(x.runs || {}).reduce((a, r) => a + (r[1] || 0), 0);
      const mine = score(s), rank = 1 + all.filter(x => score(x) > mine).length;
      return L.send(res, 200, { ok: true, rank, of: all.length, right: mine });
    }
    if (b.action === "claim") {
      const pin = String(b.pin || "").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
      if (!/^\d{4,8}$/.test(pin)) return L.send(res, 200, { ok: false, why: "pin" });
      const set = await L.redis(["SETNX", "sp:" + tk, pinHash(tk, pin)]);
      if (set !== 1) return L.send(res, 200, { ok: false, why: "taken" });
      return L.send(res, 200, { ok: true, students: await students(tk) });
    }
    if (b.action === "view") {
      if (await L.tooMany("sview", req, 20)) return L.send(res, 429, { ok: false, why: "slow" });
      const stored = await L.redis(["GET", "sp:" + tk]);
      if (!stored) return L.send(res, 200, { ok: true, claim: true, count: int(await L.redis(["HLEN", "sr:" + tk]), 100000) });
      const pin = String(b.pin || "").replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
      if (!pin || !L.same(stored, pinHash(tk, pin))) { await L.countFail("sview", req); return L.send(res, 200, { ok: false, why: "pin" }); }
      return L.send(res, 200, { ok: true, students: await students(tk) });
    }
    if (b.action === "reset") { // صاحب الموقع بس: لو مدرس نسي رقمه
      const key = req.headers["x-admin-key"] || "";
      if (!L.env().admin || !key || !L.same(key, L.env().admin)) return L.send(res, 401, { ok: false });
      await L.redis(["DEL", "sp:" + tk]);
      return L.send(res, 200, { ok: true });
    }
    return L.send(res, 400, { ok: false });
  } catch (e) {
    return L.send(res, 200, { ok: false, why: "store" });
  }
};
module.exports.normT = normT;
