import assert from "node:assert/strict";
import fs from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, collectionGroup, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, Bytes, Timestamp, setLogLevel } from "firebase/firestore";
import * as api from "../lib/db.js";
import { FORMS } from "../lib/fields.js";
import { buildCsv } from "../lib/csv.js";
import { createUser, seedAdmin } from "./seed.mjs";

setLogLevel("silent");
console.error = () => {};
const ok = (m) => console.log("ok  " + m);
const env = await initializeTestEnvironment({ projectId: "demo-fqms", firestore: { host: "127.0.0.1", port: 8280, rules: fs.readFileSync("firestore.rules", "utf8") } });
const uid = await seedAdmin(9299, 8280, "admin@fqms.test", "admin123");
await createUser(9299, "stranger@fqms.test", "stranger1");
const now = Math.floor(Date.now() / 1000);
const pub = env.unauthenticatedContext().firestore();
const stranger = env.authenticatedContext("stranger", { auth_time: now }).firestore();
const expired = env.authenticatedContext(uid, { auth_time: now - 13 * 3600 }).firestore();
const boss = env.authenticatedContext(uid, { auth_time: now }).firestore();
const outsiders = { "بدون دخول": pub, "حساب غريب": stranger, "دخول منتهي": expired };

const REPORTER = "مبلغ تجريبي زيتون", PATIENT = "مريض تجريبي رمان";
const improvement = { reporter_name: REPORTER, reporter_job: "مساعدة", incident_date: "2026-12-28", incident_time: "10:30", room: "Clinic 3", doctor: "لايوجد", patient_name: PATIENT, category: ["تعقيم", "نقص تجهيزات"], details: "=نص تجريبي أصلي", urgency: "عاجل", needs_admin: "نعم" };
const note = { reporter_name: REPORTER, target_name: "موظف تجريبي", category: "الزي الرسمي", incident_date: "2026-12-27", source: "ملاحظة مباشرة", details: "نص سري تجريبي" };
const file = { name: "صورة.jpg", mime: "image/jpeg", bytes: new Uint8Array(300000).fill(7) };

// ---- المبلّغ
await assert.rejects(api.submitReport("improvement", {}));
assert.equal(await api.submitReport("improvement", improvement), "FQ-0001");
assert.equal(await api.submitReport("confidential", note, Array(5).fill(file)), "FQ-0002");
const many = await Promise.all([1, 2, 3].map(() => api.submitReport("confidential", note)));
assert.deepEqual([...many].sort(), ["FQ-0003", "FQ-0004", "FQ-0005"]);
ok("البلاغات تنحفظ برقم متسلسل، حتى إذا انرسلت بنفس اللحظة");
for (const [type, form] of Object.entries(FORMS)) for (const f of form.fields.filter((x) => x.options)) {
  const good = type === "improvement" ? improvement : note;
  if (f.type === "multi") await api.submitReport(type, { ...good, [f.key]: f.options });
}
await api.submitReport("improvement", { ...improvement, action_taken: "نعم", action_details: "x", suggestion: "س".repeat(3000), details: "س".repeat(3000) });
ok("كل الخيارات والنصوص الطويلة المسموحة تنقبل");

// بلاغ مباشر على القاعدة بدون الموقع
let last = (await getDoc(doc(pub, "counters/reports"))).data().last;
const raw = (change = {}, opt = {}) => {
  const no = opt.no ?? last + 1, b = writeBatch(opt.db ?? pub);
  if (!opt.noCounter) b.set(doc(b._firestore ?? pub, "counters/reports"), { last: opt.count ?? no });
  b.set(doc(pub, "reports/" + (opt.id ?? no)), { no, type: "confidential", data: note, files: 0, created_at: serverTimestamp(), ...change });
  opt.more?.(b, no);
  return b.commit();
};
await assertSucceeds(raw()); last++;
const without = ({ reporter_name, ...rest }) => rest;
for (const [change, opt] of [
  [{ type: "other" }], [{ data: without(note) }], [{ data: { ...note, hacked: "x" } }], [{ data: { ...note, category: "غير موجود" } }],
  [{ data: { ...note, details: "س".repeat(3001) } }], [{ data: { ...note, details: 5 } }], [{ data: { ...note, source: "تدقيق إداري" } }],
  [{ type: "improvement", data: { ...improvement, category: ["تعقيم", "x"] } }], [{ type: "improvement", data: improvement, files: 1 }],
  [{ verification: "مثبت" }], [{ closed: true }], [{ created_at: Timestamp.fromMillis(0) }], [{ files: 9 }],
  [{}, { noCounter: true }], [{}, { no: last + 5 }], [{}, { count: last + 9 }], [{}, { id: "abc" }], [{}, { no: 1 }],
]) await assertFails(raw(change, opt));
await assertFails(setDoc(doc(pub, "counters/reports"), { last: 0 }));
await assertFails(updateDoc(doc(pub, "counters/reports"), { last: last + 1 }));
ok("القاعدة ترفض البلاغ الناقص أو المزور حتى إذا انرسل بدون الموقع");

