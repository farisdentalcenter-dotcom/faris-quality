import Link from "next/link";
import { FORMS } from "@/lib/fields";
import ReportForm from "./ReportForm";

export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(FORMS).map((type) => ({ type }));

export default async function Page({ params }) {
  const { type } = await params;
  return (
    <main className="wrap narrow">
      <Link href="/" className="btn back">رجوع</Link>
      <h1>{FORMS[type].title}</h1>
      <p className="muted">{FORMS[type].desc}</p>
      <ReportForm type={type} />
    </main>
  );
}
