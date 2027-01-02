"use client";
import { useId, useState } from "react";
import { VERIFICATION } from "@/lib/fields";
import { explain, localPhone, markNotified, saveDecision, saveForward, setLink } from "@/lib/db";
import { when } from "@/lib/when";
import { whatsappText } from "@/lib/message";
import PhonePicker from "./PhonePicker";

function useAction(reload) {
  const [state, setState] = useState({ busy: false, error: "", done: false });
  const run = async (action) => {
    setState({ busy: true, error: "", done: false });
    try {
      await action();
      await reload();
      setState({ busy: false, error: "", done: true });
      return true;
    } catch (e) {
      setState({ busy: false, error: explain(e), done: false });
      return false;
    }
  };
  return { ...state, run };
}

// الرمز بعد # حتى ما ينرسل لـ GitHub ولا يظهر بسجلاته
const replyUrl = (token) => `${window.location.origin}${process.env.NEXT_PUBLIC_BASE_PATH || ""}/m/#${token}`;

// old = تحويل سابق ينفتح للتعديل. إذا وصل رده، التعديل ينحفظ كتحويل جديد حتى يبقى الرد ويه نصه الأصلي.
export function Forward({ report, reload, fields, old, onClose }) {
  const refNo = report.ref;
  const { busy, error, run } = useAction(reload);
  const uid = useId();
  const before = (f) => old?.items.find((i) => i.key === f.key || i.label === f.label);
  const [preview, setPreview] = useState(false);
  const [name, setName] = useState(old?.recipient_name ?? report.data.target_name ?? "");
  const [phone, setPhone] = useState(old ? localPhone(old.recipient_phone) : "");
  const [intro, setIntro] = useState(old?.intro ?? "تحية طيبة،\nوصلتنا الملاحظة التالية، ونرجو الاطلاع عليها.");
  const [allowReply, setAllowReply] = useState(old ? Boolean(old.allow_reply) : null);
  const [picked, setPicked] = useState(() => Object.fromEntries(fields.map((f) => [f.key, old ? Boolean(before(f)) : f.share])));
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, before(f)?.value ?? f.value])));

  const chosen = fields.filter((f) => picked[f.key] && values[f.key].trim());
  const items = chosen.map((f) => ({ label: f.label, value: values[f.key] }));
  // الاسم المخفي ممكن يكون مكتوب داخل نص التفاصيل
  const outgoing = [intro, ...items.map((i) => i.value)].join("\n");
  const leaks = fields.filter((f) => f.sensitive && f.key.endsWith("_name") && !picked[f.key] &&
    f.value.split(/\s+/).some((w) => w.length > 2 && outgoing.includes(w)));

  async function approve() {
    const ok = await run(() => saveForward(report, {
      name, phone, intro, allowReply, items: Object.fromEntries(chosen.map((f) => [f.key, values[f.key]])),
    }, old && !old.replied_at ? old.token : undefined));
    if (ok) onClose?.();
  }

  if (preview) return (
    <div className="card">
      <h2>معاينة رسالة الواتساب</h2>
      <div className="paper pre">{whatsappText({ refNo, name, intro, items, url: allowReply && "(رابط الرد ينضاف بعد الاعتماد)" })}</div>
      {leaks.map((f) => <p key={f.key} className="warn">انتبه: «{f.label}» مخفي، بس جزء من الاسم موجود داخل النص.</p>)}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={busy} onClick={approve}>{old ? "اعتماد التعديل" : "اعتماد التحويل"}</button>
        <button className="btn ghost" onClick={() => setPreview(false)}>تعديل</button>
      </div>
    </div>
  );

  const edit = (key) => ({ value: values[key], onChange: (e) => setValues({ ...values, [key]: e.target.value }) });
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); setPreview(true); }}>
      <h2>{old ? "تعديل التحويل" : "تحويل البلاغ"}</h2>
      {old?.replied_at ? <p className="warn">وصل رد على هذا التحويل. التعديل ينحفظ كتحويل جديد، والرد القديم يبقى محفوظ.</p>
        : old?.notified_at && <p className="warn">الرسالة اللي انرسلت بالواتساب ما تتغير. بعد التعديل أرسلها من جديد.</p>}
      <div className="field"><label htmlFor={uid + "to"}>اسم المستلم</label><input id={uid + "to"} required value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="field"><label htmlFor={uid + "phone"}>رقم الواتساب</label><PhonePicker id={uid + "phone"} phone={phone} onPhone={setPhone} onPick={(c) => { setName(c.name); setPhone(c.phone); }} /></div>
      <div className="field"><label htmlFor={uid + "intro"}>مقدمة الرسالة</label><textarea id={uid + "intro"} rows={3} value={intro} onChange={(e) => setIntro(e.target.value)} /></div>
      <h3>الحقول اللي تنرسل</h3>
      <p className="hint">التعديل هنا يغير الرسالة فقط، والبلاغ الأصلي يبقى مثل ما هو.</p>
      {fields.map((f) => (
        <div key={f.key} className={`pick ${picked[f.key] ? "on" : ""}`}>
          <label>
            <input type="checkbox" checked={picked[f.key]} onChange={(e) => setPicked({ ...picked, [f.key]: e.target.checked })} /> {f.label}
            {f.sensitive && <span className={`tag ${picked[f.key] ? "urgent" : ""}`}>{picked[f.key] ? "راح يظهر للمستلم" : "مخفي"}</span>}
          </label>
          {picked[f.key] && (f.value.length > 60 || f.key === "details"
            ? <textarea rows={4} aria-label={f.label} {...edit(f.key)} />
            : <input aria-label={f.label} {...edit(f.key)} />)}
        </div>
      ))}
      <fieldset className="reply">
        <legend>رد المستلم</legend>
        <div className="chips">
          {[[true, "مع رد"], [false, "بدون رد"]].map(([v, l]) => (
            <label key={l} className="chip"><input type="radio" name="allowReply" required checked={allowReply === v} onChange={() => setAllowReply(v)} /><span>{l}</span></label>
          ))}
        </div>
        <p className="hint">«مع رد» يضيف رابط للرد داخل الرسالة. «بدون رد» يرسل التفاصيل فقط.</p>
      </fieldset>
      <div className="row">
        <button className="btn" disabled={!items.length}>معاينة قبل الإرسال</button>
        {old && <button type="button" className="btn ghost" onClick={onClose}>إلغاء التعديل</button>}
      </div>
    </form>
  );
}