const withFile = (f, n = "0", files = 1) => raw({ files }, { more: (b, no) => b.set(doc(pub, `reports/${no}/files/${n}`), f) });
const bytes = Bytes.fromUint8Array(new Uint8Array(100));
await assertSucceeds(withFile({ name: "a.jpg", mime: "image/jpeg", bytes })); last++;
for (const a of [[{ name: "a.svg", mime: "image/svg+xml", bytes }], [{ name: "a.html", mime: "text/html", bytes }], [{ name: "a", mime: "image/jpeg", bytes: "x" }],
  [{ name: "a.jpg", mime: "image/jpeg", bytes: Bytes.fromUint8Array(new Uint8Array(900001)) }], [{ name: "a.jpg", mime: "image/jpeg", bytes }, "7"], [{ name: "a.jpg", mime: "image/jpeg", bytes }, "1"]]) await assertFails(withFile(...a));
await assertFails(setDoc(doc(pub, "reports/1/files/0"), { name: "a.jpg", mime: "image/jpeg", bytes }));
ok("المرفقات: الأنواع الخطرة والكبيرة والإضافة على بلاغ قديم كلها تنرفض");

// ---- المدير
await assert.rejects(api.login("admin@fqms.test", "wrong"));
await api.login("admin@fqms.test", "admin123");
let r1 = await api.getReport(1);
const base = { name: "موظف تجريبي", phone: "0770 000 0000", intro: "تحية طيبة", allowReply: true, items: { category: "تعقيم", details: "نص معدل من الإدارة", hacked: "x" } };
await assert.rejects(api.saveForward(r1, { ...base, phone: "123" }));
await assert.rejects(api.saveForward(r1, { ...base, allowReply: null }));
await api.saveForward(r1, base);
r1 = await api.getReport(1);
const token = r1.forwards[0].token;
assert.equal(r1.status, "sent");
const r2 = await api.getReport(2);
assert.equal(r2.attachments.length, 5);
assert.deepEqual(r2.attachments[0].bytes, file.bytes);
await api.saveDecision(2, { verification: "مثبت", admin_note: "سري", closed: false });
ok("المدير يدخل ويشوف البلاغ ومرفقاته ويحوله");

// ---- محاولات الاختراق
for (const [who, db] of Object.entries(outsiders)) {
  for (const c of ["reports", "forwards", "letters", "receipts", "replies", "admins", "counters", "reports/2/files", "reports/2/log"]) await assertFails(getDocs(collection(db, c)));
  for (const g of ["files", "log"]) await assertFails(getDocs(collectionGroup(db, g)));
  for (const d of ["reports/1", "reports/999", "forwards/" + token, "reports/2/files/0", "receipts/" + token, "admins/x", "other/x"]) await assertFails(getDoc(doc(db, d)));
  await assertFails(updateDoc(doc(db, "reports/1"), { verification: "مثبت", admin_note: "", closed: true }));
  await assertFails(deleteDoc(doc(db, "reports/1")));
  await assertFails(setDoc(doc(db, "admins/stranger"), { name: "x" }));
  await assertFails(setDoc(doc(db, "forwards/" + "x".repeat(32)), { a: 1 }));
  await assertFails(setDoc(doc(db, "letters/" + "x".repeat(32)), { no: 1, name: "x", intro: "", items: [], revoked: false, expires_at: Timestamp.fromMillis(Date.now() + 1e9) }));
  await assertFails(updateDoc(doc(db, "letters/" + token), { intro: "x" }));
  await assertFails(deleteDoc(doc(db, "letters/" + token)));
  ok(`${who}: ما يكدر يقرا ولا يعدل ولا يحذف أي شي`);
}
await assertFails(deleteDoc(doc(boss, "reports/1")));
await assertFails(updateDoc(doc(boss, "reports/1"), { data: note }));
await assertFails(setDoc(doc(boss, "admins/other"), { name: "x" }));
await assertFails(setDoc(doc(boss, "receipts/" + token), { at: serverTimestamp() }));
ok("حتى المدير ما يكدر يغير نص البلاغ الأصلي أو يحذفه، وفتحه للرابط ما ينحسب استلام");

