// سعر الدهب في مصر لحاسبة السبايك (/gold/).
// بنقرا صفحة أسعار الصاغة من السيرفر (عشان المتصفح ما يقدرش يقراها مباشرة)، ونخزن الرد على Vercel ربع ساعة.
// لو القراية فشلت بنرجّع ok:false، والصفحة بتستخدم آخر سعر معروف وتقول إنه مش متحدث.

const SRC = "https://www.gold-price-today.com/egypt/";
let memo = null; // آخر سعر نجح، طول ما الفانكشن صاحية

const AR = "٠١٢٣٤٥٦٧٨٩";
const digits = s => String(s).replace(/[٠-٩]/g, d => String(AR.indexOf(d)));
const num = s => Number(digits(s).replace(/[,٬\s]/g, ""));

function text(html) {
  return digits(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/٬/g, ",")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ");
}

function parse(html) {
  const t = text(html);
  const row = k => {
    const m = t.match(new RegExp("عيار\\s*" + k + "\\s+([\\d,.]+)\\s*جنيه\\s+([\\d,.]+)\\s*جنيه"));
    if (!m) return null;
    const sell = num(m[1]), buy = num(m[2]);
    if (!(sell > 1000 && sell < 100000 && buy > 1000 && buy <= sell && sell - buy < sell * 0.05)) return null;
    return { sell, buy };
  };
  const k24 = row(24), k21 = row(21);
  if (!k24) return null;

  // وقت التحديث زي ما الموقع كاتبه
  let srcTime = "";
  const tm = digits(html).match(/<time[^>]*>([^<]{4,60})<\/time>/i);
  if (tm) srcTime = tm[1].replace(/\s+/g, " ").trim();

  // جدول الأيام اللي فاتت: اليوم، التاريخ، عيار 24، عيار 21
  const hist = [];
  const re = /(السبت|الأحد|الاحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الاربعاء|الخميس|الجمعة)\s+(\d{1,2})\s+([^\s\d]{3,10})\s+([\d,]{4,7})\s+([\d,]{4,7})/g;
  let m;
  while ((m = re.exec(t)) && hist.length < 12) {
    const a = num(m[4]), b = num(m[5]);
    if (a > 1000 && a < 100000 && b > 1000 && b < a) {
      const d = m[2] + " " + m[3];
      if (!hist.some(h => h.d === d)) hist.push({ d, k24: a, k21: b });
    }
  }
  return { k24, k21, srcTime, hist };
}

module.exports = async (req, res) => {
  const send = (code, body, cache) => {
    res.statusCode = code;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", cache);
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.end(JSON.stringify(body));
  };
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    const r = await fetch(SRC, {
      signal: ctl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.5",
      },
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error("status " + r.status);
    const p = parse(await r.text());
    if (!p) throw new Error("parse");
    memo = { ok: true, ...p, src: "gold-price-today.com", at: new Date().toISOString() };
    return send(200, memo, "public, s-maxage=900, stale-while-revalidate=86400");
  } catch (e) {
    if (memo) return send(200, { ...memo, stale: true }, "public, s-maxage=120");
    return send(200, { ok: false, why: String(e && e.message || e).slice(0, 60) }, "public, s-maxage=60");
  }
};

module.exports.parse = parse;
