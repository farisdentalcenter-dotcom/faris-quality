// كل التعامل مع Firebase هنا. الصلاحيات الحقيقية بـ firestore.rules، وهذا الملف ما ينعتمد عليه للحماية.
import {
  Bytes, Timestamp, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, runTransaction, serverTimestamp, setDoc, where, writeBatch,
} from "firebase/firestore";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth, db } from "./firebase.js";
import { FORMS, validate } from "./fields.js";

const LINK_DAYS = 30;
export const refOf = (no) => `FQ-${String(no).padStart(4, "0")}`;
const iso = (t) => t?.toDate().toISOString() ?? null;
const expiry = () => Timestamp.fromMillis(Date.now() + LINK_DAYS * 864e5);
const at = (name, id) => doc(db, name, id);
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll("+", "-").replaceAll("/", "_");

// رسالة مفهومة بدل خطأ Firebase
export function explain(e) {
  if (e.shown) return e.message;
  const messages = {
    "permission-denied": "العملية مرفوضة. إذا عندك مانع إعلانات، أوقفه لهذا الموقع وحدّث الصفحة. وإذا أنت داخل كإدارة، سجل خروج وادخل مرة ثانية",
    unavailable: "ما كدرنا نوصل للمنصة. تأكد من الاتصال وحاول مرة ثانية",
    "auth/network-request-failed": "ما كدرنا نوصل للمنصة. تأكد من الاتصال وحاول مرة ثانية",
    "auth/invalid-credential": "الايميل أو كلمة المرور غير صحيحة",
    "auth/wrong-password": "الايميل أو كلمة المرور غير صحيحة",
    "auth/user-not-found": "الايميل أو كلمة المرور غير صحيحة",
    "auth/invalid-email": "الايميل غير صحيح",
    "auth/too-many-requests": "محاولات هواية. انتظر شوية وحاول مرة ثانية",
  };
  console.warn(e.code || e);
  return messages[e.code] || "صار خطأ، حاول مرة ثانية";
}
// تنبيه فارغ للسكربت حتى يفحص القاعدة ويرسل إشعار تلكرام فوراً. إذا فشل، السكربت يفحص وحده كل 5 دقائق.
const PING_URL = "https://script.google.com/macros/s/AKfycbxEN-rQYgcjPee7VhERHtc6KLLspFXJlkEo-WO-JFgu1L1iFlA2doiXAzUZm2tkYoQ_RQ/exec";
function ping() {
  if (PING_URL && !process.env.NEXT_PUBLIC_EMULATOR) fetch(PING_URL, { method: "POST", mode: "no-cors", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true }).catch(() => {});
}
const fail = (message) => Object.assign(new Error(message), { shown: true });

// ---------- المبلّغ ----------

// files: [{ name, mime, bytes: Uint8Array }] بعد الضغط
export async function submitReport(type, answers, files = []) {
  const { data, errors } = validate(type, answers);
  if (Object.keys(errors).length) throw fail("أكو حقول ناقصة أو غير صحيحة");
  const counter = at("counters", "reports");
  for (let attempt = 1; ; attempt++) {
    let used;
    try {
      const ref = await runTransaction(db, async (tx) => {
        used = (await tx.get(counter)).data()?.last ?? 0;
        const no = used + 1, report = at("reports", String(no));
        tx.set(counter, { last: no });
        tx.set(report, { no, type, data, files: files.length, created_at: serverTimestamp() });
        files.forEach((f, i) => tx.set(doc(report, "files", String(i)), { name: f.name.slice(0, 150) || "مرفق", mime: f.mime, bytes: Bytes.fromUint8Array(f.bytes) }));
        return refOf(no);
      });
      ping();
      return ref;
    } catch (e) {
      // إذا شخص ثاني أخذ نفس الرقم بنفس اللحظة، القاعدة ترفض ونعيد برقم جديد
      if (e.code !== "permission-denied" || attempt >= 8 || (await getDoc(counter)).data()?.last === used) throw e;
      await new Promise((r) => setTimeout(r, Math.random() * 200 * attempt));
    }
  }
}
// ---------- المستلم ----------