// ---- المستلم
await api.logout();
const letter = await api.openLetter(token);
const seen = JSON.stringify((await getDoc(doc(pub, "letters/" + token))).data());
assert.ok(seen.includes("نص معدل من الإدارة"));
for (const s of [REPORTER, "زيتون", PATIENT, "رمان", "أصلي", "Clinic 3", "7700000000", "phone"]) assert.ok(!seen.includes(s), "تسرب: " + s);
assert.deepEqual(Object.keys(letter.items[0]).sort(), ["label", "value"]);
assert.deepEqual(Object.keys((await getDoc(doc(pub, "letters/" + token))).data()).sort(), ["expires_at", "intro", "items", "name", "no", "revoked"]);
ok("المستلم يوصله النص المعتمد فقط: بدون اسم المبلّغ ولا المريض ولا الرقم ولا النص الأصلي");
await api.markReceived(token);
await assertFails(setDoc(doc(pub, "receipts/" + token), { at: serverTimestamp() }));
await assertFails(setDoc(doc(pub, "receipts/" + "z".repeat(32)), { at: serverTimestamp() }));
await assertFails(setDoc(doc(pub, "replies/" + token), { type: "x", reply: "x", at: serverTimestamp() }));

const asAdmin = async (fn) => { await api.login("admin@fqms.test", "admin123"); try { return await fn(); } finally { await api.logout(); } };
await asAdmin(async () => {
  r1 = await api.getReport(1);
  assert.equal(r1.status, "received");
  await api.saveForward(r1, { ...base, items: { details: "نص بعد التعديل" } }, token);
  r1 = await api.getReport(1);
  assert.equal(r1.forwards[0].token, token);
  assert.equal(r1.status, "sent");
  await api.setLink(1, token, false);
});
assert.equal(await api.openLetter(token), null);
await assert.rejects(api.sendReply(token, "توضيح", "رد"));
await asAdmin(() => api.setLink(1, token, true));
assert.equal((await api.openLetter(token)).items[0].value, "نص بعد التعديل");
await asAdmin(() => api.saveForward(r1, { ...base, phone: "07711111111" }, token));
assert.equal(await api.openLetter(token), null);
const t2 = (await asAdmin(() => api.getReport(1))).forwards[0].token;
assert.notEqual(t2, token);
await api.markReceived(t2);
await api.sendReply(t2, "توضيح", "رد تجريبي");
await assert.rejects(api.sendReply(t2, "توضيح", "ثاني"));
assert.equal((await api.openLetter(t2)).replied.reply, "رد تجريبي");
await asAdmin(async () => {
  r1 = await api.getReport(1);
  assert.equal(r1.status, "replied");
  assert.equal(r1.forwards.length, 1);
  await assert.rejects(api.saveForward(r1, base, t2));
  await assertFails(updateDoc(doc(boss, "letters/" + t2), { intro: "تغيير بعد الرد" }));
  await api.saveForward(r1, base);
  assert.equal((await api.getReport(1)).forwards.length, 2);
});
ok("التعديل وإلغاء الرابط وإرجاعه وتغيير الرقم تشتغل، والرد مرة وحدة وما يتغير");

const { t3, csv } = await asAdmin(async () => {
  await api.saveForward(await api.getReport(3), { ...base, allowReply: false });
  const t3 = (await api.getReport(3)).forwards[0].token;
  await api.markNotified(3, t3);
  const all = await api.listReports();
  assert.equal(all.length, last);
  assert.ok(!JSON.stringify(all).includes("undefined"));
  return { t3, csv: buildCsv(all) };
});
assert.equal(await api.openLetter(t3), null);
await assert.rejects(api.sendReply(t3, "توضيح", "x"));
assert.ok(csv.includes("FQ-0001") && csv.includes(`"'=نص`) && csv.includes("توضيح: رد تجريبي"));
ok("بدون رد: ماكو رابط أصلاً. وملف الشيت كامل والمعادلات معطلة");

await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), "letters/" + t2), { expires_at: Timestamp.fromMillis(Date.now() - 36e5) }));
assert.equal(await api.openLetter(t2), null);
await assertFails(getDoc(doc(pub, "replies/" + t2)));
await assertFails(getDoc(doc(pub, "letters/" + t2)));
ok("الرابط المنتهي يوقف");
await env.cleanup();
console.log("كل الفحوصات نجحت");
process.exit(0);
