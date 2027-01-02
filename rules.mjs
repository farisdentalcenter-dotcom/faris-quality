// يولد firestore.rules من تعريف الفورمين، حتى القاعدة نفسها ترفض أي حقل أو خيار غير موجود بالفورم.
// التشغيل:  node rules.mjs   (ينعاد بعد أي تغيير على lib/fields.js)
import fs from "node:fs";
import { FORMS, FILES, REPLY_TYPES, VERIFICATION } from "./lib/fields.js";

const list = (a) => `[${a.map((x) => `'${x.replaceAll("'", "\\'")}'`).join(", ")}]`;

function check(f) {
  const v = `d.${f.key}`;
  if (f.type === "multi") return `${v} is list && ${v}.size() > 0 && ${v}.size() <= ${f.options.length} && ${v}.hasOnly(${list(f.options)})`;
  if (f.options) return `${v} in ${list(f.options)}`;
  if (f.type === "date") return `${v} is string && ${v}.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')`;
  if (f.type === "time") return `${v} is string && ${v}.matches('^[0-9]{2}:[0-9]{2}$')`;
  return `text(${v}, ${f.type === "textarea" ? 3000 : 150})`;
}

const forms = Object.entries(FORMS).map(([type, form]) => {
  const fields = form.fields.filter((f) => f.type !== "files");
  const lines = fields.map((f) => (f.required ? `(${check(f)})` : `(!('${f.key}' in d) || (${check(f)}))`));
  return `    function ${type}Form(d) {
      return d is map
        && d.keys().hasOnly(${list(fields.map((f) => f.key))})
        && d.keys().hasAll(${list(fields.filter((f) => f.required).map((f) => f.key))})
        && ${lines.join("\n        && ")};
    }`;
}).join("\n\n");
const types = Object.keys(FORMS).map((t) => `(r.type == '${t}' && ${t}Form(r.data)${FORMS[t].fields.some((f) => f.type === "files") ? "" : " && r.files == 0"})`);