export async function openLetter(token) {
  if (!/^[\w-]{32}$/.test(token)) return null;
  try {
    const snap = await getDoc(at("letters", token));
    if (!snap.exists()) return null;
    const reply = await getDoc(at("replies", token));
    return { ...snap.data(), ref: refOf(snap.data().no), replied: reply.data() ?? null };
  } catch (e) {
    if (e.code !== "permission-denied") throw e;
    await getDoc(at("counters", "reports")); // العداد مقروء للكل، فإذا انرفض هو هم، المشكلة من App Check مو من الرابط
    return null; // ملغي أو منتهي
  }
}
// المحاولة الثانية تنرفض من القاعدة، فأول وقت فتح يبقى
export const markReceived = (token) => setDoc(at("receipts", token), { at: serverTimestamp() }).catch(() => {});
export async function sendReply(token, type, reply) {
  if (!reply.trim()) throw fail("اكتب الرد");
  try {
    await setDoc(at("replies", token), { type, reply: reply.trim(), at: serverTimestamp() });
    ping();
  } catch (e) {
    throw e.code === "permission-denied" ? fail("وصل ردك من قبل، أو الرابط توقف") : e;
  }
}

// ---------- المدير ----------

export const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logout = () => signOut(auth);
// يرجع true فقط إذا الحساب مسجل كمدير ودخوله بعده صالح
async function adminUser(user) {
  if (!user) return false;
  const { claims } = await user.getIdTokenResult();
  if (Date.now() / 1000 - Number(claims.auth_time) > 43000) { await logout(); return false; }
  return (await getDoc(at("admins", user.uid))).exists();
}
export const watchAdmin = (cb) => onAuthStateChanged(auth, (u) => adminUser(u).catch(() => false).then((ok) => cb({ user: Boolean(auth.currentUser), admin: ok }))); // currentUser: الدخول المنتهي ينطي خانة الدخول، مو رسالة رفض

const all = async (name, ...q) => (await getDocs(query(collection(db, name), ...q))).docs;

function join(reports, forwards, receipts, replies) {
  const got = new Map(receipts.map((d) => [d.id, iso(d.data().at)]));
  const said = new Map(replies.map((d) => [d.id, d.data()]));
  const list = forwards.map((d) => {
    const f = d.data(), reply = said.get(d.id), replied_at = iso(reply?.at);
    return {
      ...f, token: d.id, created_at: iso(f.created_at), notified_at: iso(f.notified_at),
      active: !f.revoked && f.expires_at.toMillis() > Date.now(),
      received_at: got.get(d.id) ?? replied_at, reply: reply?.reply, reply_type: reply?.type, replied_at,
    };
  }).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return reports.map((d) => {
    const r = d.data(), mine = list.filter((f) => f.report_no === r.no);
    const status = r.closed ? "closed" : mine.some((f) => f.replied_at) ? "replied" : mine.some((f) => f.received_at) ? "received" : mine.length ? "sent" : "new";
    return { verification: "قيد التحقق", admin_note: "", ...r, ref: refOf(r.no), created_at: iso(r.created_at), forwards: mine, status };
  });
}

export async function listReports() {
  return join(...await Promise.all([all("reports", orderBy("no", "desc")), all("forwards"), all("receipts"), all("replies")]));
}

export async function getReport(no) {
  const snap = await getDoc(at("reports", String(no)));
  if (!snap.exists()) return null;
  const forwards = await all("forwards", where("report_no", "==", snap.data().no));
  const one = async (name) => (await Promise.all(forwards.map((f) => getDoc(at(name, f.id))))).filter((d) => d.exists());
  const [receipts, replies, files, log] = await Promise.all([
    one("receipts"), one("replies"), snap.data().files ? all(`reports/${no}/files`) : [], all(`reports/${no}/log`, orderBy("at", "desc")),
  ]);
  return {
    ...join([snap], forwards, receipts, replies)[0],
    attachments: files.map((d) => ({ id: d.id, name: d.data().name, mime: d.data().mime, bytes: d.data().bytes.toUint8Array() })),
    log: log.map((d) => ({ id: d.id, action: d.data().action, at: iso(d.data().at) })),
  };
}

const addLog = (batch, no, action) => batch.set(doc(collection(db, "reports", String(no), "log")), { action: action.slice(0, 1000), at: serverTimestamp() });

export async function saveDecision(no, { verification, admin_note, closed }) {
  const batch = writeBatch(db);
  batch.update(at("reports", String(no)), { verification, admin_note: admin_note.trim().slice(0, 3000), closed });
  addLog(batch, no, `تحديث الإدارة: ${verification}${closed ? "، مغلق" : ""}`);
  await batch.commit();
}

// 0770… أو 770… أو +964770… تصير 964770…
export function normalizePhone(v) {
  let d = String(v ?? "").replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (/^07\d{9}$/.test(d)) d = "964" + d.slice(1);
  else if (/^7\d{9}$/.test(d)) d = "964" + d;
  return /^9647\d{9}$/.test(d) ? d : "";
}

