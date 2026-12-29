"use client";
import { useEffect, useState } from "react";

export default function Attachments({ files }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const made = files.map((f) => URL.createObjectURL(new Blob([f.bytes], { type: f.mime })));
    setUrls(made);
    return () => made.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);
  return (
    <>
      <h3>المرفقات</h3>
      <p className="hint">تظهر للإدارة فقط، وما تنرسل ويه التحويل.</p>
      <ul className="files">{files.map((f, i) => (
        <li key={f.id}><a href={urls[i]} target="_blank" rel="noopener">
          {f.mime.startsWith("image/") && urls[i] && <img src={urls[i]} alt="" />}
          <span dir="auto">{f.name}</span>
        </a></li>
      ))}</ul>
    </>
  );
}