export function Sent({ report, reload, f, fields }) {
  const refNo = report.ref;
  const { busy, error, run } = useAction(reload);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const withReply = Boolean(f.allow_reply);
  const live = !withReply || f.active;
  const text = whatsappText({ refNo, name: f.recipient_name, intro: f.intro, items: f.items, url: withReply && replyUrl(f.token) });
  // الرابط الطويل ممكن ما يفتح، فالرسالة الطويلة تننسخ والمدير يلصقها
  const long = encodeURIComponent(text).length > 6000;
  const steps = [["فتح الواتساب للإرسال", f.notified_at], ...(withReply ? [["فتح رابط الرد", f.received_at], ["الرد", f.replied_at]] : [])];

  if (editing) return <Forward report={report} reload={reload} fields={fields} old={f} onClose={() => setEditing(false)} />;

  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  }
  function whatsapp() {
    if (long) copy();
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    const host = mobile ? `https://wa.me/${f.recipient_phone}?` : `https://web.whatsapp.com/send?phone=${f.recipient_phone}&`;
    window.open(long ? host.slice(0, -1) : `${host}text=${encodeURIComponent(text)}`, "_blank", "noopener");
    run(() => markNotified(report.no, f.token));
  }

  return (
    <div className="card">
      <h2>محوّل إلى {f.recipient_name} <small dir="ltr">+{f.recipient_phone}</small> <span className="tag">{withReply ? "مع رد" : "بدون رد"}</span></h2>
      <ul className="steps">{steps.map(([l, t]) => <li key={l} className={t ? "ok" : ""}>{l}<small>{t ? when(t) : "بعده"}</small></li>)}</ul>
      {f.reply && <blockquote><b>{f.reply_type}</b><p>{f.reply}</p></blockquote>}
      <details><summary>نص الرسالة</summary><div className="paper pre">{text}</div></details>
      {long && <p className="hint">الرسالة طويلة: راح تننسخ وتنفتح المحادثة، وأنت تلصقها.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {!live && <p className="warn">رابط الرد موقوف، والمستلم ما يكدر يفتحه. «إرجاع رابط الرد» يشغل نفس الرابط من جديد.</p>}
      <div className="row actions">
        {live && <button className="btn wa" disabled={busy} onClick={whatsapp}>إرسال بواتساب ويب</button>}
        {live && <button className="btn ghost" onClick={copy}>{copied ? "تم النسخ" : "نسخ الرسالة"}</button>}
        {!live && <button className="btn" disabled={busy} onClick={() => run(() => setLink(report.no, f.token, true))}>إرجاع رابط الرد</button>}
        <button className="btn ghost" disabled={busy} onClick={() => { setCopied(false); setEditing(true); }}>تعديل</button>
        {live && withReply && <button className="btn ghost danger" disabled={busy} onClick={() => run(() => setLink(report.no, f.token, false))}>إلغاء رابط الرد</button>}
      </div>
    </div>
  );
}

export function Decision({ report, reload }) {
  const { verification, admin_note: note, closed } = report;
  const { busy, error, done, run } = useAction(reload);
  function submit(e) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    run(() => saveDecision(report.no, { verification: d.get("verification"), admin_note: d.get("note"), closed: d.get("closed") === "on" }));
  }
  return (
    <form className="card" onSubmit={submit}>
      <h2>قرار الإدارة</h2>
      <div className="field"><label htmlFor="ver">نتيجة التحقق</label><select id="ver" name="verification" defaultValue={verification}>{VERIFICATION.map((v) => <option key={v}>{v}</option>)}</select></div>
      <div className="field"><label htmlFor="note">ملاحظة داخلية (ما تظهر للمستلم)</label><textarea id="note" name="note" rows={2} defaultValue={note} /></div>
      <label className="check"><input type="checkbox" name="closed" defaultChecked={Boolean(closed)} /> إغلاق البلاغ</label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row"><button className="btn ghost" disabled={busy}>حفظ القرار</button>{done && <span className="muted" role="status">تم الحفظ</span>}</div>
    </form>
  );
}
