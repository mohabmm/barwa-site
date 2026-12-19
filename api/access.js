// اللعبة بتسأل: الجهاز ده معاه كود شغال؟ (نفس اللي الـ middleware بيعمله، احتياطي)
const L = require("./_lib");

module.exports = async (req, res) => {
  const g = new URL(req.url, "http://x").searchParams.get("g");
  if (!L.GAMES.includes(g)) return L.send(res, 400, { ok: false });
  if (!L.configured()) return L.send(res, 200, { ok: true, open: true });
  const c = L.cookies(req);
  if (L.isAdminCookie(c.adm)) return L.send(res, 200, { ok: true, admin: true });
  const a = L.readAccess(g, c[L.accessName(g)]);
  if (!a) return L.send(res, 200, { ok: false });
  try {
    const owner = await L.redis(["HGET", "c:" + a.code, "dev"]);
    return L.send(res, 200, { ok: owner === a.dev });
  } catch (e) {
    return L.send(res, 200, { ok: true, unsure: true });
  }
};
