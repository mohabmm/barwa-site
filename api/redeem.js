// الطالب بيدخل الكود: أول جهاز يستخدمه بيتربط بيه، وأي جهاز تاني بيترفض
const L = require("./_lib");

module.exports = async (req, res) => {
  if (req.method !== "POST") return L.send(res, 405, { ok: false, why: "method" });
  if (!L.configured()) return L.send(res, 200, { ok: true, open: true });
  const b = await L.body(req);
  const g = L.GAMES.includes(b.g) ? b.g : null;
  const code = L.normCode(b.code);
  const dev = b.dev;
  if (!g || !L.goodDev(dev)) return L.send(res, 400, { ok: false, why: "bad" });
  try {
    if (await L.tooMany("redeem", req, 25)) return L.send(res, 429, { ok: false, why: "slow" });
    if (code.length !== 8) { await L.countFail("redeem", req); return L.send(res, 200, { ok: false, why: "notfound" }); }
    const key = "c:" + code;
    let [t, cg, owner] = await L.redis(["HMGET", key, "t", "g", "dev"]);
    if (!t) { await L.countFail("redeem", req); return L.send(res, 200, { ok: false, why: "notfound" }); }
    if (cg !== "all" && cg !== g) return L.send(res, 200, { ok: false, why: "othergame", game: cg });
    if (!owner) {
      const won = await L.redis(["HSETNX", key, "dev", dev]);
      if (won === 1) {
        const now = String(Date.now());
        await L.pipe([["HSETNX", key, "used", now], ["HSET", key, "bound", now]]);
        // العداد بيزيد مرة واحدة بس لكل كود (أول ما يتفعل)
        const first = await L.redis(["HSETNX", key, "counted", "1"]);
        if (first === 1) await L.redis(["HINCRBY", "t:" + t, "used", 1]);
        owner = dev;
      } else {
        owner = await L.redis(["HGET", key, "dev"]);
      }
    }
    if (owner !== dev) return L.send(res, 200, { ok: false, why: "taken" });
    const head = { "Set-Cookie": cg === "all"
      ? L.GAMES.map(x => L.setCookie(L.accessName(x), L.accessValue(x, code, dev)))
      : [L.setCookie(L.accessName(g), L.accessValue(g, code, dev))] };
    return L.send(res, 200, { ok: true }, head);
  } catch (e) {
    return L.send(res, 503, { ok: false, why: "down" });
  }
};
