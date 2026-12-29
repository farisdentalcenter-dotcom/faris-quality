// يصغر الصورة بالمتصفح قبل الإرسال حتى تنحفظ بقاعدة البيانات. إعادة الرسم تشيل هم موقع التصوير (GPS) من الصورة.
import { FILES } from "./fields.js";

const TARGET = 300 * 1024;
const fail = (message) => Object.assign(new Error(message), { shown: true });

async function image(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => { throw fail(`«${file.name}» تالف أو مو صورة`); });
  let best;
  for (const side of [1600, 1200, 900]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const g = canvas.getContext("2d");
    g.fillStyle = "#fff"; // خلفية الصور الشفافة
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55]) {
      best = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
      if (best.size <= TARGET) return best;
    }
  }
  return best;
}

export async function prepare(files) {
  const out = [];
  for (const f of files) {
    const blob = f.type === "application/pdf" ? f : await image(f);
    if (blob.size > FILES.maxBytes) throw fail(`«${f.name}» كبير وما كدرنا نصغره`);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (f.type === "application/pdf" && String.fromCharCode(...bytes.subarray(0, 5)) !== "%PDF-") throw fail(`«${f.name}» مو ملف PDF صحيح`);
    out.push({ name: f.name, mime: blob.type, bytes });
  }
  return out;
}
