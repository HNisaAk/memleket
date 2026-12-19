// Firebase Console'dan aldığın kendi Web App config bilgilerini aşağıya yapıştır.
// Boş bırakırsan oyun otomatik olarak "Yerel / Demo" modunda hatasız çalışır.
export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app = null;
let auth = null;
let db = null;

export async function initFirebase() {
  if (!isFirebaseConfigured) return { enabled: false };

  const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
  const authMod = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js');
  const fsMod = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');

  app = initializeApp(firebaseConfig);
  auth = authMod.getAuth(app);
  db = fsMod.getFirestore(app);

  return { enabled: true, auth, db, authMod, fsMod };
}
