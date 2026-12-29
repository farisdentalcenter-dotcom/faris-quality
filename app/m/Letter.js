export default function Letter({ refNo, name, intro, items }) {
  return (
    <>
      <p className="muted">ملاحظة رقم <b dir="ltr">{refNo}</b></p>
      <h2>{name}</h2>
      {intro && <p className="pre">{intro}</p>}
      <dl>{items.map((i) => <div key={i.label}><dt>{i.label}</dt><dd>{i.value}</dd></div>)}</dl>
      <p>مع التقدير،<br />إدارة عيادة الفارس</p>
    </>
  );
}
