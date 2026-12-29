"use client";
import { useState } from "react";
import Link from "next/link";
import { explain, login, logout } from "@/lib/db";

export default function LoginForm({ denied }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try { await login(d.get("email").trim(), d.get("password")); } catch (err) { setError(explain(err)); }
    setBusy(false);
  }
  return (
    <main className="wrap tiny">
      <Link href="/" className="btn back">رجوع</Link>
      <h1>دخول الإدارة</h1>
      {denied ? (
        <div className="card"><p>هذا الحساب مو مسجل كمدير، أو ما كدرنا نتأكد منه.</p><button className="btn" onClick={logout}>خروج</button></div>
      ) : (
        <form className="card" onSubmit={submit}>
          <div className="field"><label htmlFor="email">الايميل</label><input id="email" name="email" type="email" dir="ltr" autoComplete="username" required /></div>
          <div className="field"><label htmlFor="password">كلمة المرور</label><input id="password" name="password" type="password" dir="ltr" autoComplete="current-password" required /></div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" disabled={busy}>{busy ? "جاري الدخول…" : "دخول"}</button>
        </form>
      )}
    </main>
  );
}
