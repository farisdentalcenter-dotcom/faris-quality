// ينشئ حساب مدير بالمحاكي المحلي فقط (ما يشتغل على Firebase الحقيقي)
export async function createUser(authPort, email, password) {
  const res = await fetch(`http://127.0.0.1:${authPort}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  return json.localId;
}
export async function seedAdmin(authPort, dbPort, email, password) {
  const uid = await createUser(authPort, email, password);
  const res = await fetch(`http://127.0.0.1:${dbPort}/v1/projects/demo-fqms/databases/(default)/documents/admins?documentId=${uid}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer owner" }, body: JSON.stringify({ fields: { name: { stringValue: "المدير" } } }),
  });
  if (!res.ok) throw new Error(await res.text());
  return uid;
}
