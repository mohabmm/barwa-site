// أدوات مشتركة لأكواد الدخول (مش رابط، فايلات _ ما بتتنشرش كرابط على Vercel)
const crypto = require("crypto");

const GAMES = ["game", "statics"];
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // من غير O 0 I 1 L عشان ما يتلخبطوش

function env() {
  const e = process.env;
  return {
    url: e.KV_REST_API_URL || e.UPSTASH_REDIS_REST_URL || "",
    token: e.KV_REST_API_TOKEN || e.UPSTASH_REDIS_REST_TOKEN || "",
    admin: e.ADMIN_KEY || "",
  };
}
// الأكواد بتشتغل بس لما المخزن وكلمة سر الأدمن يبقوا متظبطين، قبل كده اللعب مفتوح
function configured() { const c = env(); return !!(c.url && c.token && c.admin); }

async function redis(cmd) {
  const c = env();
  const r = await fetch(c.url, { method: "POST", headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" }, body: JSON.stringify(cmd) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
async function pipe(cmds) {
  if (!cmds.length) return [];
  const c = env();
  const out = [];
  for (let i = 0; i < cmds.length; i += 500) {
    const part = cmds.slice(i, i + 500);
    const r = await fetch(c.url.replace(/\/$/, "") + "/pipeline", { method: "POST", headers: { Authorization: "Bearer " + c.token, "Content-Type": "application/json" }, body: JSON.stringify(part) });
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error((j && j.error) || "pipeline failed");
    j.forEach(x => { if (x.error) throw new Error(x.error); out.push(x.result); });
  }
  return out;
}

const b64u = buf => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hmac = (key, msg) => b64u(crypto.createHmac("sha256", key).update(msg).digest());
function same(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function normCode(s) {
  return String(s || "")
    .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .toUpperCase().replace(/[^A-Z0-9]/g, "");
}
const prettyCode = c => c.slice(0, 4) + "-" + c.slice(4);
function newCode() {
  const b = crypto.randomBytes(8);
  let s = ""; for (let i = 0; i < 8; i++) s += ALPHA[b[i] % ALPHA.length];
  return s;
}
const newId = () => b64u(crypto.randomBytes(6)).replace(/[-_]/g, "x");
const goodDev = d => typeof d === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(d);

// كوكي الدخول: الكود.الجهاز.التوقيع، والتوقيع بمفتاح المخزن عشان محدش يقدر يزوّره
const accessName = g => "acc_" + g;
function accessValue(g, code, dev) { return code + "." + dev + "." + hmac(env().token, g + "|" + code + "|" + dev); }
function readAccess(g, raw) {
  if (!raw) return null;
  const p = raw.split(".");
  if (p.length !== 3) return null;
  const [code, dev, sig] = p;
  if (!same(sig, hmac(env().token, g + "|" + code + "|" + dev))) return null;
  return { code, dev };
}
function adminCookie() { const ts = String(Date.now()); return ts + "." + hmac(env().admin, "adm|" + ts); }
function isAdminCookie(raw) {
  if (!raw || !env().admin) return false;
  const p = raw.split(".");
  return p.length === 2 && same(p[1], hmac(env().admin, "adm|" + p[0]));
}
function cookies(req) {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach(kv => { const i = kv.indexOf("="); if (i > 0) out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim()); });
  return out;
}
const YEAR = 60 * 60 * 24 * 365 * 2;
const setCookie = (name, val) => `${name}=${encodeURIComponent(val)}; Path=/; Max-Age=${YEAR}; HttpOnly; Secure; SameSite=Lax`;

async function body(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch (e) { return {}; } }
  const chunks = []; for await (const c of req) chunks.push(c);
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) { return {}; }
}
function send(res, code, obj, extraHeaders) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (extraHeaders) for (const k in extraHeaders) res.setHeader(k, extraHeaders[k]);
  res.end(JSON.stringify(obj));
}
function ip(req) { return String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "x").split(",")[0].trim(); }

// لو حد بيجرب أكواد كتير غلط من نفس المكان بنوقفه شوية
async function tooMany(kind, req, limit) {
  try { const n = await redis(["GET", "rl:" + kind + ":" + ip(req)]); return Number(n || 0) >= limit; } catch (e) { return false; }
}
async function countFail(kind, req) {
  try { const k = "rl:" + kind + ":" + ip(req); await pipe([["INCR", k], ["EXPIRE", k, 900]]); } catch (e) {}
}

module.exports = { GAMES, env, configured, redis, pipe, hmac, same, normCode, prettyCode, newCode, newId, goodDev,
  accessName, accessValue, readAccess, adminCookie, isAdminCookie, cookies, setCookie, body, send, tooMany, countFail };
