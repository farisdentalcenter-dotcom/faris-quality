// نص رسالة الواتساب. نفس الدالة للمعاينة وللإرسال، حتى اللي يشوفه المدير هو اللي ينرسل.
// url فارغ = تحويل بدون رد
export function whatsappText({ refNo, name, intro, items, url }) {
  return [
    name,
    intro,
    items.map((i) => `*${i.label}:* ${i.value}`).join("\n"),
    url && `للرد افتح الرابط:\n${url}\nيرجى الرد من خلال الرابط، لأن الردود على الواتساب ما تنسجل بالمنصة.`,
    "مع التقدير،\nإدارة عيادة الفارس",
    `رقم الملاحظة: ${refNo}`,
  ].filter(Boolean).join("\n\n");
}
