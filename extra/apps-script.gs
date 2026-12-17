// الكود ده بيستقبل الزيارات والتسجيلات من الموقع ويكتبها في الجدول.
// بيتحط في: الجدول ← الإضافات ← برمجة التطبيقات (Apps Script).

const GOVS = ["القاهرة","الجيزة","القليوبية","الغربية","كفر الشيخ","الإسماعيلية","البحر الأحمر","السويس","شمال سيناء","جنوب سيناء","الإسكندرية","الشرقية","الدقهلية","البحيرة","المنوفية","دمياط","بورسعيد","الفيوم","بني سويف","المنيا","أسيوط","سوهاج","قنا","الأقصر","أسوان","مطروح","الوادي الجديد","أخرى"];
const TYPES = ["visit","start","finish","form_view","share"];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const b = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const vid = /^[a-z0-9]{8,40}$/i.test(b.vid || "") ? b.vid : "anon";
    const now = new Date();

    if (b.kind === "event" && TYPES.indexOf(b.type) >= 0) {
      const score = b.type === "finish" && Number.isInteger(b.score) && b.score >= 0 && b.score <= 20 ? b.score : "";
      const src = typeof b.src === "string" ? b.src.slice(0, 40).replace(/[^\w\-.]/g, "") : "";
      ss.getSheetByName("الزيارات").appendRow([now, b.type, vid, score, src]);
    }

    if (b.kind === "lead" && !b.website && b.consent === true) {
      const phone = /^01[0125]\d{8}$/.test(b.phone || "") ? b.phone : "";
      const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email || "") ? String(b.email).slice(0, 80).toLowerCase() : "";
      if (phone || email) {
        const sh = ss.getSheetByName("التسجيلات");
        const rows = sh.getLastRow() > 1 ? sh.getRange(2, 3, sh.getLastRow() - 1, 2).getValues() : [];
        const dup = rows.some(r => (phone && String(r[0]).replace(/^'/, "") === phone) || (email && r[1] === email));
        if (!dup) {
          const name = String(b.name || "").slice(0, 40).replace(/^[=+\-@]/, "'$&");
          sh.appendRow([now, name, phone ? "'" + phone : "", email,
            GOVS.indexOf(b.gov) >= 0 ? b.gov : "", b.role === "ولي أمر" ? "ولي أمر" : "طالب",
            Number.isInteger(b.score) ? b.score : "", "نعم", vid]);
        }
      }
    }
  } catch (err) {
    // نتجاهل الطلبات الغلط
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput("ok");
}

function doGet() {
  return ContentService.createTextOutput("ok");
}
