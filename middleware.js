// بوابة ألعاب المناهج على Vercel: من غير كود شغال على الجهاز ده، اللعبة بتحوّل لصفحة الكود
export const config = { matcher: ["/game", "/game/", "/game/index.html", "/statics", "/statics/", "/statics/index.html"] };

const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}
function cookie(req, name) {
  const m = (req.headers.get("cookie") || "").split(";").map(s => s.trim()).find(s => s.startsWith(name + "="));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : "";
}

export default async function middleware(request) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || "";
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";
  const admin = process.env.ADMIN_KEY || "";
  if (!url || !token || !admin) return; // لسه ما اتظبطش، اللعب مفتوح زي الأول

  const path = new URL(request.url).pathname;
  const g = path.startsWith("/statics") ? "statics" : "game";

  const adm = cookie(request, "adm").split(".");
  if (adm.length === 2 && adm[1] === await hmac(admin, "adm|" + adm[0])) return;

  const p = cookie(request, "acc_" + g).split(".");
  if (p.length === 3 && p[2] === await hmac(token, g + "|" + p[0] + "|" + p[1])) {
    try {
      const r = await fetch(url, { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(["HGET", "c:" + p[0], "dev"]) });
      const j = await r.json();
      if (j.result === p[1]) return;
    } catch (e) {
      return; // المخزن مش بيرد: الكوكي متوقع صح، فنسيبه يلعب
    }
  }
  return Response.redirect(new URL("/gate/?g=" + g, request.url), 307);
}
