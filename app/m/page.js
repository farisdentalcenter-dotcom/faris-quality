"use client";
import { useEffect, useState } from "react";
import { explain, markReceived, openLetter, sendReply, watchAdmin } from "@/lib/db";
import { REPLY_TYPES } from "@/lib/fields";
import Letter from "./Letter";

export default function Page() {
  const [state, setState] = useState(null);
  useEffect(() => watchAdmin(async ({ admin }) => {
    const token = window.location.hash.slice(1);
    try {
      const letter = await openLetter(token);
      setState({ token, letter, admin });
      if (letter && !admin) markReceived(token);
    } catch (e) { setState({ error: explain(e) }); }
  }), []);

  if (!state) return <main className="wrap tiny"><p className="muted" role="status">جاري التحميل…</p></main>;
  if (!state.letter) return (
    <main className="wrap tiny"><div className="card">
      <h1>{state.error ? "ما انفتحت الرسالة" : "الرابط غير فعال"}</h1>
      <p className="muted">{state.error || "انتهت مدته أو ألغته الإدارة. تواصل ويا الإدارة إذا تحتاج رابط جديد."}</p>
    </div></main>
  );
  const { ref, name, intro, items, replied } = state.letter;
  return (
    <main className="wrap narrow">
      <div className="card"><Letter refNo={ref} name={name} intro={intro} items={items} /></div>
      {state.admin
        ? <p className="warn">أنت داخل كإدارة، ففتحك للرابط ما ينحسب استلام. حتى تجرب كمستلم، افتحه بنافذة خاصة (Incognito).</p>
        : <Reply token={state.token} replied={replied} />}
    </main>
  );
}

function Reply({ token, replied }) {
  const [sent, setSent] = useState(replied);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const d = new FormData(e.currentTarget), body = { type: d.get("type"), reply: d.get("reply") };
    setBusy(true);
    try { await sendReply(token, body.type, body.reply); setSent(body); } catch (err) { setError(explain(err)); }
    setBusy(false);
  }
  if (sent) return <div className="card" role="status"><h2>وصل ردك للإدارة</h2><p className="muted">{sent.type}</p><p className="pre">{sent.reply}</p></div>;
  return (
    <form className="card" onSubmit={submit}>
      <h2>ردك</h2>
      <fieldset><legend>نوع الرد</legend><div className="chips">
        {REPLY_TYPES.map((t) => <label key={t} className="chip"><input type="radio" name="type" value={t} required /><span>{t}</span></label>)}
      </div></fieldset>
      <div className="field"><label htmlFor="reply">نص الرد</label><textarea id="reply" name="reply" rows={5} maxLength={3000} required /></div>
      <p className="hint">الرد ينرسل مرة وحدة.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? "جاري الإرسال…" : "إرسال الرد"}</button>
    </form>
  );
}
