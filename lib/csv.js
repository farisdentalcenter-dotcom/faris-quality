// نسخة CSV من البلاغات للمدير
import { FORMS, STATUS, display } from "./fields.js";

// توقيت بغداد ثابت +3 طول السنة
const local = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 16).replace("T", " ") : "");
const field = (title, key) => Object.assign([title, (r) => display(r.data[key])], { key });
const each = (fn) => (r, fw) => fw.map(fn).filter(Boolean).join(" | ");

export const COLUMNS = [
  // مشتركة
  ["رقم البلاغ", (r) => r.ref],
  ["نوع الفورم", (r) => FORMS[r.type].title],
  ["تاريخ التسجيل", (r) => local(r.created_at)],
  field("تاريخ الحدث", "incident_date"),
  field("وقت الحدث", "incident_time"),
  field("اسم مقدم البلاغ", "reporter_name"),
  field("التصنيف", "category"),
  field("التفاصيل", "details"),
  field("اسم المريض", "patient_name"),
  // تحسين الأداء
  field("وظيفة مقدم البلاغ", "reporter_job"),
  field("الاهمية", "urgency"),
  field("رقم العيادة", "room"),
  field("الطبيب", "doctor"),
  field("يحتاج تدخل الادارة", "needs_admin"),
  field("تم اجراء فوري", "action_taken"),
  field("تفاصيل الاجراء", "action_details"),
  field("اقتراح الحل", "suggestion"),
  // الملاحظات السرية
  field("اسم الموظف المعني", "target_name"),
  field("مصدر الملاحظة", "source"),
  ["عدد المرفقات", (r) => r.files || ""],
  // الإدارة
  ["الحالة", (r) => STATUS[r.status]],
  ["نتيجة التحقق", (r) => r.verification],
  ["ملاحظة الادارة", (r) => r.admin_note],
  ["حُوّل إلى", each((f) => f.recipient_name)],
  ["تاريخ التحويل", each((f) => local(f.created_at))],
  ["تاريخ الاستلام", each((f) => local(f.received_at))],
  ["رد المستلم", each((f) => f.reply && `${f.reply_type}: ${f.reply}`)],
];

// صفحة «التحويلات»: سطر لكل تحويل، والحقول مثل ما اعتمدها المدير. الحقل اللي ما انرسل بأي تحويل ما ياخذ عمود.
// list: [{ f: التحويل, r: البلاغ }]
export function forwardTable(list) {
  const sent = (f, key) => f.items.find((i) => i.key === key)?.value ?? "";
  const columns = [
    ["رقم البلاغ", (f, r) => r.ref],
    ["نوع الفورم", (f, r) => FORMS[r.type].title],
    ["تاريخ التحويل", (f) => local(f.created_at)],
    ["حُوّل إلى", (f) => f.recipient_name],
    ["رقم المستلم", (f) => f.recipient_phone.replace(/^964/, "0")],
    ...COLUMNS.filter((c) => c.key && list.some(({ f }) => sent(f, c.key))).map((c) => [c[0], (f) => sent(f, c.key)]),
    ["رد المستلم", (f) => (f.reply ? `${f.reply_type}: ${f.reply}` : f.allow_reply ? "بعده ما رد" : "بدون رد")],
  ];
  return { headers: columns.map(([h]) => h), data: list.map(({ f, r }) => columns.map(([, get]) => safe(get(f, r)))) };
}

// نص يبدأ بـ = + - @ ممكن ينفذ كمعادلة داخل الشيت
const safe = (v) => {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
};
const cell = (v) => `"${safe(v).replaceAll('"', '""')}"`;

export const buildCsv = (reports) => "\uFEFF" + [COLUMNS.map(([h]) => cell(h)).join(","),
  ...reports.map((r) => COLUMNS.map(([, get]) => cell(get(r, r.forwards))).join(","))].join("\r\n");
