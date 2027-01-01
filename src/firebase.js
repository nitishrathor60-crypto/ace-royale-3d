import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, collection, query, orderBy, limit, where, onSnapshot } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

export function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid || null,
      email: u?.email || null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId || null,
      providerInfo: u?.providerData?.map((p) => ({ providerId: p.providerId, email: p.email })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle() {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return null;
  }
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function logoutUser() {
  return signOut(auth);
}

export function subscribeUserStreams(user, { onProfile, onLeaderboard, onMatches }) {
  const unsubs = [];
  if (!user) return () => {};

  unsubs.push(
    onSnapshot(
      doc(db, 'profiles', user.uid),
      (snap) => onProfile?.(snap.exists() ? snap.data() : null),
      (err) => handleFirestoreError(err, OperationType.GET, `profiles/${user.uid}`)
    )
  );

  const lbQuery = query(collection(db, 'leaderboard'), orderBy('rating', 'desc'), limit(25));
  unsubs.push(
    onSnapshot(
      lbQuery,
      (snap) => onLeaderboard?.(snap.docs.map((d) => d.data())),
      (err) => handleFirestoreError(err, OperationType.LIST, 'leaderboard')
    )
  );

  const matchQuery = query(
    collection(db, 'matches'),
    where('participants', 'array-contains', user.uid),
    limit(20)
  );
  unsubs.push(
    onSnapshot(
      matchQuery,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        onMatches?.(rows.slice(0, 15));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'matches')
    )
  );

  return () => unsubs.forEach((u) => u());
}

export { onAuthStateChanged };