export const localPhone = (p) => p.replace(/^964/, "0");

// قائمة أرقام الموظفين، للمدير فقط. رقم المستند هو رقم الواتساب نفسه، فما يتكرر الرقم.
export async function listContacts() {
  return (await all("contacts")).map((d) => ({ phone: d.id, name: d.data().name })).sort((a, b) => a.name.localeCompare(b.name, "ar"));
}
export async function saveContact({ name, phone }, oldPhone) {
  const id = normalizePhone(phone), clean = name.trim().slice(0, 150);
  if (!clean) throw fail("اكتب اسم الموظف");
  if (!id) throw fail("رقم الواتساب غير صحيح. مثال: 07701234567");
  await runTransaction(db, async (tx) => {
    const same = id !== oldPhone && (await tx.get(at("contacts", id))).data();
    if (same) throw fail(`هذا الرقم موجود باسم ${same.name}`);
    tx.set(at("contacts", id), { name: clean });
    if (oldPhone && oldPhone !== id) tx.delete(at("contacts", oldPhone));
  });
  return { name: clean, phone: id };
}
export const deleteContact = (phone) => deleteDoc(at("contacts", phone));

// oldToken = تعديل تحويل ما وصل رده. إذا تغير الرقم يتغير الرابط، حتى المستلم القديم ما يشوف شي.
export async function saveForward(report, { name, phone, intro, allowReply, items }, oldToken) {
  const recipient_phone = normalizePhone(phone), recipient_name = name.trim().slice(0, 150);
  if (typeof allowReply !== "boolean") throw fail("حدد إذا الرد مسموح أو لا");
  if (!recipient_name) throw fail("اكتب اسم المستلم");
  if (!recipient_phone) throw fail("رقم الواتساب غير صحيح. مثال: 07701234567");
  const chosen = FORMS[report.type].fields
    .filter((f) => report.data[f.key] !== undefined && typeof items[f.key] === "string")
    .map((f) => ({ key: f.key, label: f.label, value: items[f.key].trim().slice(0, 3000) })).filter((i) => i.value);
  if (!chosen.length) throw fail("أشّر على حقل واحد على الأقل");

  await runTransaction(db, async (tx) => {
    const old = oldToken && (await tx.get(at("forwards", oldToken))).data();
    if (oldToken && (!old || (await tx.get(at("replies", oldToken))).exists())) throw fail("ما يمكن تعديل هذا التحويل لأن وصل رد عليه. حدّث الصفحة");
    const token = old?.recipient_phone === recipient_phone ? oldToken : newToken();
    const expires_at = expiry(), body = intro.trim().slice(0, 1500);
    tx.set(at("forwards", token), {
      report_no: report.no, recipient_name, recipient_phone, intro: body, items: chosen, allow_reply: allowReply,
      revoked: false, expires_at, created_at: old?.created_at ?? serverTimestamp(),
    });
    // المستلم يوصله المكتوب هنا فقط: لا رقم ولا اسم مبلّغ إلا إذا المدير أشّر عليه
    if (allowReply) tx.set(at("letters", token), { no: report.no, name: recipient_name, intro: body, items: chosen.map(({ label, value }) => ({ label, value })), revoked: false, expires_at });
    if (old) {
      tx.delete(at("receipts", oldToken));
      if (token !== oldToken) tx.delete(at("forwards", oldToken));
      if (token !== oldToken || !allowReply) tx.delete(at("letters", oldToken));
    }
    addLog(tx, report.no, `${old ? "تعديل التحويل" : "تحويل"} إلى ${recipient_name} (${allowReply ? "مع رد" : "بدون رد"}). الحقول: ${chosen.map((i) => i.label).join("، ")}`);
  });
  ping(); // حتى صفحة «التحويلات» بالشيت تتحدث مباشرة
}

export async function setLink(no, token, on) {
  const change = on ? { revoked: false, expires_at: expiry() } : { revoked: true };
  const batch = writeBatch(db);
  batch.update(at("forwards", token), change);
  batch.update(at("letters", token), change);
  addLog(batch, no, on ? "إرجاع رابط المستلم" : "إلغاء رابط المستلم");
  await batch.commit();
}

export async function markNotified(no, token) {
  const batch = writeBatch(db);
  batch.update(at("forwards", token), { notified_at: serverTimestamp() });
  addLog(batch, no, "فتح رسالة الواتساب للإرسال");
  await batch.commit();
}
