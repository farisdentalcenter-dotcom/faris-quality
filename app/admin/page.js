"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { explain, getReport, listReports, logout, watchAdmin } from "@/lib/db";
import { FORMS, STATUS, display } from "@/lib/fields";
import { buildCsv } from "@/lib/csv";
import { when } from "@/lib/when";
import { Decision, Forward, Sent } from "./Panels";
import Attachments from "./Attachments";
import LoginForm from "./LoginForm";

const Loading = () => <main className="wrap"><p className="muted" role="status">جاري التحميل…</p></main>;

export default function Page() {
  return <Suspense fallback={<Loading />}><Admin /></Suspense>;
}

// هذا الفحص للعرض فقط. القاعدة نفسها ترفض أي قراءة لغير المدير.
function Admin() {
  const [who, setWho] = useState(null);
  const q = useSearchParams();
  useEffect(() => watchAdmin(setWho), []);
  if (!who) return <Loading />;
  if (!who.admin) return <LoginForm denied={who.user} />;
  return q.get("id") ? <Report key={q.get("id")} id={q.get("id")} /> : <List type={q.get("type")} status={q.get("status")} />;
}

function useLoad(fn) {
  const [state, setState] = useState({});
  const reload = useCallback(async () => {
    try { setState({ data: await fn() }); } catch (e) { setState((s) => ({ ...s, error: explain(e) })); }
  }, [fn]);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

function List({ type, status }) {
  const { data: all, error, reload } = useLoad(listReports);
  if (error) return <main className="wrap"><p className="warn" role="alert">{error}</p><button className="btn ghost" onClick={logout}>خروج</button></main>;
  if (!all) return <Loading />;
  const rows = all.filter((r) => (!type || r.type === type) && (!status || r.status === status));
  const link = (q) => `/admin/?${new URLSearchParams(Object.entries({ type, status, ...q }).filter(([, v]) => v))}`;
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buildCsv([...all].reverse())], { type: "text/csv" }));
    a.download = "fqms.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <main className="wrap">
      <header className="top">
        <h1>البلاغات</h1>
        <div className="row">
          <button className="btn ghost" onClick={reload}>تحديث</button>
          <button className="btn ghost" onClick={download}>تنزيل الشيت</button>
          <button className="btn ghost" onClick={logout}>خروج</button>
        </div>
      </header>
      <nav className="filters" aria-label="تصفية">
        <Link href={link({ type: "" })} aria-current={!type}>كل الفورمات</Link>
        {Object.entries(FORMS).map(([k, f]) => <Link key={k} href={link({ type: k })} aria-current={type === k}>{f.title}</Link>)}
        <span className="sep" />
        <Link href={link({ status: "" })} aria-current={!status}>كل الحالات</Link>
        {Object.entries(STATUS).map(([k, s]) => (
          <Link key={k} href={link({ status: k })} aria-current={status === k}>{s} <small>{all.filter((r) => r.status === k).length}</small></Link>
        ))}
      </nav>
      {rows.length === 0 ? <p className="card muted">ماكو بلاغات هنا.</p> : (
        <ul className="list">
          {rows.map((r) => (
            <li key={r.no}>
              <Link href={`/admin/?id=${r.no}`}>
                <b dir="ltr">{r.ref}</b>
                <span className="grow"><strong>{display(r.data.category)}</strong><small>{FORMS[r.type].title} · من {r.data.reporter_name} · {when(r.created_at)}</small></span>
                {r.data.urgency === "عاجل" && <span className="tag urgent">عاجل</span>}
                <span className={`tag ${r.status}`}>{STATUS[r.status]}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function Report({ id }) {
  const load = useCallback(() => getReport(id), [id]);
  const { data: r, error, reload } = useLoad(load);
  const back = <Link href="/admin/" className="btn back">كل البلاغات</Link>;
  if (r === undefined && !error) return <Loading />;
  if (!r) return <main className="wrap">{back}<p className="warn" role="alert">{error || "البلاغ غير موجود"}</p></main>;
  const fields = FORMS[r.type].fields.filter((f) => r.data[f.key] !== undefined)
    .map(({ key, label, share, sensitive }) => ({ key, label, share: Boolean(share), sensitive: Boolean(sensitive), value: display(r.data[key]) }));
  return (
    <main className="wrap">
      {back}
      <header className="top">
        <h1><span dir="ltr">{r.ref}</span> {FORMS[r.type].title}</h1>
        <span className={`tag ${r.status}`}>{STATUS[r.status]}</span>
      </header>
      {error && <p className="warn" role="alert">{error}</p>}
      <div className="cols">
        <section>
          <div className="card">
            <h2>تفاصيل البلاغ</h2>
            <dl>{fields.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
            {r.attachments.length > 0 && <Attachments files={r.attachments} />}
            <small>سُجل {when(r.created_at)}</small>
          </div>
          <Decision report={r} reload={reload} />
          <details className="card"><summary>سجل العمليات</summary>
            <ul className="audit">{r.log.map((a) => <li key={a.id}><small>{when(a.at)}</small> {a.action}</li>)}<li><small>{when(r.created_at)}</small> تسجيل البلاغ</li></ul>
          </details>
        </section>
        <section>
          {r.forwards.map((f) => <Sent key={f.token} report={r} reload={reload} f={f} fields={fields} />)}
          {!r.forwards.length && <Forward report={r} reload={reload} fields={fields} />}
        </section>
      </div>
    </main>
  );
}
