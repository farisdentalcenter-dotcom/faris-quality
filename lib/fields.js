// تعريف الفورمين بمكان واحد: الواجهة والتحقق والشيت ولوحة الإدارة كلها تقرأ من هنا.
// share: true  = مؤشر افتراضياً للإرسال إلى الشخص المعني
// sensitive    = مخفي افتراضياً، ود. عامر يقرر إظهاره

const YES_NO = ["نعم", "لا"];

const DOCTORS = [
  "لايوجد", "د.عامر", "د.اسماء", "د.احمد حميد", "د.شهد", "د.ايه", "د.دينا", "د.مريم",
  "د.نورالهدى", "د.لبنى", "د.انعام", "د.زينب", "د.سامر", "د.علي حامد", "د.حسن مرتضى", "د.يوسف",
];

const ROOMS = [
  "Clinic 1", "Clinic 2", "Clinic 3", "Clinic 4", "Clinic 5", "Clinic 6", "Clinic 7",
  "Clinic 8", "Clinic 9", "Clinic 10", "Sterilization", "Reception", "CBCT", "غير مكان",
];

const reporter = { key: "reporter_name", label: "اسم مقدم البلاغ", type: "text", required: true, sensitive: true };
const date = { key: "incident_date", label: "تاريخ الحدث", type: "date", required: true, share: true };
const time = { key: "incident_time", label: "وقت الحدث", type: "time" };

export const FORMS = {
  improvement: {
    title: "تحسين الأداء",
    desc: "الأخطاء والمشاكل التشغيلية وعدم اتباع التعليمات والأجهزة والتجهيزات.",
    fields: [
      { ...reporter, label: "اسم مقدم التقرير" },
      { ...date, label: "التاريخ" },
      time,
      { key: "reporter_job", label: "الوظيفة", type: "radio", required: true, sensitive: true, options: ["طبيب", "سكرتارية", "مساعدة", "تنظيف", "ادارة", "اخرى"] },
      { key: "urgency", label: "مستوى الاهمية", type: "radio", required: true, options: ["عادي", "عاجل"] },
      { key: "needs_admin", label: "هل يحتاج تدخل الادارة؟", type: "radio", required: true, options: YES_NO },
      { key: "patient_name", label: "اسم المريض", type: "text", sensitive: true },
      { key: "doctor", label: "اسم الطبيب", type: "select", required: true, options: DOCTORS },
      { key: "room", label: "رقم العيادة", type: "select", required: true, options: ROOMS, share: true },
      { key: "category", label: "نوع المشكلة", type: "multi", required: true, share: true, options: ["تأخير / عدم التزام", "خطأ اداري", "خطأ طبي", "سوء تعامل مع المريض", "مشكلة بين الكادر", "مشكلة نظافة", "تعقيم", "خلل اجهزة", "نقص تجهيزات", "مخالفة تعليمات", "صيانة", "اخرى", "مشكلة باستخدام Dentolize"] },
      { key: "details", label: "تفاصيل التقرير", type: "textarea", required: true, share: true },
      { key: "action_taken", label: "هل تم اتخاذ اجراء فوري؟", type: "radio", options: YES_NO },
      { key: "action_details", label: "تفاصيل الاجراء ان وجد", type: "textarea", showIf: { key: "action_taken", value: "نعم" } },
      { key: "suggestion", label: "اقتراح حل او توصية", type: "textarea" },
    ],
  },
  confidential: {
    title: "الملاحظات المهنية السرية",
    desc: "النظافة الشخصية والمظهر والسلوك المهني والالتزام والتعامل.",
    fields: [
      reporter,
      { key: "target_name", label: "اسم الموظف المعني", type: "text", required: true },
      { key: "category", label: "نوع الملاحظة", type: "select", required: true, share: true, options: ["النظافة الشخصية", "المظهر المهني", "الزي الرسمي", "السلوك المهني", "التعامل مع المراجعين", "التعامل مع الزملاء", "الحضور والالتزام", "مكافحة العدوى", "الأداء الوظيفي", "التوثيق الطبي", "السرية والخصوصية", "المخالفات المالية", "سلامة المراجعين", "ملاحظة إيجابية", "أخرى"] },
      date,
      time,
      { key: "source", label: "مصدر الملاحظة", type: "radio", required: true, options: ["ملاحظة مباشرة", "شكوى مراجع"] },
      { key: "patient_name", label: "اسم المريض (إن وجد)", type: "text", sensitive: true },
      { key: "details", label: "تفاصيل الملاحظة", type: "textarea", required: true, share: true },
      { key: "files", label: "المرفقات", type: "files" },
    ],
  },
};

export const STATUS = {
  new: "جديد",
  sent: "تم التحويل",
  received: "تم الاستلام",
  replied: "وصل رد",
  closed: "مغلق",
};

export const VERIFICATION = ["قيد التحقق", "مثبت", "غير مثبت"];
export const REPLY_TYPES = ["توضيح", "اعتراض", "تم التصحيح"];

// mb: قبل الضغط. maxBytes: بعد الضغط، لأن حد المستند بـ Firestore ميغابايت واحد. stored: الأنواع اللي تنحفظ.
export const FILES = { max: 5, mb: 15, maxBytes: 900000, accept: "image/jpeg,image/png,image/webp,application/pdf", stored: ["image/jpeg", "application/pdf"] };

// يرجع نص الخطأ، أو فارغ إذا المرفقات مقبولة
export function checkFiles(files) {
  if (files.length > FILES.max) return `الحد الأعلى ${FILES.max} مرفقات`;
  const type = files.find((f) => !FILES.accept.split(",").includes(f.type));
  if (type) return `«${type.name}» نوعه غير مدعوم. المسموح صور JPG وPNG وWebP وملفات PDF`;
  const big = files.find((f) => f.size > FILES.mb * 1048576);
  if (big) return `«${big.name}» أكبر من ${FILES.mb} ميغابايت`;
  const pdf = files.find((f) => f.type === "application/pdf" && f.size > FILES.maxBytes);
  if (pdf) return `«${pdf.name}» كبير. ملف PDF لازم يكون أقل من 0.9 ميغابايت`;
  if (files.some((f) => !f.size)) return "أكو ملف فارغ";
  return "";
}

export function isVisible(field, data) {
  return !field.showIf || data[field.showIf.key] === field.showIf.value;
}

export function display(value) {
  return Array.isArray(value) ? value.join("، ") : value ?? "";
}

// يرجع { data, errors }. أي حقل غير معرّف بالفورم ينهمل.
export function validate(type, input) {
  const data = {};
  const errors = {};
  for (const f of FORMS[type].fields) {
    if (f.type === "files" || !isVisible(f, input)) continue; // المرفقات تنفحص بـ checkFiles
    const raw = input[f.key];
    if (f.type === "multi") {
      const picked = Array.isArray(raw) ? f.options.filter((o) => raw.includes(o)) : [];
      if (f.required && !picked.length) errors[f.key] = "اختر خيار واحد على الأقل";
      if (picked.length) data[f.key] = picked;
      continue;
    }
    const v = typeof raw === "string" ? raw.trim() : "";
    if (!v) {
      if (f.required) errors[f.key] = "هذا الحقل مطلوب";
      continue;
    }
    if (f.options && !f.options.includes(v)) errors[f.key] = "خيار غير صحيح";
    else if (f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[f.key] = "تاريخ غير صحيح";
    else if (v.length > (f.type === "textarea" ? 3000 : 150)) errors[f.key] = "النص طويل";
    else data[f.key] = v;
  }
  return { data, errors };
}