fs.writeFileSync(new URL("firestore.rules", import.meta.url), `// هذا الملف يتولد من rules.mjs. لا تعدله باليد.
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // أي شي ما مذكور هنا مرفوض تلقائياً.

    // المدير: حساب مسجل بمجموعة admins (تنضاف من Firebase Console فقط)، ودخوله ما صارله أكثر من 12 ساعة.
    // التسجيل بحساب جديد ما ينطي أي صلاحية.
    function isAdmin() {
      return request.auth != null
        && request.time.toMillis() / 1000 - request.auth.token.auth_time < 43200
        && exists(/databases/$(database)/documents/admins/$(request.auth.uid));
    }
    function text(v, max) { return v is string && v.size() > 0 && v.size() <= max; }
    function report(id) { return /databases/$(database)/documents/reports/$(id); }
    function activeLetter(token) {
      let l = get(/databases/$(database)/documents/letters/$(token)).data;
      return l.revoked == false && l.expires_at > request.time;
    }

${forms}

    match /admins/{uid} {
      allow get: if request.auth != null && request.auth.uid == uid;
    }

    // عداد أرقام البلاغات: يزيد واحد فقط، وبس ويه بلاغ جديد بنفس الرقم
    match /counters/reports {
      function next(n) {
        return request.resource.data.keys().hasOnly(['last']) && request.resource.data.last == n
          && getAfter(report(string(n))).data.created_at == request.time;
      }
      allow get: if true;
      allow create: if next(1);
      allow update: if next(resource.data.last + 1);
    }

    match /reports/{id} {
      function newReport() {
        let r = request.resource.data;
        return r.keys().hasOnly(['no', 'type', 'data', 'files', 'created_at'])
          && r.keys().hasAll(['no', 'type', 'data', 'files', 'created_at'])
          && r.no is int && string(r.no) == id
          && getAfter(/databases/$(database)/documents/counters/reports).data.last == r.no
          && r.created_at == request.time
          && r.files is int && r.files >= 0 && r.files <= ${FILES.max}
          && (${types.join(" || ")});
      }
      // المبلّغ يرسل فقط. القراءة للمدير فقط، والبلاغ الأصلي ما يتعدل وما ينحذف.
      allow create: if newReport();
      allow read: if isAdmin();
      allow update: if isAdmin()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['verification', 'admin_note', 'closed'])
        && request.resource.data.verification in ${list(VERIFICATION)}
        && request.resource.data.admin_note is string && request.resource.data.admin_note.size() <= 3000
        && request.resource.data.closed is bool;

      // المرفقات تنحفظ بنفس لحظة البلاغ فقط
      match /files/{n} {
        function sameMoment() {
          let r = getAfter(report(id)).data;
          return r.created_at == request.time && int(n) < r.files;
        }
        allow create: if n in ${list(Array.from({ length: FILES.max }, (_, i) => String(i)))}
          && sameMoment()
          && request.resource.data.keys().hasOnly(['name', 'mime', 'bytes'])
          && text(request.resource.data.name, 150)
          && request.resource.data.mime in ${list(FILES.stored)}
          && request.resource.data.bytes is bytes && request.resource.data.bytes.size() <= ${FILES.maxBytes};
        allow read: if isAdmin();
      }
      match /log/{entry} {
        allow read: if isAdmin();
        allow create: if isAdmin() && request.resource.data.keys().hasOnly(['action', 'at'])
          && text(request.resource.data.action, 1000) && request.resource.data.at == request.time;
      }
    }

    // أسماء الموظفين وأرقامهم: للمدير فقط
    match /contacts/{phone} {
      allow read, delete: if isAdmin();
      allow create, update: if isAdmin() && phone.matches('^9647[0-9]{9}$')
        && request.resource.data.keys().hasOnly(['name']) && text(request.resource.data.name, 150);
    }

    // تفاصيل التحويل (الرقم والحقول) للمدير فقط
    match /forwards/{token} {
      allow read: if isAdmin();
      allow create: if isAdmin() && token.size() >= 32;
      allow update: if isAdmin() && (!exists(/databases/$(database)/documents/replies/$(token))
        || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['revoked', 'expires_at', 'notified_at']));
      allow delete: if isAdmin() && !exists(/databases/$(database)/documents/replies/$(token));
    }

    // النص المعتمد اللي يشوفه المستلم. ينقرأ بالرابط السري فقط، وما ينعرض كقائمة.
    match /letters/{token} {
      allow get: if (resource != null && resource.data.revoked == false && resource.data.expires_at > request.time) || isAdmin();
      allow list: if isAdmin();
      allow create: if isAdmin() && token.size() >= 32
        && request.resource.data.keys().hasOnly(['no', 'name', 'intro', 'items', 'revoked', 'expires_at']);
      allow update: if isAdmin()
        && request.resource.data.keys().hasOnly(['no', 'name', 'intro', 'items', 'revoked', 'expires_at'])
        && (!exists(/databases/$(database)/documents/replies/$(token))
          || request.resource.data.diff(resource.data).affectedKeys().hasOnly(['revoked', 'expires_at']));
      allow delete: if isAdmin() && !exists(/databases/$(database)/documents/replies/$(token));
    }

    // وقت فتح الرابط. فتح المدير ما ينحسب.
    match /receipts/{token} {
      allow create: if !isAdmin() && activeLetter(token)
        && request.resource.data.keys().hasOnly(['at']) && request.resource.data.at == request.time;
      allow read, delete: if isAdmin();
    }

    // رد واحد لكل رابط، وما يتعدل
    match /replies/{token} {
      allow get: if isAdmin() || activeLetter(token);
      allow list: if isAdmin();
      allow create: if !isAdmin() && activeLetter(token)
        && request.resource.data.keys().hasOnly(['type', 'reply', 'at'])
        && request.resource.data.type in ${list(REPLY_TYPES)}
        && text(request.resource.data.reply, 3000)
        && request.resource.data.at == request.time;
    }
  }
}
`);
