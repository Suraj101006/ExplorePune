import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';

// Public client-side configuration for Firebase Web SDK loaded strictly from environment variables.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || '',
};

const hasFirebaseConfig = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

if (!hasFirebaseConfig && typeof window === 'undefined') {
  console.warn('[firebase] NEXT_PUBLIC_FIREBASE_API_KEY / PROJECT_ID not set; skipping eager Firebase client init during build.');
}

// Singleton Firebase App (build-safe when env vars are not yet injected)
export const app: FirebaseApp = hasFirebaseConfig
  ? getApps().length === 0
    ? initializeApp(firebaseConfig)
    : getApp()
  : (null as unknown as FirebaseApp);

export const auth: Auth = hasFirebaseConfig ? getAuth(app) : (null as unknown as Auth);
export const db: Firestore = hasFirebaseConfig ? getFirestore(app) : (null as unknown as Firestore);
