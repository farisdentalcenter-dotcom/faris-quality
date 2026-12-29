import Link from "next/link";
import { FORMS } from "@/lib/fields";

export default function Home() {
  return (
    <main className="wrap narrow">
      <p className="brand">عيادة الفارس</p>
      <h1>تسجيل بلاغ جديد</h1>
      <p className="muted">اختار نوع البلاغ. يوصل لد. عامر فقط، وهو يقرر شنو يتحول ولمن.</p>
      <div className="choices">
        {Object.entries(FORMS).map(([key, f]) => (
          <Link key={key} href={`/report/${key}/`} className="choice">
            <strong>{f.title}</strong>
            <span>{f.desc}</span>
          </Link>
        ))}
      </div>
      <p className="foot"><Link href="/admin/" className="btn">دخول الإدارة</Link></p>
    </main>
  );
}