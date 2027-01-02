"use client";
import { useState } from "react";
import { deleteContact, explain, listContacts, localPhone, normalizePhone, saveContact } from "@/lib/db";

// خانة رقم الواتساب: كتابة يدوية، أو اختيار من قائمة الموظفين، ومنها الإضافة والتعديل والحذف.
// الخانة داخل فورم التحويل، فكل الأزرار type="button" حتى ما ترسل الفورم.
export default function PhonePicker({ id, phone, onPhone, onPick }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(null);
  const [form, setForm] = useState(null); // { name, phone, old } للإضافة أو التعديل
  const [asking, setAsking] = useState(""); // الرقم اللي ننتظر تأكيد حذفه
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      await action();
      setList(await listContacts());
    } catch (e) {
      setError(explain(e));
    }
    setBusy(false);
  }
  function toggle() {
    setOpen(!open);
    setForm(null);
    setAsking("");
    setError("");
    if (!open) run(() => {});
  }
  function pick(c) {
    onPick({ name: c.name, phone: localPhone(c.phone) });
    setOpen(false);
  }
  const edit = (f) => { setForm(f); setAsking(""); setError(""); };
  const save = () => run(async () => {
    const saved = await saveContact(form, form.old);
    // الرقم الجديد ينختار مباشرة، والتعديل يغير الخانة فقط إذا نفس الموظف مختار
    if (!form.old || form.old === normalizePhone(phone)) onPick({ name: saved.name, phone: localPhone(saved.phone) });
    setForm(null);
  });
  const remove = (c) => run(async () => { await deleteContact(c.phone); setAsking(""); });
  const keys = (e) => {
    if (e.key === "Enter") { e.preventDefault(); if (!busy) save(); }
  };
  const current = normalizePhone(phone);

  return (
    <div onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); } }}>
      <div className="combo">
        <input id={id} required dir="ltr" inputMode="tel" placeholder="07701234567" value={phone} onChange={(e) => onPhone(e.target.value)} />
        <button type="button" className="btn ghost" aria-expanded={open} aria-controls={id + "list"} aria-label="قائمة أرقام الموظفين" onClick={toggle}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={open ? "M3 10.5 8 5.5l5 5" : "M3 5.5l5 5 5-5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>
      {open && (
        <div id={id + "list"} className="contacts">
          {!list && !error && <p className="muted" role="status">جاري التحميل…</p>}
          {list?.length === 0 && !form && <p className="muted">القائمة فارغة. أضف أول رقم.</p>}
          {list?.length > 0 && (
            <ul>
              {list.map((c) => (
                <li key={c.phone}>
                  <button type="button" className="pickone" aria-current={c.phone === current} onClick={() => pick(c)}><b>{c.name}</b><small dir="ltr">{localPhone(c.phone)}</small></button>
                  {asking === c.phone
                    ? <><button type="button" className="mini danger" disabled={busy} onClick={() => remove(c)}>تأكيد الحذف</button><button type="button" className="mini" onClick={() => setAsking("")}>رجوع</button></>
                    : <><button type="button" className="mini" aria-label={`تعديل ${c.name}`} onClick={() => edit({ name: c.name, phone: localPhone(c.phone), old: c.phone })}>تعديل</button><button type="button" className="mini danger" aria-label={`حذف ${c.name}`} onClick={() => { setAsking(c.phone); setForm(null); setError(""); }}>حذف</button></>}
                </li>
              ))}
            </ul>
          )}
          {form && (
            <div className="contact-form" onKeyDown={keys}>
              <b>{form.old ? "تعديل الرقم" : "إضافة رقم"}</b>
              <input autoFocus aria-label="اسم الموظف" placeholder="اسم الموظف" maxLength={150} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input aria-label="رقم الموظف" placeholder="07701234567" dir="ltr" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <div className="row">
                <button type="button" className="btn" disabled={busy} onClick={save}>حفظ</button>
                <button type="button" className="btn ghost" onClick={() => edit(null)}>إلغاء</button>
              </div>
            </div>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          {/* إذا الرقم المكتوب مو بالقائمة، ينتقل لخانة الإضافة جاهز */}
          {list && !form && <button type="button" className="btn ghost" onClick={() => edit({ name: "", phone: list.some((c) => c.phone === current) ? "" : phone })}>إضافة رقم</button>}
        </div>
      )}
    </div>
  );
}
