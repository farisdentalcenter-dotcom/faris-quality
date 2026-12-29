"use client";
import { useState } from "react";
import Link from "next/link";
import { FORMS, FILES, checkFiles, isVisible, validate } from "@/lib/fields";
import { submitReport, explain } from "@/lib/db";
import { prepare } from "@/lib/compress";

export default function ReportForm({ type }) {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [ref, setRef] = useState("");

  const set = (key, value) => {
    setData((d) => ({ ...d, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function submit(e) {
    e.preventDefault();
    const { files = [], ...answers } = data;
    const check = validate(type, answers);
    const badFiles = checkFiles(files);
    if (badFiles) check.errors.files = badFiles;
    setErrors(check.errors);
    const first = Object.keys(check.errors)[0];
    if (first) return document.getElementById(`f-${first}`)?.scrollIntoView({ block: "center" });
    setBusy(true);
    setFailed("");
    try {
      setRef(await submitReport(type, answers, await prepare(files)));
      window.scrollTo(0, 0);
    } catch (err) {
      setFailed(explain(err));
    }
    setBusy(false);
  }

  if (ref) return (
    <div className="card done" role="status">
      <h2>وصل البلاغ</h2>
      <p>رقم البلاغ <b dir="ltr">{ref}</b></p>
      <Link href="/" className="btn ghost">تسجيل بلاغ ثاني</Link>
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="card">
      {FORMS[type].fields.filter((f) => isVisible(f, data)).map((f) => (
        <Field key={f.key} f={f} value={data[f.key]} error={errors[f.key]} set={(v) => set(f.key, v)} />
      ))}
      {failed && <p className="error" role="alert">{failed}</p>}
      <button className="btn" disabled={busy}>{busy ? "جاري الإرسال…" : "إرسال البلاغ"}</button>
    </form>
  );
}

function Field({ f, value, error, set }) {
  const id = `f-${f.key}`;
  const label = <>{f.label}{f.required && <span className="req"> *</span>}</>;
  const err = error && <p className="error">{error}</p>;

  if (f.type === "radio" || f.type === "multi") {
    const multi = f.type === "multi";
    const picked = multi ? value || [] : value;
    const toggle = (o) => multi ? set(picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o]) : set(o);
    return (
      <fieldset id={id}>
        <legend>{label}</legend>
        {multi && <p className="hint">تكدر تختار أكثر من واحد</p>}
        <div className="chips">
          {f.options.map((o) => (
            <label key={o} className="chip">
              <input type={multi ? "checkbox" : "radio"} name={f.key} checked={multi ? picked.includes(o) : picked === o} onChange={() => toggle(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
        {err}
      </fieldset>
    );
  }
  if (f.type === "files") {
    const files = value || [];
    const add = (e) => { const more = [...e.target.files]; e.target.value = ""; if (more.length) set([...files, ...more]); };
    return (
      <fieldset id={id}>
        <legend>{label}</legend>
        <p className="hint">صور أو PDF، لحد {FILES.max} ملفات. الصور تنضغط تلقائياً، وملف PDF لازم يكون أقل من 0.9 ميغابايت.</p>
        {files.length > 0 && <ul className="files">{files.map((x, i) => (
          <li key={i}><span dir="auto">{x.name}</span>
            <button type="button" className="btn ghost danger" aria-label={`حذف ${x.name}`} onClick={() => set(files.filter((_, n) => n !== i))}>حذف</button></li>
        ))}</ul>}
        <label className="chip upload"><input type="file" multiple accept={FILES.accept} aria-label="إضافة صورة أو ملف" onChange={add} /><span>إضافة صورة أو ملف</span></label>
        {err}
      </fieldset>
    );
  }
  const props = { id, value: value || "", onChange: (e) => set(e.target.value), "aria-invalid": Boolean(error) };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {f.type === "select" ? (
        <select {...props}><option value="">اختيار</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>
      ) : f.type === "textarea" ? <textarea rows={4} {...props} /> : <input type={f.type} {...props} />}
      {err}
    </div>
  );
}