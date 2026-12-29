export const when = (iso) =>
  iso ? new Date(iso).toLocaleString("ar-IQ-u-nu-latn", { timeZone: "Asia/Baghdad", dateStyle: "medium", timeStyle: "short" }) : "";
