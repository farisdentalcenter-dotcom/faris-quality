// نسخة CSV من البلاغات للمدير
import { FORMS, STATUS, display } from "./fields.js";

// توقيت بغداد ثابت +3 طول السنة
const local = (iso) => (iso ? new Date(Date.parse(iso) + 3 * 36e5).toISOString().slice(0, 16).replace("T", " ") : "");
const field = (key) => (r) => display(r.data[key]);
const each = (fn) => (r, fw) => fw.map(fn).filter(Boolean).join(" | ");

export const COLUMNS = [
  // مشتركة
  ["رقم البلاغ", (r) => r.ref],
  ["نوع الفورم", (r) => FORMS[r.type].title],
  ["تاريخ التسجيل", (r) => local(r.created_at)],
  ["تاريخ الحدث", field("incident_date")],
  ["وقت الحدث", field("incident_time")],
  ["اسم مقدم البلاغ", field("reporter_name")],
  ["التصنيف", field("category")],
  ["التفاصيل", field("details")],
  ["اسم المريض", field("patient_name")],
  // تحسين الأداء
  ["وظيفة مقدم البلاغ", field("reporter_job")],
  ["الاهمية", field("urgency")],
  ["رقم العيادة", field("room")],
  ["الطبيب", field("doctor")],
  ["يحتاج تدخل الادارة", field("needs_admin")],
  ["تم اجراء فوري", field("action_taken")],
  ["تفاصيل الاجراء", field("action_details")],
  ["اقتراح الحل", field("suggestion")],
  // الملاحظات السرية
  ["اسم الموظف المعني", field("target_name")],
  ["مصدر الملاحظة", field("source")],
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

// نص يبدأ بـ = + - @ ممكن ينفذ كمعادلة داخل الشيت
const safe = (v) => {
  const s = String(v ?? "");
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
};
const cell = (v) => `"${safe(v).replaceAll('"', '""')}"`;

export const buildCsv = (reports) => "\uFEFF" + [COLUMNS.map(([h]) => cell(h)).join(","),
  ...reports.map((r) => COLUMNS.map(([, get]) => cell(get(r, r.forwards))).join(","))].join("\r\n");
