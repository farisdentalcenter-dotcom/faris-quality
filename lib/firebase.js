// إعدادات Firebase عامة بطبيعتها وتظهر بالمتصفح. الحماية بـ firestore.rules، مو بإخفاء هذا الملف.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";

const emulator = process.env.NEXT_PUBLIC_EMULATOR; // "منفذ الدخول,منفذ القاعدة" للتشغيل المحلي فقط
const app = initializeApp(emulator ? { projectId: "demo-fqms", apiKey: "demo" } : {
  apiKey: "AIzaSyA4Wr1yFXbpRt_OCBJJBL9K8DHSm-wHJE8",
  authDomain: "faris-quality.firebaseapp.com",
  projectId: "faris-quality",
  appId: "1:974606711505:web:f8b3935fe355bc4175e3f0",
});

// App Check: يثبت للقاعدة إن الطلب جاي من موقعنا، مو من برنامج. المفتاح عام بطبيعته ومقفول على نطاق الموقع.
const RECAPTCHA_KEY = "6LdG4lQuAAAAALPvFBCjUSYB7sERSzQZS3JI8UPR";
if (RECAPTCHA_KEY && !emulator && typeof window !== "undefined") {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_KEY), isTokenAutoRefreshEnabled: true });
}
export const auth = getAuth(app);
export const db = getFirestore(app);

if (emulator) {
  const [a, f] = emulator.split(",");
  connectAuthEmulator(auth, `http://127.0.0.1:${a}`, { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", Number(f));
}
