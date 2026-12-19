// صفحة الأدمن: مدرسين، توليد أكواد، عدد المستخدم، وفك ربط كود بجهاز
const L = require("./_lib");

const clean = (s, n) => String(s || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
const num = v => { const x = Number(String(v || "0").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d))); return isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : 0; };

async function teacherList() {
  const ids = (await L.redis(["SMEMBERS", "teachers"])) || [];
  const rows = await L.pipe(ids.map(id => ["HGETALL", "t:" + id]));
  return ids.map((id, i) => {
    const arr = rows[i] || []; const o = {};
    for (let k = 0; k < arr.length; k += 2) o[arr[k]] = arr[k + 1];
    const used = Number(o.used || 0), total = Number(o.total || 0), rate = Number(o.rate || 0);
    return { id, name: o.name || "", phone: o.phone || "", rate, total, used, unused: total - used, money: used * rate, created: Number(o.created || 0) };
  }).sort((a, b) => a.created - b.created);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return L.send(res, 405, { ok: false });
  if (!L.configured()) return L.send(res, 200, { ok: false, why: "setup" });
  if (await L.tooMany("admin", req, 15)) return L.send(res, 429, { ok: false, why: "slow" });
  const key = req.headers["x-admin-key"] || "";
  if (!key || !L.same(key, L.env().admin)) { await L.countFail("admin", req); return L.send(res, 401, { ok: false, why: "key" }); }
  const b = await L.body(req);
  try {
    switch (b.action) {
      case "login":
        return L.send(res, 200, { ok: true }, { "Set-Cookie": [L.setCookie("adm", L.adminCookie())] });
      case "list":
        return L.send(res, 200, { ok: true, teachers: await teacherList() });
      case "addTeacher": {
        const name = clean(b.name, 60);
        if (!name) return L.send(res, 200, { ok: false, why: "name" });
        const id = L.newId();
        await L.pipe([["HSET", "t:" + id, "name", name, "phone", clean(b.phone, 20), "rate", String(num(b.rate)), "created", String(Date.now()), "used", "0", "total", "0"], ["SADD", "teachers", id]]);
        return L.send(res, 200, { ok: true, id });
      }
      case "editTeacher": {
        const t = String(b.id || "");
        if (!(await L.redis(["SISMEMBER", "teachers", t]))) return L.send(res, 200, { ok: false, why: "teacher" });
        await L.redis(["HSET", "t:" + t, "name", clean(b.name, 60) || "-", "phone", clean(b.phone, 20), "rate", String(num(b.rate))]);
        return L.send(res, 200, { ok: true });
      }
      case "generate": {
        const t = String(b.id || "");
        const g = ["game", "statics", "all"].includes(b.g) ? b.g : null;
        const n = Math.floor(Number(b.count));
        if (!g || !(n >= 1 && n <= 500)) return L.send(res, 200, { ok: false, why: "count" });
        if (!(await L.redis(["SISMEMBER", "teachers", t]))) return L.send(res, 200, { ok: false, why: "teacher" });
        const made = [];
        for (let tries = 0; made.length < n && tries < 5; tries++) {
          const want = Array.from({ length: n - made.length }, () => L.newCode());
          const got = await L.pipe(want.map(c => ["HSETNX", "c:" + c, "t", t]));
          want.forEach((c, i) => { if (got[i] === 1) made.push(c); });
        }
        const now = String(Date.now());
        await L.pipe([
          ...made.map(c => ["HSET", "c:" + c, "g", g, "created", now]),
          ["SADD", "tc:" + t, ...made],
          ["HINCRBY", "t:" + t, "total", made.length],
        ]);
        return L.send(res, 200, { ok: true, codes: made.map(L.prettyCode) });
      }
      case "codes": {
        const t = String(b.id || "");
        const list = (await L.redis(["SMEMBERS", "tc:" + t])) || [];
        const info = await L.pipe(list.map(c => ["HMGET", "c:" + c, "g", "used", "dev", "created", "resets"]));
        const codes = list.map((c, i) => { const [g, used, dev, created, resets] = info[i] || []; return { code: L.prettyCode(c), g, used: Number(used || 0), bound: !!dev, created: Number(created || 0), resets: Number(resets || 0) }; })
          .sort((a, b) => (a.created - b.created) || a.code.localeCompare(b.code));
        return L.send(res, 200, { ok: true, codes });
      }
      case "find": {
        const c = L.normCode(b.code);
        const [t, g, used, dev, resets] = c.length === 8 ? await L.redis(["HMGET", "c:" + c, "t", "g", "used", "dev", "resets"]) : [];
        if (!t) return L.send(res, 200, { ok: false, why: "notfound" });
        const name = await L.redis(["HGET", "t:" + t, "name"]);
        return L.send(res, 200, { ok: true, code: L.prettyCode(c), teacher: name, g, used: Number(used || 0), bound: !!dev, resets: Number(resets || 0) });
      }
      case "reset": {
        // الكود بيفضل محسوب على المدرس، بس بيتفك من الجهاز القديم عشان الطالب يدخل من جهازه الجديد
        const c = L.normCode(b.code);
        const t = c.length === 8 ? await L.redis(["HGET", "c:" + c, "t"]) : null;
        if (!t) return L.send(res, 200, { ok: false, why: "notfound" });
        await L.pipe([["HDEL", "c:" + c, "dev"], ["HINCRBY", "c:" + c, "resets", 1]]);
        return L.send(res, 200, { ok: true });
      }
      default:
        return L.send(res, 400, { ok: false, why: "action" });
    }
  } catch (e) {
    return L.send(res, 503, { ok: false, why: "down" });
  }
};
